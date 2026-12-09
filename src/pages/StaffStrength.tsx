import { useId, useState, type FormEvent } from 'react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { OrganizationReportHeader } from '../components/OrganizationReport';
import { Pagination, usePagination } from '../components/pagination';
import { Button, EmptyState } from '../components/ui';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { DEMO_DATE, formatDate, isCalendarDate, type Employee } from '../data';
import { buildOrganizationChart, type OrganizationDepartment, type OrganizationSection } from '../organizationChart';
import { companyForDepartment, groupIdsForDepartment, primaryCompanyId, type OrganizationGroup } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import type { StaffMovement } from '../staffMovement';
import { useStore } from '../store';

type OrganizationChoice = { value: string; label: string; group?: OrganizationGroup; department?: string; employeeIds?: Set<string> };
const organizationColumns = ['Department', 'Actual', 'New', 'Termination', 'Transfer In', 'Transfer Out'];
const monthlyColumns = ['Department', 'Male', 'Female', 'Total'];

function organizationChoices(groups: readonly OrganizationGroup[], chart: readonly OrganizationDepartment[]): OrganizationChoice[] {
  const sectionEmployees = (sections: readonly OrganizationSection[]) => new Set(sections.flatMap(section =>
    section.positions.flatMap(position => position.employees.map(employee => employee.id))));
  const companies = groups.filter(group => group.kind === 'company');
  return [
    ...companies.flatMap(company => [
      { value: `group:${company.id}`, label: company.description, group: company },
      ...groups.flatMap(group => group.kind === 'branch' && group.parentId === company.id
        ? [{ value: `group:${group.id}`, label: `${group.description} · ${company.description}`, group }] : []),
    ]),
    ...chart.flatMap(department => [
      { value: JSON.stringify([department.name]), label: department.name, department: department.name },
      ...department.teams.flatMap(team => [
        { value: JSON.stringify([department.name, team.name]), label: `${team.name} · ${department.name}`,
          department: department.name, employeeIds: sectionEmployees(team.sections) },
        ...team.sections.map(section => ({ value: JSON.stringify([department.name, team.name, section.name]),
          label: `${section.name} · ${team.name} · ${department.name}`, department: department.name,
          employeeIds: sectionEmployees([section]),
        })),
      ]),
    ]),
  ];
}

export function staffTransferHistory(movements: readonly StaffMovement[]) {
  const transfers = new Map<string, StaffMovement[]>();
  for (const movement of movements) {
    if (movement.kind !== 'transfer' || movement.before.department === movement.after.department) continue;
    const history = transfers.get(movement.employeeId) ?? [];
    history.push(movement);
    transfers.set(movement.employeeId, history);
  }
  transfers.forEach(history => history.sort((left, right) => right.date.localeCompare(left.date)));
  return transfers;
}

export function staffDepartmentOn(employee: Employee, history: readonly StaffMovement[], date: string) {
  return history.reduce((department, transfer) => transfer.date > date ? transfer.before.department : department, employee.department);
}

function strengthRows(departments: readonly string[], employees: readonly Employee[], movements: readonly StaffMovement[],
  date: string, isMonthly: boolean) {
  const metrics = new Map(departments.map(department => [department, new Array<number>(isMonthly ? 3 : 5).fill(0)]));
  const transfers = staffTransferHistory(movements);
  const monthStart = `${date.slice(0, 7)}-01`;
  function add(department: string, index: number) {
    const values = metrics.get(department);
    if (values) values[index]++;
  }
  for (const employee of employees) {
    const history = transfers.get(employee.id) ?? [];
    const active = (!isCalendarDate(employee.joined) || employee.joined <= date)
      && (!isCalendarDate(employee.employmentEndedOn) || employee.employmentEndedOn > date);
    const department = staffDepartmentOn(employee, history, date);
    if (isMonthly) {
      if (!active) continue;
      const gender = employee.gender?.trim().toLowerCase();
      if (gender === 'male') add(department, 0);
      if (gender === 'female') add(department, 1);
      add(department, 2);
      continue;
    }
    if (active) add(department, 0);
    if (isCalendarDate(employee.joined) && employee.joined >= monthStart && employee.joined <= date) {
      add(staffDepartmentOn(employee, history, employee.joined), 1);
    }
    if (isCalendarDate(employee.employmentEndedOn) && employee.employmentEndedOn >= monthStart && employee.employmentEndedOn <= date) {
      add(staffDepartmentOn(employee, history, employee.employmentEndedOn), 2);
    }
    for (const transfer of history) {
      if (transfer.date < monthStart || transfer.date > date) continue;
      add(transfer.after.department, 3);
      add(transfer.before.department, 4);
    }
  }
  return Array.from(metrics, ([department, values]) => ({ department, values }));
}

type StrengthReportView = 'organization' | 'month-year';

