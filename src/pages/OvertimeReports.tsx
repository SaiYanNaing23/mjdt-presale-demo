import { useState, type FormEvent } from 'react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { OrganizationReportHeader, OrganizationReportTable } from '../components/OrganizationReport';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { DEMO_DATE, employeeOvertimeAmount, employeeOvertimeRate, formatDate, isCalendarDate } from '../data';
import { sortByStaffNumber } from '../lib/staff-order';
import { companyForDepartment } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { overtimePlanSource, overtimePlanSourceLabel, overtimePlanSources } from '../overtimeWorkflow';
import { defaultPayrollPayType, demoPayrollWindow, payrollPeriods } from '../payrollProcess';
import { useStore } from '../store';

const staffOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const dayFormat = { day: 'numeric', month: 'short', year: 'numeric' } as const;
type OvertimeFilters = { companyId: string; department: string; from: string; to: string;
  firstMonth: string; lastMonth: string; firstStaff: string; lastStaff: string; payType: string; status: string; source: string };

export function OvertimeReportsPage({ query }: { query: URLSearchParams }) {
  const planReport = query.get('report') === 'overtime-plan';
  const { employees, employeeClassTypes, overtime, overtimePlans, organization, organizationGroups,
    payrollPayTypes, payrollPeriodWindow, canViewStaffSalary, settings } = useStore();
  const companies = organizationGroups.filter(group => group.kind === 'company');
  const units = new Map(organization.map(unit => [unit.name, unit]));
  const suggestedUnit = units.get(query.get('department') ?? '');
  const firstCompany = companyForDepartment(organizationGroups, suggestedUnit) ?? companies[0];
  const initial: OvertimeFilters = { companyId: firstCompany?.id ?? '', department: suggestedUnit?.name ?? '',
    from: DEMO_DATE, to: DEMO_DATE, firstMonth: '', lastMonth: '', firstStaff: '', lastStaff: '', payType: '', status: '', source: '' };
  const [filters, setFilters] = useState(initial);
  const [preview, setPreview] = useState<OrganizationReportDocument | null>(null);
  const [error, setError] = useState('');
  const title = planReport ? 'Overtime Plan Report' : 'Overtime Detail Report';
  const company = companies.find(item => item.id === filters.companyId);
  const departments = organization.filter(unit => companyForDepartment(organizationGroups, unit)?.id === company?.id);
  const departmentNames = new Set(departments.map(unit => unit.name));
  const staff = employees.filter(employee => departmentNames.has(employee.department) && (!filters.department || filters.department === employee.department));
  const people = new Map(staff.map(employee => [employee.id, employee]));
  const staffOptions = sortByStaffNumber(staff).map(person => ({ value: person.id, label: `${person.staffNo || person.id} · ${person.name}` }));
  const months = payrollPeriods(payrollPeriodWindow ?? demoPayrollWindow).map(month => ({
    ...month, value: month.period, label: formatDate(month.to, { month: 'long', year: 'numeric' }),
  }));
  const approvedSample = (planReport ? overtimePlans : overtime).find(record => record.status === 'Approved'
    && people.has(record.employeeId) && record.date.startsWith(DEMO_DATE.slice(0, 7)));
  const sample = approvedSample ?? (planReport ? overtimePlans : overtime).find(record => people.has(record.employeeId));
  const table = preview?.tables[0];
  const paging = usePagination(table?.rows ?? [], '', 20);
  const statusOptions = ['Pending', 'Approved', 'Rejected', 'Returned'].map(value => ({ value, label: value }));

  function change(patch: Partial<OvertimeFilters>) {
    setFilters(current => ({ ...current, ...patch }));
    setPreview(null);
    setError('');
    paging.setPage(1);
  }

  function selectMonth(position: 'firstMonth' | 'lastMonth', value: string) {
    const month = months.find(item => item.value === value);
    if (position === 'lastMonth') return change({ lastMonth: value, ...(month ? { to: month.to } : {}) });
    const lastMonth = months.find(item => item.value === filters.lastMonth && item.value >= value);
    change({ firstMonth: value, lastMonth: lastMonth?.value ?? '',
      ...(month ? { from: month.from, to: lastMonth?.to ?? month.to } : {}) });
  }

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!company) return setError('Choose a company.');
    if (!isCalendarDate(filters.from) || !isCalendarDate(filters.to) || filters.from > filters.to) return setError('Choose a valid date range.');
    const first = people.get(filters.firstStaff);
    const last = people.get(filters.lastStaff);
    const lower = first?.staffNo || first?.id;
    const upper = last?.staffNo || last?.id;
    if (lower && upper && staffOrder.compare(lower, upper) > 0) return setError('To Staff No must be on or after From Staff No.');
    const match = (items: typeof overtime | typeof overtimePlans) => items.flatMap(record => {
      const person = people.get(record.employeeId);
      if (!person || record.date < filters.from || record.date > filters.to || (filters.status && record.status !== filters.status)) return [];
      if (filters.source && 'hours' in record && overtimePlanSource(record) !== filters.source) return [];
      const number = person.staffNo || person.id;
      if ((lower && staffOrder.compare(number, lower) < 0) || (upper && staffOrder.compare(number, upper) > 0)) return [];
      if (filters.payType && (person.payTypeId ?? defaultPayrollPayType.id) !== filters.payType) return [];
      return [{ record, person, number }];
    }).sort((left, right) => staffOrder.compare(left.number, right.number) || left.record.date.localeCompare(right.record.date));
    const columns = ['Staff No', 'Staff Name', 'Department', 'Position', 'Overtime Date', 'Overtime Type', 'In Time', 'Out Time', 'Planned Hours',
      ...(planReport ? ['Plan Source', 'Approver'] : ['Actual Hours', ...(canViewStaffSalary ? ['OT Amount (MMK)'] : [])]), 'Status', 'Remarks'];
    const rows = match(planReport ? overtimePlans : overtime).map(({ record, person, number }) => {
      const common = [number, person.name, person.department, person.role, record.date, record.overtimeTypeName ?? '',
        record.start ?? '', record.end ?? ''];
      if ('hours' in record) return [...common, record.hours, overtimePlanSourceLabel(record),
        employees.find(item => item.id === record.approverId)?.name ?? record.approverId, record.status, record.note || record.reason];
      const amount = employeeOvertimeAmount(record.actual, employeeOvertimeRate(person, employeeClassTypes));
      return [...common, record.planned, record.actual, ...(canViewStaffSalary ? [amount ?? 'Rate not set'] : []),
        record.status, record.note || record.reason];
    });
    setPreview({ ...organizationReportBrand(company, settings), title,
      filename: `overtime-${planReport ? 'plan' : 'detail'}-${filters.from}-to-${filters.to}`,
      details: [['Department', filters.department || 'All departments'],
        ['From Date', formatDate(filters.from, dayFormat)], ['To Date', formatDate(filters.to, dayFormat)],
        ...(planReport && filters.source ? [['Plan Source', overtimePlanSources.find(item => item.value === filters.source)?.label ?? filters.source] as const] : [])],
      tables: [{ columns, rows }] });
    setError('');
    paging.setPage(1);
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{title}</h1></div>
    <form className="panel grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3" aria-label={`${title} filters`} onSubmit={run} noValidate>
      {sample && <div className="sm:col-span-full">
        <DemoFilterHint onApply={() => change({ from: sample.date, to: sample.date, firstMonth: '', lastMonth: '',
          firstStaff: '', lastStaff: '', payType: '', status: '', source: '' })}>{formatDate(sample.date, dayFormat)} · {people.get(sample.employeeId)?.name}</DemoFilterHint>
      </div>}
      {companies.length > 1 && <SearchableComboboxField id="overtime-report-company" label="Company" options={companies.map(item => ({
        value: item.id, label: item.description,
      }))} required value={filters.companyId} onValueChange={companyId => change({ companyId, department: '', firstStaff: '', lastStaff: '' })} />}
      <SearchableComboboxField id="overtime-report-department" label="Department" options={[{ value: '', label: 'All departments' },
        ...departments.map(unit => ({ value: unit.name, label: unit.name }))]} value={filters.department}
        onValueChange={department => change({ department, firstStaff: '', lastStaff: '' })} />
      {!planReport && <>
        <SearchableComboboxField id="overtime-report-first-month" label="From Payroll Month" options={months} value={filters.firstMonth}
          onValueChange={month => selectMonth('firstMonth', month)} />
        <SearchableComboboxField id="overtime-report-last-month" label="To Payroll Month" options={months.filter(month => month.value >= filters.firstMonth)}
          value={filters.lastMonth} onValueChange={month => selectMonth('lastMonth', month)} />
        <SearchableComboboxField id="overtime-report-pay-type" label="Pay Type" options={[{ value: '', label: 'All pay types' },
          ...payrollPayTypes.map(type => ({ value: type.id, label: type.name }))]} value={filters.payType} onValueChange={payType => change({ payType })} />
      </>}
      <DatePicker label="From Date" required value={filters.from} onValueChange={from => change({ from, firstMonth: '' })} />
      <DatePicker label="To Date" required value={filters.to} min={filters.from || undefined}
        onValueChange={to => change({ to, lastMonth: '' })} />
      <SearchableComboboxField id="overtime-report-first-staff" label="From Staff No" options={staffOptions} placeholder="First available staff"
        value={filters.firstStaff} onValueChange={firstStaff => change({ firstStaff })} />
      <SearchableComboboxField id="overtime-report-last-staff" label="To Staff No" options={staffOptions} placeholder="Last available staff"
        value={filters.lastStaff} onValueChange={lastStaff => change({ lastStaff })} />
      <SearchableComboboxField id="overtime-report-status" label="Status" options={[{ value: '', label: 'All statuses' }, ...statusOptions]}
        value={filters.status} onValueChange={status => change({ status })} />
      {planReport && <SearchableComboboxField id="overtime-report-plan-source" label="Plan Source"
        options={[{ value: '', label: 'All sources' }, ...overtimePlanSources]} value={filters.source}
        onValueChange={source => change({ source })} />}
      {error && <p className="text-sm text-danger sm:col-span-full" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-full">
        <Button type="submit">Preview</Button>
        <Button type="button" variant="outline" onClick={() => change(initial)}>Clear filters</Button>
      </div>
    </form>
    {preview && table && <section className="panel mt-4 min-w-0" aria-label={`${title} preview`}>
      <OrganizationReportHeader report={preview} />
      <OrganizationReportTable label={title} table={{ columns: table.columns, rows: paging.items }} />
      <Pagination {...paging} />
    </section>}
  </>;
}
