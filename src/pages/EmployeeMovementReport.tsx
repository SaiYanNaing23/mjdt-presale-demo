import { useId, useState, type FormEvent } from 'react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { OrganizationReportHeader, OrganizationReportTable } from '../components/OrganizationReport';
import { Pagination, usePagination } from '../components/pagination';
import { EmptyState } from '../components/ui';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { formatDate, isCalendarDate, money } from '../data';
import { companyForDepartment, groupIdsForDepartment } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { currentMovementDate, type StaffMovement, type StaffMovementKind } from '../staffMovement';
import { useStore } from '../store';

const dateText = (value: string) => formatDate(value, { day: 'numeric', month: 'short', year: 'numeric' });
const compareCode = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare;
const salaryColumns = ['Prior basic pay (MMK)', 'Basic pay (MMK)'];

const changeColumns = {
  promotion: ['Department', 'Prior position', 'Position', 'Prior grade', 'Grade'],
  demotion: ['Department', 'Prior position', 'Position', 'Prior grade', 'Grade'],
  transfer: ['Prior department', 'Department', 'Prior position', 'Position', 'Prior grade', 'Grade'],
  'salary-change': ['Department', 'Position'],
  termination: ['Department', 'Position', 'Termination type'],
};

const reportDefinitions = {
  'salary-change': { title: 'Salary Change Report', kind: 'salary-change', filter: 'date', financialYear: true },
  transfer: { title: 'Transfer Report', kind: 'transfer', filter: 'order' },
  demotion: { title: 'Demotion Staff', kind: 'demotion', filter: 'date' },
  termination: { title: 'Staff Termination', kind: 'termination', filter: 'termination' },
  'termination-order': { title: 'Staff Termination By Order No', kind: 'termination', filter: 'order', financialYear: true },
  staff: { title: 'Promotion Report By Staff No', kind: 'promotion', filter: 'staff', financialYear: true },
  order: { title: 'Promotion Report By Order No', kind: 'promotion', filter: 'order', financialYear: true },
  organization: { title: 'Promotion Report By Organization', kind: 'promotion', filter: 'organization', financialYear: true },
} as const satisfies Record<string, { title: string; kind: StaffMovementKind & keyof typeof changeColumns;
  filter: 'date' | 'order' | 'staff' | 'organization' | 'termination'; financialYear?: boolean }>;

type MovementReportView = keyof typeof reportDefinitions;
type Criteria = { from: string; to: string; organization: string; termination: string };
const emptyCriteria: Criteria = { from: '', to: '', organization: '', termination: '' };

function reportChanges(record: StaffMovement) {
  const { before, after } = record;
  if (record.kind === 'transfer') return [before.department, after.department, before.role, after.role, before.grade ?? '', after.grade ?? ''];
  if (record.kind === 'termination') return [after.department, after.role, record.terminationType ?? ''];
  if (record.kind === 'salary-change') return [after.department, after.role];
  return [after.department, before.role, after.role, before.grade ?? '', after.grade ?? ''];
}

export function EmployeeMovementReport({ view = '', promotion = false }: { view?: string; promotion?: boolean }) {
  const known = Object.hasOwn(reportDefinitions, view) && (reportDefinitions[view as MovementReportView].kind === 'promotion') === promotion;
  if (!known) return <EmptyState title="Staff report unavailable" description="Open a report from Employees." />;
  return <MovementReport key={view} view={view as MovementReportView} />;
}