export function StaffStrengthPage({ view }: { view: StrengthReportView }) {
  const { organization, organizationGroups, employees, staffMovements, settings } = useStore();
  const companies = organizationGroups.filter(item => item.kind === 'company');
  const [node, setNode] = useState('');
  const [companyId, setCompanyId] = useState(companies[0]?.id ?? '');
  const [date, setDate] = useState(DEMO_DATE);
  const [applied, setApplied] = useState<{ node: string; date: string }>();
  const [error, setError] = useState('');
  const id = useId();
  const isMonthly = view === 'month-year';
  const title = isMonthly ? 'Staff Strength by Month and Year' : 'Staff Strength by Organization';
  const chart = buildOrganizationChart(organization, employees);
  const departmentRecords = new Map(organization.map(department => [department.name, department]));
  const filterCompany = companies.find(item => item.id === companyId) ?? companies[0];
  const options = isMonthly ? [] : organizationChoices(
    organizationGroups.filter(group => group.id === filterCompany?.id || (group.kind === 'branch' && group.parentId === filterCompany?.id)),
    chart.filter(unit => companyForDepartment(organizationGroups, departmentRecords.get(unit.name))?.id === filterCompany?.id),
  );
  const sampleCompany = companies.find(item => item.id === primaryCompanyId) ?? companies[0];
  const selected = options.find(option => option.value === applied?.node);
  const group = selected?.group;
  const company = isMonthly ? companies.find(item => item.id === applied?.node)
    : group?.kind === 'company' ? group
      : group?.kind === 'branch' ? companies.find(item => item.id === group.parentId)
        : companyForDepartment(organizationGroups, departmentRecords.get(selected?.department ?? ''));
  const departments = chart.filter(department => {
    if (selected?.department) return department.name === selected.department;
    const record = departmentRecords.get(department.name);
    if (isMonthly) return !company || companyForDepartment(organizationGroups, record)?.id === company.id;
    return !group || (record && groupIdsForDepartment(organizationGroups, record).includes(group.id));
  }).map(department => department.name);
  const staff = selected?.employeeIds ? employees.filter(employee => selected.employeeIds?.has(employee.id)) : employees;
  const columns = isMonthly ? monthlyColumns : organizationColumns;
  const hasSelection = isMonthly ? !companies.length || Boolean(company) : Boolean(selected);
  const rows = applied && hasSelection ? strengthRows(departments, staff, staffMovements, applied.date, isMonthly) : [];
  const paging = usePagination(rows, JSON.stringify([view, applied]));
  const totals = columns.slice(1).map((_, index) => rows.reduce((sum, row) => sum + row.values[index], 0));
  const report: OrganizationReportDocument | undefined = applied && hasSelection ? {
    ...organizationReportBrand(company, settings),
    filename: `staff-strength-${view}-${applied.date}`,
    title,
    details: [
      ['Required date', formatDate(applied.date, { day: 'numeric', month: 'long', year: 'numeric' })],
      ...(selected && group?.kind !== 'company' ? [['Organization', group?.description ?? selected.label] as [string, string]] : []),
    ],
    tables: rows.length ? [{ columns, rows: [...rows.map(row => [row.department, ...row.values]), ['Total', ...totals]] }] : [],
  } : undefined;

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isMonthly && !options.some(option => option.value === node)) return setError('Choose an organization.');
    if (!isCalendarDate(date)) return setError('Choose a valid required date.');
    setError('');
    setApplied({ node: isMonthly ? filterCompany?.id ?? '' : node, date });
  }

  function clearPreview() {
    setError('');
    setApplied(undefined);
  }

  function cancel() {
    setNode('');
    setCompanyId(companies[0]?.id ?? '');
    setDate(DEMO_DATE);
    clearPreview();
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{title}</h1></div>
    <form className="panel toolbar flex-wrap items-end" aria-label="Staff strength filters" onSubmit={preview}>
      {companies.length > 1 && <SearchableComboboxField id={`${id}-company`} label="Company"
        options={companies.map(company => ({ value: company.id, label: company.description }))} value={filterCompany?.id ?? ''}
        onValueChange={value => { setCompanyId(value); setNode(''); clearPreview(); }} className="w-full sm:max-w-xs" required />}
      {!isMonthly && <SearchableComboboxField id={`${id}-organization`} label="Organization" options={options}
        value={node} onValueChange={value => { setNode(value); clearPreview(); }} className="w-full sm:max-w-xs" required />}
      <DatePicker label="Required Date" value={date} className="w-full sm:max-w-52" required
        onValueChange={value => { setDate(value); clearPreview(); }} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Preview</Button>
        <Button type="button" variant="outline" onClick={cancel}>Cancel</Button>
      </div>
      {error && <p className="basis-full text-sm text-red-700" role="alert">{error}</p>}
    </form>
    {sampleCompany && <div className="mt-3"><DemoFilterHint onApply={() => {
      setCompanyId(sampleCompany.id);
      setNode(`group:${sampleCompany.id}`);
      setDate(DEMO_DATE);
      clearPreview();
    }}>{formatDate(DEMO_DATE, { day: 'numeric', month: 'long', year: 'numeric' })} · {sampleCompany.description}</DemoFilterHint></div>}
    {report && <section className="panel mt-4" aria-label="Staff strength preview">
      <OrganizationReportHeader report={report} />
      <p className="px-5 py-3 text-sm text-muted">{isMonthly
        ? 'Headcount as of the selected date. Total includes staff whose gender is unspecified or outside the Male and Female categories.'
        : 'Actual is headcount at the end of the selected date. Changes cover the start of that month through the selected date. Team and section selections use current assignments.'}</p>
      {rows.length ? <div className="table-wrap" role="region" aria-label="Staff strength table" tabIndex={0}>
        <table className="data-table">
          <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
          <tbody>{paging.items.map(row => <tr key={row.department}>
            <td>{row.department}</td>
            {row.values.map((value, index) => <td key={columns[index + 1]} className="tabular-nums">{value}</td>)}
          </tr>)}</tbody>
          <tfoot><tr><th scope="row">Total</th>
            {totals.map((value, index) => <td key={columns[index + 1]} className="tabular-nums">{value}</td>)}
          </tr></tfoot>
        </table>
      </div> : <EmptyState title="No staff strength records" description="Choose another date or organization and preview again." />}
      <Pagination {...paging} />
    </section>}
  </>;
}
