import { useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import { canAccessModule } from '../accessControl';
import { OrganizationReportHeader, OrganizationReportTable } from '../components/OrganizationReport';
import { EmptyState, Modal } from '../components/ui';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { formatDate, workExperienceSampleStaff, type Employee } from '../data';
import { formatEmployeeCatalogDate, formatEmployeeRecordDate } from '../lib/employee-record-date';
import { isStaffOperationRegister, staffOperationDefinitions, staffOperationFieldRequired,
  type StaffOperationDefinition, type StaffOperationField, type StaffOperationRecord, type StaffOperationRegister } from '../employeeStaffOperations';
import { downloadCsv } from '../lib/utils';
import { sortByStaffNumber, staffNumberInRange, staffNumberRangeError } from '../lib/staff-order';
import { companyForDepartment } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { useStore } from '../store';
import { useEmployeeProfileDraft } from './EmployeeProfileDraft';
import { ProfileActions, ProfileEditor, ProfileFields, ProfileRemoveDialog, profileSecondaryButton, type ProfileFormField } from './EmployeeProfileEditor';

type StaffAction = { kind: 'add' } | { kind: 'view' | 'edit' | 'remove'; id: string };

const dateOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

function StaffRegister({ register, report, employee, actionHost = null }: {
  register: StaffOperationRegister; report: boolean; employee?: Employee; actionHost?: HTMLElement | null;
}) {
  const { employees, employeeCodeRecords, payrollAllowanceTypes, staffOperations, currentRole, isWorkspaceAdmin,
    canViewStaffSalary, organization, organizationGroups, settings, saveStaffOperation, removeStaffOperation, toast } = useStore();
  const profileDraft = useEmployeeProfileDraft();
  const inDraft = Boolean(employee && profileDraft);
  const [query, setQuery] = useState('');
  const [staffFilter, setStaffFilter] = useState('');
  const [fromStaffId, setFromStaffId] = useState('');
  const [toStaffId, setToStaffId] = useState('');
  const [preview, setPreview] = useState(false);
  const [filterError, setFilterError] = useState('');
  const [action, setAction] = useState<StaffAction | null>(null);
  const definition: StaffOperationDefinition = staffOperationDefinitions[register];
  const { itemLabel, showPosition } = definition;
  const fields = definition.fields.filter(field => field.name !== 'basicPay' || canViewStaffSalary);
  const showAuditDates = !report || showPosition;
  const title = report ? definition.reportTitle ?? definition.title : definition.title;
  const isActivityRegister = register === 'activities';
  const canEdit = !report && (isWorkspaceAdmin || (!isActivityRegister
    && Boolean(currentRole?.administrator && canAccessModule(currentRole, 'employees'))));
  const staff = employee ? [employee] : register === 'work-experience' && isWorkspaceAdmin ? [...employees, ...workExperienceSampleStaff] : employees;
  const employeesById = new Map(staff.map(employee => [employee.id, employee]));
  const name = (id: string | null) => id ? employeesById.get(id)?.name ?? id : '';
  const records = staffOperations.filter(item => item.register === register && (!employee || item.employeeId === employee.id));
  const selected = action && 'id' in action ? records.find(item => item.id === action.id) : undefined;
  const adding = action?.kind === 'add';
  const visibleFields = fields.filter(field => !field.detailsOnly);
  const employeeColumns = employee || isActivityRegister ? [] : ['Staff no.', 'Employee', 'Department', ...(showPosition ? ['Position'] : [])];
  const timestampColumns = employee ? ['Created Date', 'Updated Date']
    : showAuditDates ? ['Created date', 'Updated date'] : [];
  const formatRecordDate = employee ? formatEmployeeCatalogDate : formatEmployeeRecordDate;
  const columnHeadings = [...employeeColumns, ...visibleFields.map(field => field.label), ...timestampColumns];
  const search = query.trim().toLowerCase();
  const usesStaffRange = report && ['award', 'disciplinary', 'work-experience'].includes(register);
  const staffNumber = (id: string) => employeesById.get(id)?.staffNo?.trim() || id;
  const fromStaffNo = fromStaffId ? staffNumber(fromStaffId) : '';
  const toStaffNo = toStaffId ? staffNumber(toStaffId) : '';

  function staffColumns(record: StaffOperationRecord) {
    if (employee || !record.employeeId) return [];
    const person = employeesById.get(record.employeeId);
    return [staffNumber(record.employeeId), name(record.employeeId), person?.department ?? '',
      ...(showPosition ? [person?.role ?? ''] : [])];
  }

  function display(field: StaffOperationField, value: string | undefined, csv = false) {
    if (!value) return csv ? '' : 'Not recorded';
    if (field.catalog) {
      const records = field.catalog === 'payroll-allowance' ? payrollAllowanceTypes : employeeCodeRecords[field.catalog];
      return records.find(item => item.id === value)?.name ?? 'Unavailable';
    }
    if (!csv && field.type === 'date') return formatDate(value, dateOptions);
    if (!csv && field.type === 'number') return decimal.format(Number(value));
    return value;
  }

  const filtered = records.filter(record => (!staffFilter || record.employeeId === staffFilter)
    && (!usesStaffRange || !fromStaffNo || !toStaffNo || Boolean(record.employeeId &&
      staffNumberInRange(staffNumber(record.employeeId), fromStaffNo, toStaffNo))) && [
    ...staffColumns(record),
    ...fields.map(field => display(field, record.details[field.name], true)),
  ].some(value => value?.toLowerCase().includes(search)));
  const paging = usePagination(filtered, JSON.stringify([search, staffFilter, fromStaffId, toStaffId]), employee ? 10 : undefined);
  const employeeOptions = sortByStaffNumber(staff).map(employee => ({ value: employee.id, label: `${employee.name} · ${staffNumber(employee.id)}` }));
  const editFields: ProfileFormField[] = [
    ...(!employee && !isActivityRegister ? [{ name: 'employeeId', label: 'Employee', options: employeeOptions, required: true, searchable: true }] : []),
    ...fields.map((field): ProfileFormField => {
      const { name, label, type, catalog } = field;
      return {
        name, label, type, required: staffOperationFieldRequired(register, field, selected?.details),
        ...(type === 'number' ? { min: 0, max: 1_000_000_000, step: 0.01 } : { maxLength: 500 }),
        ...(catalog ? { searchable: true, options: catalog === 'payroll-allowance'
          ? payrollAllowanceTypes.map(item => ({ value: item.id, label: item.name }))
          : employeeCodeRecords[catalog].map(item => ({ value: item.id, label: `${item.name} · ${item.code}` })) } : {}),
      };
    }),
  ];

  function closeAction(open: boolean) {
    if (!open) setAction(null);
  }

  function save({ employeeId = '', ...details }: Record<string, string>) {
    const error = saveStaffOperation(register, employee?.id ?? employeeId, details, selected?.id);
    if (!error) {
      if (adding) { setQuery(''); paging.setPage(1); }
      toast('Staff record saved.');
    }
    return error;
  }

  function remove() {
    if (!selected) return 'This staff record could not be found.';
    const error = removeStaffOperation(register, selected.id);
    if (!error) toast('Staff record removed.');
    return error;
  }

  if (report) {
    const employee = staffFilter ? employeesById.get(staffFilter) : undefined;
    const reportCompanies = new Set(filtered.map(({ employeeId }) => companyForDepartment(organizationGroups,
      organization.find(unit => unit.name === (employeeId ? employeesById.get(employeeId)?.department : undefined)))));
    const company = usesStaffRange && fromStaffNo && reportCompanies.size === 1 ? [...reportCompanies][0]
      : companyForDepartment(organizationGroups, organization.find(unit => unit.name === employee?.department));
    const row = (record: StaffOperationRecord) => [
      ...staffColumns(record), ...fields.map(field => display(field, record.details[field.name], true)),
      ...(showAuditDates ? [record.createdAt ? formatRecordDate(record.createdAt) : 'Not recorded',
        record.updatedAt ? formatRecordDate(record.updatedAt) : 'Not yet updated'] : []),
    ];
    const document: OrganizationReportDocument = {
      ...organizationReportBrand(company, settings), title, filename: `${register}-report`,
      details: usesStaffRange && fromStaffNo && toStaffNo ? [['From Staff No', fromStaffNo], ['To Staff No', toStaffNo]]
        : [['Staff No', employee?.staffNo || employee?.id || 'All staff']],
      tables: [{ columns: [...employeeColumns, ...fields.map(field => field.label), ...timestampColumns], rows: filtered.map(row) }],
    };
    function invalidatePreview() {
      setPreview(false);
      setFilterError('');
    }

    return <>
      <div className="page-heading"><h1 className="page-title">{title}</h1></div>
      <form className="panel toolbar flex-wrap items-end" aria-label={`${title} filters`}
        onSubmit={event => {
          event.preventDefault();
          const rangeError = usesStaffRange ? staffNumberRangeError(fromStaffNo, toStaffNo) : null;
          if (rangeError) return setFilterError(rangeError);
          setFilterError('');
          setPreview(true);
          paging.setPage(1);
        }}>
        {usesStaffRange ? <>
          <SearchableComboboxField id={`${register}-report-from-staff`} label="From Staff No"
            className="w-full sm:max-w-xs" options={employeeOptions} value={fromStaffId}
            onValueChange={value => { setFromStaffId(value); invalidatePreview(); }} />
          <SearchableComboboxField id={`${register}-report-to-staff`} label="To Staff No"
            className="w-full sm:max-w-xs" options={employeeOptions} value={toStaffId}
            onValueChange={value => { setToStaffId(value); invalidatePreview(); }} />
        </> : <SearchableComboboxField id={`${register}-report-staff`} label="Staff No" placeholder="All staff"
          className="w-full sm:max-w-xs" options={employeeOptions} value={staffFilter}
          onValueChange={value => { setStaffFilter(value); invalidatePreview(); }} />}
        <label className="field w-full sm:max-w-xs">Search report
          <Input type="search" value={query} onChange={event => { setQuery(event.target.value); invalidatePreview(); }} />
        </label>
        <Button type="submit">Preview</Button>
        <Button type="button" variant="outline" onClick={() => {
          setQuery('');
          setStaffFilter('');
          setFromStaffId('');
          setToStaffId('');
          invalidatePreview();
        }}>Clear filters</Button>
        {filterError && <p className="basis-full text-sm text-danger" role="alert">{filterError}</p>}
      </form>
      {preview && <section className="panel mt-4 min-w-0" aria-label={`${title} preview`}>
        <OrganizationReportHeader report={document} />
        <OrganizationReportTable label={title} table={{ columns: document.tables[0].columns, rows: paging.items.map(row) }} />
        <Pagination {...paging} />
      </section>}
    </>;
  }

  const exportButton = <Button type="button" variant="outline" onClick={() => downloadCsv(employee ? `${register}-${employee.id}.csv` : `${register}.csv`, [
    [...employeeColumns, ...fields.map(field => field.label), ...timestampColumns],
    ...filtered.map(record => [...staffColumns(record), ...fields.map(field => display(field, record.details[field.name], true)),
      ...(showAuditDates ? [record.createdAt ?? '', record.updatedAt ?? ''] : [])]),
  ])}>
    <Download size={16} aria-hidden="true" />Export
  </Button>;
  const addButton = canEdit && <Button type="button" size={employee ? 'sm' : 'default'} onClick={() => setAction({ kind: 'add' })}>
    <Plus size={16} aria-hidden="true" />Add {itemLabel}
  </Button>;

  return <>
    {employee ? <ProfileActions host={actionHost}>{addButton}</ProfileActions> : <div className="page-heading">
      <h1 className="page-title">{title}</h1>
      <div className="flex flex-wrap gap-2">
        {exportButton}
        {addButton}
      </div>
    </div>}
    <section className={employee ? 'rounded-lg border border-line' : 'panel'} aria-label={title}>
      <div className="toolbar flex-wrap">
        <label className="register-search">
          <Search size={16} aria-hidden="true" />
          <Input type="search" aria-label={`Search ${title.toLowerCase()}`} placeholder="Search records…"
            className="input pl-9" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        {employee && exportButton}
      </div>
      <div role="region" aria-label={`${title} table`} tabIndex={0}
        className="table-wrap focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
        <table className="data-table" aria-label={`${title} records`}>
          <thead><tr>{columnHeadings.map(label => <th key={label} scope="col">{label}</th>)}<th scope="col">Details</th></tr></thead>
          <tbody>
            {paging.items.map(record => <tr key={record.id}>
              {staffColumns(record).map((value, index) => <td key={employeeColumns[index]}>{value}</td>)}
              {visibleFields.map(field => <td key={field.name}>
                <span className="inline-block max-w-56 whitespace-normal break-words">{display(field, record.details[field.name])}</span>
              </td>)}
              {showAuditDates && <>
                <td>{record.createdAt ? formatRecordDate(record.createdAt) : 'Not recorded'}</td>
                <td>{record.updatedAt ? formatRecordDate(record.updatedAt) : 'Not yet updated'}</td>
              </>}
              <td><Button type="button" variant="ghost" size="sm" aria-label={record.employeeId
                ? `View ${itemLabel} for ${name(record.employeeId)}` : `View ${itemLabel}`}
                onClick={() => setAction({ kind: 'view', id: record.id })}>View</Button></td>
            </tr>)}
          </tbody>
        </table>
      </div>
      {!filtered.length && (employee && !search
        ? <p className="border-t border-line p-4 text-sm text-ink/70">No work experience recorded</p>
        : <EmptyState title="No records found" description={search ? 'Try another search.'
          : canEdit ? 'Add a staff record to get started.' : 'Staff records will appear here when available.'} />)}
      <Pagination {...paging} />
    </section>
    <Modal open={action?.kind === 'view' && !!selected} onOpenChange={closeAction} title={`${definition.title} details`}
      description={selected?.employeeId ? `${name(selected.employeeId)} · ${employee ? staffNumber(selected.employeeId) : selected.employeeId}` : definition.title}>
      {selected && <div className="space-y-5">
        <ProfileFields fields={Object.fromEntries(fields.map(field => [field.label, display(field, selected.details[field.name])]))} />
        <div className="modal-actions flex-wrap">
          <Button type="button" variant="outline" className={profileSecondaryButton} onClick={() => setAction(null)}>Close</Button>
          {canEdit && <>
            <Button type="button" variant="outline" className="border-red-200 text-red-700 hover:bg-red-50"
              onClick={() => setAction({ kind: 'remove', id: selected.id })}>Remove</Button>
            <Button type="button" onClick={() => setAction({ kind: 'edit', id: selected.id })}>Edit</Button>
          </>}
        </div>
      </div>}
    </Modal>
    {canEdit && <>
      <ProfileEditor open={adding || (action?.kind === 'edit' && !!selected)} onOpenChange={closeAction}
        title={`${adding ? 'Add' : 'Edit'} ${itemLabel}`} description={employee?.name ?? definition.title}
        fields={editFields} values={selected ? { ...selected.details, employeeId: selected.employeeId ?? undefined } : {}}
        saveLabel={inDraft ? adding ? 'Add to draft' : 'Apply to draft' : `Save ${itemLabel}`} onSave={save} />
      <ProfileRemoveDialog open={action?.kind === 'remove' && !!selected} onOpenChange={closeAction}
        title={`Remove ${itemLabel}`} description={inDraft ? 'Remove this record when you save the profile.'
          : selected?.employeeId ? `Remove this record for ${name(selected.employeeId)}?` : 'Remove this activity?'}
        removeLabel={inDraft ? 'Remove from draft' : `Remove ${itemLabel}`} onRemove={remove} />
    </>}
  </>;
}

export function EmployeeStaffOperationsPage({ register, report = false }: { register: string; report?: boolean }) {
  if (!isStaffOperationRegister(register)) return <EmptyState title="Staff register unavailable" description="Open a register from Employees." />;
  return <StaffRegister key={`${register}:${report}`} register={register} report={report} />;
}

export function EmployeeWorkExperience({ employee, actionHost }: { employee: Employee; actionHost: HTMLElement | null }) {
  return <StaffRegister register="work-experience" report={false} employee={employee} actionHost={actionHost} />;
}
