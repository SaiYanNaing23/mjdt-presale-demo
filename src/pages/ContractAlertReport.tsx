import { useId, useState, type FormEvent } from 'react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { OrganizationReportHeader, OrganizationReportTable } from '../components/OrganizationReport';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { contractAlertDate, isContractReviewDue } from '../contractPolicy';
import { contractAlertStatuses, formatDate, isCalendarDate } from '../data';
import { sortByStaffNumber } from '../lib/staff-order';
import { companyForDepartment } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { currentMovementDate } from '../staffMovement';
import { useStore } from '../store';

const title = 'Contract Alert Report';
const columns = ['Staff No', 'Staff Name', 'Department', 'Position', 'Contract start date', 'Contract expiry date', 'Alert date', 'Status', 'Alert'];
const dateOptions = { day: '2-digit', month: 'short', year: 'numeric' } as const;
const alertWindows = [{ value: '', label: 'All contracts' }, { value: 'due', label: 'Review now' }];
const defaultFilters = { department: '', employee: '', from: '', to: '', status: '', window: '' };
const dateText = (value?: string) => value && isCalendarDate(value) ? formatDate(value, dateOptions) : '';

export function ContractAlertReportPage() {
  const { employees, organization, organizationGroups, contractAlerts, settings } = useStore();
  const [companyId, setCompanyId] = useState('');
  const [filters, setFilters] = useState(defaultFilters);
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState('');
  const fieldId = useId();
  const companies = organizationGroups.filter(group => group.kind === 'company');
  const company = companies.find(item => item.id === companyId) ?? companies[0];
  const departments = organization.filter(unit => company && companyForDepartment(organizationGroups, unit)?.id === company.id);
  const companyDepartments = new Set(departments.map(department => department.name));
  const people = sortByStaffNumber(employees.filter(employee => companyDepartments.has(employee.department)));
  const peopleById = new Map(people.map(employee => [employee.id, employee]));
  const selectedStaff = peopleById.get(filters.employee);
  const today = currentMovementDate();
  const visibleContracts = contractAlerts.flatMap(contract => {
    const employee = peopleById.get(contract.employeeId);
    return employee ? [{ contract, employee, due: isContractReviewDue(contract, today) }] : [];
  });
  const matches = visibleContracts.filter(({ contract, employee, due }) =>
    (!filters.department || filters.department === employee.department)
    && (!filters.employee || filters.employee === employee.id)
    && (!filters.from || contract.expires >= filters.from)
    && (!filters.to || contract.expires <= filters.to)
    && (!filters.status || contract.status === filters.status)
    && (!filters.window || due),
  ).sort((first, second) => first.contract.expires.localeCompare(second.contract.expires));
  const rows = matches.map(({ contract, employee, due }) => [employee.staffNo || employee.id, employee.name, employee.department,
    employee.role, dateText(contract.starts), dateText(contract.expires), dateText(contractAlertDate(contract.expires)), contract.status,
    due ? 'Alert active' : contract.status === 'Due for review' ? 'Upcoming' : 'Reviewed']);
  const paging = usePagination(rows, JSON.stringify([company?.id, filters]));
  const sample = visibleContracts.find(({ contract }) => contract.id.startsWith('demo-contract-') && isCalendarDate(contract.expires));
  const report: OrganizationReportDocument = {
    ...organizationReportBrand(company, settings), title, filename: 'contract-alert-report',
    details: [
      ['Report date', dateText(today)], ['Department', filters.department || 'All departments'],
      ...(selectedStaff ? [['Staff No', selectedStaff.staffNo || selectedStaff.id] as const] : []),
      ...(filters.from && filters.to ? [['Expiry from', dateText(filters.from)], ['Expiry to', dateText(filters.to)]] as const : []),
      ...(filters.status ? [['Status', filters.status] as const] : []),
      ...(filters.window ? [['Alert window', 'Review now'] as const] : []),
    ],
    tables: [{ columns, rows }],
  };

  function update(next: typeof filters) {
    setFilters(next);
    setShowPreview(false);
    setError('');
  }

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((filters.from || filters.to) && (!isCalendarDate(filters.from) || !isCalendarDate(filters.to) || filters.from > filters.to)) {
      setError('Choose a valid contract expiry date range.');
      return;
    }
    setError('');
    setShowPreview(true);
    paging.setPage(1);
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{title}</h1></div>
    <form className="panel toolbar flex-wrap items-end" aria-label={`${title} filters`} onSubmit={preview} noValidate>
      {companies.length > 1 && <SearchableComboboxField id={`${fieldId}-company`} label="Company" className="w-full sm:max-w-52"
        value={company?.id ?? ''} options={companies.map(item => ({ value: item.id, label: item.description }))}
        onValueChange={value => { setCompanyId(value); update({ ...filters, department: '', employee: '' }); }} />}
      <SearchableComboboxField id={`${fieldId}-department`} label="Department" className="w-full sm:max-w-52"
        value={filters.department} onValueChange={value => update({ ...filters, department: value, employee: '' })}
        options={[{ value: '', label: 'All departments' }, ...departments.map(department => ({ value: department.name, label: department.name }))]} />
      <SearchableComboboxField id={`${fieldId}-staff`} label="Staff No" className="w-full sm:max-w-60" value={filters.employee}
        onValueChange={value => update({ ...filters, employee: value })} options={[{ value: '', label: 'All staff' },
          ...people.filter(employee => !filters.department || filters.department === employee.department)
            .map(employee => ({ value: employee.id, label: `${employee.staffNo || employee.id} · ${employee.name}` }))]} />
      <DatePicker label="Expiry from" value={filters.from} className="w-full sm:max-w-44"
        onValueChange={value => update({ ...filters, from: value })} />
      <DatePicker label="Expiry to" value={filters.to} className="w-full sm:max-w-44"
        onValueChange={value => update({ ...filters, to: value })} />
      <SearchableComboboxField id={`${fieldId}-status`} label="Status" className="w-full sm:max-w-48"
        value={filters.status} onValueChange={value => update({ ...filters, status: value })}
        options={[{ value: '', label: 'All statuses' }, ...contractAlertStatuses.map(value => ({ value, label: value }))]} />
      <SearchableComboboxField id={`${fieldId}-window`} label="Alert window" className="w-full sm:max-w-44"
        value={filters.window} onValueChange={value => update({ ...filters, window: value })} options={alertWindows} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Preview</Button>
        <Button type="button" variant="outline" onClick={() => update(defaultFilters)}>Clear filters</Button>
      </div>
      {error && <p className="basis-full text-sm text-danger" role="alert">{error}</p>}
    </form>
    {sample && <div className="mt-3"><DemoFilterHint onApply={() => update({ ...defaultFilters,
      from: sample.contract.expires, to: sample.contract.expires })}>
      {sample.employee.name} · {dateText(sample.contract.expires)}
    </DemoFilterHint></div>}
    {showPreview && <section className="panel mt-4 min-w-0" aria-label={`${title} preview`}>
      <OrganizationReportHeader report={report} />
      <OrganizationReportTable label={`${title} table`} table={{ columns, rows: paging.items }} />
      <Pagination {...paging} />
    </section>}
  </>;
}