function MovementReport({ view }: { view: MovementReportView }) {
  const { employees, staffMovements, organization, organizationGroups, settings, financialYear,
    employeeCodeRecords, canViewStaffSalary } = useStore();
  const { title, kind, filter } = reportDefinitions[view];
  const usesDates = filter === 'date' || filter === 'termination';
  const usesOrganization = filter === 'organization' || filter === 'termination';
  const showPay = canViewStaffSalary && (kind === 'salary-change' || kind === 'promotion' || kind === 'demotion');
  const year = 'financialYear' in reportDefinitions[view] ? financialYear : null;
  const [criteria, setCriteria] = useState(emptyCriteria);
  const [companyId, setCompanyId] = useState('');
  const [previewed, setPreviewed] = useState(false);
  const [error, setError] = useState('');
  const id = useId();

  const companies = organizationGroups.filter(group => group.kind === 'company');
  const company = companies.find(item => item.id === companyId) ?? companies[0];
  const departments = new Map(organization.map(department => [department.name, department]));
  const companyDepartments = organization.filter(department => !company || companyForDepartment(organizationGroups, department)?.id === company.id);
  const organizationOptions = [
    ...(company ? [{ value: `group:${company.id}`, label: `${company.description} · Company` }] : []),
    ...organizationGroups.filter(group => group.kind === 'branch' && (!company || group.parentId === company.id))
      .map(group => ({ value: `group:${group.id}`, label: `${group.description} · Branch` })),
    ...companyDepartments.map(department => ({ value: `department:${department.name}`, label: department.name })),
  ];
  const people = new Map(employees.map(employee => [employee.id, employee]));
  const staffNo = (record: StaffMovement) => people.get(record.employeeId)?.staffNo || record.staffNo || record.employeeId;
  const employeeName = (record: StaffMovement) => people.get(record.employeeId)?.name ?? record.employeeName;
  const matchesCompany = (name: string) => !company || companyForDepartment(organizationGroups, departments.get(name))?.id === company.id;
  const records = staffMovements.filter(record => record.kind === kind
    && (matchesCompany(record.before.department) || matchesCompany(record.after.department))
    && (!year || (record.date >= year.startDate && record.date <= year.endDate)));
  const orderOptions = [...new Set(records.map(record => record.order).filter(Boolean))]
    .sort(compareCode).map(value => ({ value, label: value }));
  const staffOptions = [...new Map(records.map(record => [record.employeeId, record])).values()].map(record => {
    const value = staffNo(record);
    const name = employeeName(record);
    return { value, label: name ? `${name} · ${value}` : value };
  }).sort((left, right) => compareCode(left.value, right.value));
  const terminationTypes = [...new Set([
    ...employeeCodeRecords['termination-type'].map(item => item.name),
    ...records.flatMap(record => record.terminationType ? [record.terminationType] : []),
  ])].sort(compareCode).map(value => ({ value, label: value }));
  const rangeOptions = filter === 'staff' ? staffOptions : orderOptions;
  const rangeName = filter === 'staff' ? 'Staff No.' : 'Order No.';
  const requiredRange = filter === 'order' || filter === 'staff' || filter === 'date';
  const selectedOrganization = organizationOptions.find(option => option.value === criteria.organization);

  function matchesOrganization(name: string) {
    if (!selectedOrganization) return true;
    if (criteria.organization === `department:${name}`) return true;
    const department = departments.get(name);
    return Boolean(department && groupIdsForDepartment(organizationGroups, department)
      .some(groupId => criteria.organization === `group:${groupId}`));
  }

  const filtered = previewed ? records.filter(record => {
    if (!matchesOrganization(record.before.department) && !matchesOrganization(record.after.department)) return false;
    if (criteria.termination && record.terminationType !== criteria.termination) return false;
    if (usesDates && criteria.from && (record.date < criteria.from || record.date > criteria.to)) return false;
    if (filter === 'staff' || filter === 'order') {
      const value = filter === 'staff' ? staffNo(record) : record.order;
      return Boolean(value) && compareCode(criteria.from, value) <= 0 && compareCode(value, criteria.to) <= 0;
    }
    return true;
  }) : [];
  const paging = usePagination(filtered, JSON.stringify([company?.id, criteria]));
  const headings = ['Staff No.', 'Employee', 'Order No.', 'Effective date', ...changeColumns[kind], ...(showPay ? salaryColumns : []), 'Remarks'];
  const row = (record: StaffMovement) => [staffNo(record), employeeName(record) ?? '', record.order,
    dateText(record.date), ...reportChanges(record), ...(showPay ? [record.before.salary, record.after.salary] : []), record.notes];
  const report: OrganizationReportDocument = {
    ...organizationReportBrand(company, settings), filename: `staff-${kind}-${filter}`, title,
    details: [
      ...(criteria.from ? [[`From ${usesDates ? 'date' : rangeName}`, usesDates ? dateText(criteria.from) : criteria.from] as const] : []),
      ...(criteria.to ? [[`To ${usesDates ? 'date' : rangeName}`, usesDates ? dateText(criteria.to) : criteria.to] as const] : []),
      ...(selectedOrganization ? [['Organization', selectedOrganization.label] as const] : []),
      ...(criteria.termination ? [['Termination type', criteria.termination] as const] : []),
      ...(year ? [['Financial year', `${dateText(year.startDate)} to ${dateText(year.endDate)}`] as const] : []),
      ['Report date', dateText(currentMovementDate())],
    ],
    tables: [{ columns: headings, rows: filtered.map(row) }],
  };

  function clearPreview() {
    setPreviewed(false);
    setError('');
  }

  function change(field: keyof Criteria, value: string) {
    setCriteria(previous => ({ ...previous, [field]: value }));
    clearPreview();
  }

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (usesDates && (requiredRange || criteria.from || criteria.to)) {
      if (!isCalendarDate(criteria.from) || !isCalendarDate(criteria.to)) return setError('Enter both dates.');
      if (criteria.from > criteria.to) return setError('The start date must be on or before the end date.');
    }
    if (filter === 'staff' || filter === 'order') {
      if (![criteria.from, criteria.to].every(code => rangeOptions.some(option => option.value === code))) {
        return setError(filter === 'staff' ? 'Choose both staff numbers.' : 'Choose both order numbers.');
      }
      if (compareCode(criteria.from, criteria.to) > 0) return setError('The start of the range must be on or before the end.');
    }
    if (filter === 'organization' && !selectedOrganization) return setError('Choose an organization.');
    setError('');
    setPreviewed(true);
  }

  const sample = records.find(record => record.id.startsWith('demo-movement-'));
  const sampleOrganization = sample ? organizationOptions.find(option => option.value === `department:${sample.after.department}`)
    ?? organizationOptions[0] : undefined;
  const sampleRange = sample ? usesDates ? sample.date : filter === 'staff' ? staffNo(sample) : filter === 'order' ? sample.order : '' : '';
  function useSampleFilters() {
    setCriteria({ ...emptyCriteria, from: sampleRange, to: sampleRange,
      organization: usesOrganization ? sampleOrganization?.value ?? '' : '',
      termination: filter === 'termination' ? sample?.terminationType ?? '' : '',
    });
    clearPreview();
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{title}</h1></div>
    <form className="panel toolbar flex-wrap items-end" aria-label={`${title} filters`} onSubmit={preview} noValidate>
      {companies.length > 1 && <SearchableComboboxField id={`${id}-company`} label="Company" className="w-full sm:max-w-xs"
        options={companies.map(item => ({ value: item.id, label: item.description }))} value={company?.id ?? ''}
        onValueChange={value => { setCompanyId(value); setCriteria(emptyCriteria); clearPreview(); }} />}
      {(filter === 'staff' || filter === 'order') && (['from', 'to'] as const).map(field => <SearchableComboboxField
        key={field} id={`${id}-${field}`} label={`${field === 'from' ? 'From' : 'To'} ${rangeName}`} options={rangeOptions}
        value={criteria[field]} className="w-full sm:max-w-xs" onValueChange={value => change(field, value)} required />)}
      {usesOrganization && <SearchableComboboxField id={`${id}-organization`} label="Organization" options={organizationOptions}
        value={criteria.organization} className="w-full sm:max-w-xs" onValueChange={value => change('organization', value)}
        placeholder={filter === 'termination' ? 'All organizations' : undefined} required={filter === 'organization'} />}
      {filter === 'termination' && <SearchableComboboxField id={`${id}-termination`} label="Termination type" options={terminationTypes}
        value={criteria.termination} className="w-full sm:max-w-xs" onValueChange={value => change('termination', value)} placeholder="All types" />}
      {usesDates && <>
        <DatePicker label="From date" value={criteria.from} className="w-full sm:max-w-52" onValueChange={value => change('from', value)} required={requiredRange} />
        <DatePicker label="To date" value={criteria.to} className="w-full sm:max-w-52" onValueChange={value => change('to', value)} required={requiredRange} />
      </>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Preview</Button>
        <Button type="button" variant="outline" onClick={() => { setCriteria(emptyCriteria); clearPreview(); }}>Clear filters</Button>
      </div>
      {error && <p role="alert" className="basis-full text-sm text-red-700">{error}</p>}
    </form>
    {sample && <div className="mt-3"><DemoFilterHint onApply={useSampleFilters}>
      {dateText(sample.date)} · {filter === 'organization' ? sampleOrganization?.label : filter === 'staff' ? employeeName(sample) : sample.order}
    </DemoFilterHint></div>}
    {previewed && <section className="panel mt-4" aria-label={`${title} preview`}>
      <OrganizationReportHeader report={report} />
      <OrganizationReportTable label={`${title} table`} table={{ columns: headings,
        rows: paging.items.map(record => row(record).map(value => typeof value === 'number' ? money(value) : value)) }} />
      <Pagination {...paging} />
    </section>}
  </>;
}
