import { useId, useState, type FormEvent } from 'react';
import { Printer } from 'lucide-react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Button } from '../components/ui';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { OrganizationReportHeader, OrganizationReportTable } from '../components/OrganizationReport';
import { getAttendanceRecords } from '../attendanceRecords';
import { canViewModule } from '../accessControl';
import { DEMO_DATE, formatDate, isCalendarDate, money, payrollGroupDateRange, type Employee, type FinancialYear, type PayrollGroup } from '../data';
import { leaveDaysInRange } from '../leavePolicy';
import { comparePayrollDepartmentOrder, isOperationsReportingUnit } from '../payrollDepartmentOrder';
import { companyForDepartment, primaryCompanyId } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { currentMovementDate } from '../staffMovement';
import { useStore } from '../store';
import { staffDepartmentOn, staffTransferHistory } from './StaffStrength';
import '../monthlyReport.css';

export { EmployeeGeneralRuleReport as EmployeeReportsPage } from './EmployeeGeneralRuleReport';

const allDepartments = 'all-departments';
const reportDateFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
const reportMonthLabel = (date: string) => formatDate(date, { month: 'long', year: 'numeric' });
type ReportTable = OrganizationReportDocument['tables'][number];

function fiscalMonths(year: FinancialYear | null) {
  const demoYear = Number(DEMO_DATE.slice(0, 4)) - Number(DEMO_DATE.slice(5, 7) < '04');
  const start = year?.startDate ?? `${demoYear}-04-01`;
  const end = year?.endDate ?? `${demoYear + 1}-03-31`;
  const months: { period: string }[] = [];
  const cursor = new Date(`${start.slice(0, 7)}-01T00:00:00Z`);
  while (cursor.toISOString().slice(0, 7) <= end.slice(0, 7)) {
    months.push({ period: cursor.toISOString().slice(0, 7) });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

function monthlyPeriods(groups: readonly PayrollGroup[], financialYear: FinancialYear | null) {
  const periods = new Map<string, { value: string; label: string; period: string; from: string; to: string }>();
  for (const group of [...fiscalMonths(financialYear), ...groups]) {
    const { from, to } = payrollGroupDateRange(group);
    const value = `${group.period}:${from}:${to}`;
    const range = payrollGroupDateRange({ period: group.period });
    const monthLabel = reportMonthLabel(range.from);
    const label = from === range.from && to === range.to ? monthLabel
      : `${monthLabel} · ${formatDate(from)} to ${formatDate(to)}`;
    periods.set(value, { value, label, period: group.period, from, to });
  }
  return [...periods.values()].sort((left, right) => right.period.localeCompare(left.period) || left.from.localeCompare(right.from));
}

export function MonthlyManpowerPage() {
  const data = useStore();
  const { organization, organizationGroups, payrollGroups, financialYear } = data;
  const [routeFilters] = useState(() => new URLSearchParams(window.location.hash.split('?')[1]));
  const companies = organizationGroups.filter(group => group.kind === 'company');
  const requestedDepartment = organization.find(unit => unit.name === routeFilters.get('department'));
  const [companyId, setCompanyId] = useState(() => (requestedDepartment
    ? companyForDepartment(organizationGroups, requestedDepartment)?.id : undefined) ?? companies[0]?.id ?? '');
  const company = companies.find(item => item.id === companyId) ?? companies[0];
  const departments = organization.filter(unit => !company || companyForDepartment(organizationGroups, unit)?.id === company.id)
    .map(unit => unit.name);
  const periods = monthlyPeriods(payrollGroups, financialYear);
  const [department, setDepartment] = useState(() => requestedDepartment?.name ?? allDepartments);
  const [payrollPeriod, setPayrollPeriod] = useState(() => periods.find(item => item.value === routeFilters.get('period'))?.value
    ?? periods.find(item => item.period === routeFilters.get('period'))?.value ?? '');
  const [applied, setApplied] = useState<{ department: string; companyId?: string; period: ReturnType<typeof monthlyPeriods>[number] }>();
  const [error, setError] = useState('');
  const id = useId();
  const period = periods.find(item => item.value === payrollPeriod);
  const sampleCompany = companies.find(item => item.id === primaryCompanyId) ?? companies[0];
  const sampleMonth = DEMO_DATE.slice(0, 7);
  const sampleDates = payrollGroupDateRange({ period: sampleMonth });
  const samplePeriod = periods.find(item => item.period === sampleMonth && item.from === sampleDates.from && item.to === sampleDates.to);
  const samplePayrollGroup = payrollGroups.find(group => group.id === 'demo-payroll-2026-10' && group.status !== 'Draft');
  const samplePayrollPeriod = samplePayrollGroup && periods.find(item => {
    const range = payrollGroupDateRange(samplePayrollGroup);
    return item.period === samplePayrollGroup.period && item.from === range.from && item.to === range.to;
  });
  const reportVisible = applied && applied.period.value === period?.value && applied.department === department
    && applied.companyId === company?.id && (department === allDepartments || departments.includes(department));

  function invalidatePreview() {
    setApplied(undefined);
    setError('');
  }

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!departments.includes(department) && department !== allDepartments) return setError('Choose a department.');
    if (!period) return setError('Choose a payroll month.');
    setApplied({ department, companyId: company?.id, period });
    setError('');
  }

  function cancel() {
    setCompanyId(companies[0]?.id ?? '');
    setDepartment(allDepartments);
    setPayrollPeriod('');
    invalidatePreview();
  }

  function useSamplePeriod(value: string) {
    setCompanyId(sampleCompany?.id ?? '');
    setDepartment(allDepartments);
    setPayrollPeriod(value);
    invalidatePreview();
  }

  return <>
    <div className="page-heading"><h1 className="page-title">Monthly report</h1></div>
    <form className="panel toolbar mb-4 flex-wrap items-end" aria-label="Monthly report filters" onSubmit={preview}>
      {companies.length > 1 && <SearchableComboboxField id={`${id}-company`} label="Company" required className="w-full sm:max-w-xs"
        options={companies.map(item => ({ label: item.description, value: item.id }))} value={company?.id ?? ''}
        onValueChange={value => { setCompanyId(value); setDepartment(allDepartments); invalidatePreview(); }} />}
      <SearchableComboboxField id={`${id}-department`} label="Department" required className="w-full sm:max-w-xs"
        options={[{ label: 'All departments', value: allDepartments }, ...departments.map(name => ({ label: name, value: name }))]}
        value={department} onValueChange={value => { setDepartment(value); invalidatePreview(); }} />
      <SearchableComboboxField id={`${id}-month`} label="Payroll Month" required className="w-full sm:max-w-xs"
        options={periods} value={payrollPeriod} onValueChange={value => { setPayrollPeriod(value); invalidatePreview(); }} />
      <DatePicker label="From Date" value={period?.from ?? ''} disabled className="w-full sm:max-w-44" />
      <DatePicker label="To Date" value={period?.to ?? ''} disabled className="w-full sm:max-w-44" />
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Preview</Button>
        <Button type="button" variant="outline" onClick={cancel}>Cancel</Button>
      </div>
      {error && <p className="basis-full text-sm text-red-700" role="alert">{error}</p>}
    </form>
    {sampleCompany && (samplePeriod || samplePayrollPeriod) && <div className="mb-4 grid gap-2 sm:grid-cols-2">
      {samplePeriod && <DemoFilterHint actionLabel={`Select ${samplePeriod.label}`} onApply={() => useSamplePeriod(samplePeriod.value)}>
        {samplePeriod.label} · Recruitment and staff activity
      </DemoFilterHint>}
      {samplePayrollPeriod && <DemoFilterHint actionLabel={`Select ${samplePayrollPeriod.label}`} onApply={() => useSamplePeriod(samplePayrollPeriod.value)}>
        {samplePayrollPeriod.label} · Generated payroll
      </DemoFilterHint>}
    </div>}
    {reportVisible && <MonthlyReportPreview data={data} company={company} department={applied.department}
      departments={departments} period={applied.period} />}
  </>;
}

function MonthlyReportPreview({ data, company, departments, department, period: { period, from, to } }: {
  data: ReturnType<typeof useStore>;
  company: ReturnType<typeof companyForDepartment>;
  departments: readonly string[];
  department: string;
  period: ReturnType<typeof monthlyPeriods>[number];
}) {
  const { employees, staffMovements, overtime, leaves, payrollGroups, staffOperations, medicalCheckups, recruitment,
    settings, isWorkspaceAdmin, currentRole, canViewStaffSalary, attendanceShifts, attendanceRequests, attendanceDayEndRecords } = data;
  const inRange = (date: string) => date >= from && date <= to;
  const included = new Set(department === allDepartments ? departments : [department]);
  const orderedDepartments = [...included].sort(comparePayrollDepartmentOrder);
  const matchesDepartment = (name: string) => included.has(name);
  const history = staffTransferHistory(staffMovements);
  const directory = new Map(employees.map(employee => [employee.id, employee]));
  function includesEmployee(employeeId: string, date: string) {
    const employee = directory.get(employeeId);
    return employee && matchesDepartment(staffDepartmentOn(employee, history.get(employeeId) ?? [], date));
  }

  function activeOn(employee: Employee, date: string) {
    return (!isCalendarDate(employee.joined) || employee.joined <= date)
      && (!isCalendarDate(employee.employmentEndedOn) || employee.employmentEndedOn > date)
      && includesEmployee(employee.id, date);
  }
  const startingDate = new Date(`${from}T00:00:00Z`);
  startingDate.setUTCDate(startingDate.getUTCDate() - 1);
  const openingDate = startingDate.toISOString().slice(0, 10);
  const toStaff = employees.filter(employee => activeOn(employee, to));
  const endingDepartment = (employee: Employee) => staffDepartmentOn(employee, history.get(employee.id) ?? [], to);
  const operationsStaff = toStaff.filter(employee => isOperationsReportingUnit(endingDepartment(employee)));
  const hasOperations = orderedDepartments.some(isOperationsReportingUnit);
  const operationsManpower: ReportTable = {
    title: 'Operations manpower', columns: ['Department', 'Class A', 'Class B', 'Total'],
    rows: [['Operations Department', operationsStaff.filter(employee => employee.classType === 'Class A').length,
      operationsStaff.filter(employee => employee.classType === 'Class B').length, operationsStaff.length]],
  };
  const metrics: [string, string | number][] = [['Total staff', toStaff.length]];
  let salaryTable: ReportTable | undefined;
  if (canViewStaffSalary) {
    const payroll = payrollGroups.filter(group => group.status !== 'Draft').filter(group => {
      const range = payrollGroupDateRange(group);
      return group.period === period && range.from === from && range.to === to;
    })
      .sort((left, right) => right.generatedAt.localeCompare(left.generatedAt));
    const pay = new Map<string, Extract<PayrollGroup, { status: 'Generated' | 'Published' }>['rows'][number]>();
    for (const group of payroll) {
      for (const row of group.rows) {
        const key = `${row.employeeId}:${row.payType ?? group.payType ?? ''}`;
        if (directory.has(row.employeeId) && !pay.has(key)) pay.set(key, row);
      }
    }
    const payrollRows = [...pay.values()].filter(row => matchesDepartment(row.department));
    const kyatRows = payrollRows.filter(row => (row.currency || 'MMK').toUpperCase() === 'MMK');
    const totalSalary = kyatRows.reduce((sum, row) => sum + row.salary, 0);
    metrics.push(['Basic salary in generated payroll', kyatRows.length ? `${money(totalSalary)} MMK`
      : payrollRows.length ? 'No matching MMK payroll results' : 'No matching payroll results']);
    function salarySummary(staff: typeof payrollRows) {
      const total = (currency: string) => {
        const matching = staff.filter(row => (row.currency || 'MMK').toUpperCase() === currency);
        return matching.some(row => row.netPay === null) ? 'Review payroll' : matching.reduce((sum, row) => sum + (row.netPay ?? 0), 0);
      };
      const inKyats = staff.filter(row => (row.currency || 'MMK').toUpperCase() === 'MMK');
      return [new Set(staff.map(row => row.employeeId)).size, total('MMK'), total('USD'),
        inKyats.some(row => row.overtimePay === null) ? 'Review payroll' : inKyats.reduce((sum, row) => sum + (row.overtimePay ?? 0), 0),
        staff.reduce((sum, row) => sum + (row.overtimeHours ?? 0), 0)];
    }
    salaryTable = { title: 'Total Salary by department',
      columns: ['No.', 'Department', 'Staff Count', 'Total Salary (MMK)', 'Total Salary (USD)', 'Overtime pay (MMK)', 'Overtime hours'],
      rows: [...orderedDepartments.map((name, index) => [index + 1, name, ...salarySummary(payrollRows.filter(row => row.department === name))]),
        ['', 'Total', ...salarySummary(payrollRows)]] };
  }
  if (isWorkspaceAdmin || canViewModule(currentRole, 'overtime')) {
    metrics.push(['Approved overtime hours', overtime.filter(item => item.status === 'Approved' && inRange(item.date)
      && includesEmployee(item.employeeId, item.date)).reduce((sum, item) => sum + item.actual, 0)]);
  }
  if (isWorkspaceAdmin || canViewModule(currentRole, 'leave')) {
    metrics.push(['Approved leave days', leaves.filter(item => item.status === 'Approved'
      && includesEmployee(item.employeeId, item.from < from ? from : item.from))
      .reduce((sum, item) => sum + leaveDaysInRange(item, from, to), 0)]);
  }
  if (isWorkspaceAdmin || canViewModule(currentRole, 'attendance')) {
    const records = getAttendanceRecords(employees, attendanceShifts, attendanceRequests, attendanceDayEndRecords)
      .filter(item => inRange(item.date) && includesEmployee(item.employeeId, item.date));
    metrics.push(['Attendance days recorded', records.filter(item => item.status !== 'Off').length],
      ['Absent days recorded', records.filter(item => item.status === 'Absent').length]);
  }
  const departures = employees.filter(employee => isCalendarDate(employee.employmentEndedOn) && inRange(employee.employmentEndedOn)
    && includesEmployee(employee.id, employee.employmentEndedOn));
  const terminationByEmployee = new Map(staffMovements.filter(item => item.kind === 'termination' && inRange(item.date))
    .map(item => [item.employeeId, item]));
  const resignations = new Set(staffMovements.filter(item => item.kind === 'termination' && item.terminationType?.toLowerCase().includes('resign'))
    .map(item => item.employeeId));
  metrics.push(['Staff departures', departures.length],
    ['Recorded resignations', departures.filter(employee => resignations.has(employee.id)).length]);
  const medical = medicalCheckups.filter(item => inRange(item.appointment) && includesEmployee(item.employeeId, item.appointment));
  metrics.push(['Medical checkups', `${medical.filter(item => item.status === 'Completed').length} completed of ${medical.length}`]);
  if (department === allDepartments && data.organizationGroups.filter(item => item.kind === 'company').length <= 1) {
    const activities = staffOperations.filter(item => item.register === 'activities' && inRange(item.details.date));
    metrics.push(['Company activities', activities.length]);
  }
  const welfare = staffOperations.filter(item => item.register === 'staff-welfare' && item.details.from <= to && item.details.to >= from
    && item.employeeId && includesEmployee(item.employeeId, item.details.from < from ? from : item.details.from));
  metrics.push(['Staff welfare records', welfare.length]);
  if (canViewStaffSalary && welfare.length) metrics.push(['Recorded welfare allowance',
    `${money(welfare.reduce((sum, item) => sum + Number(item.details.allowanceAmount), 0))} MMK`]);
  const dismissed = departures.filter(employee => /dismiss/i.test(terminationByEmployee.get(employee.id)?.terminationType ?? '')).length;
  const recruitmentTable = isWorkspaceAdmin || canViewModule(currentRole, 'recruitment')
    ? monthlyRecruitmentTable(recruitment, directory, matchesDepartment, inRange, to) : undefined;
  const manpowerTable: ReportTable = {
    title: 'Manpower by department', columns: ['Department', 'Total staff'],
    rows: orderedDepartments.map(name => [name, toStaff.filter(employee => endingDepartment(employee) === name).length]),
  };
  const tables: ReportTable[] = [{ title: 'Summary of Manpower', columns: ['No.', 'Particular', 'Pax'], rows: [
    [1, 'Total manpower at the start of the period', employees.filter(employee => activeOn(employee, openingDate)).length],
    [2, 'Employees who left', departures.length - dismissed], [3, 'Dismissed employees', dismissed],
    [4, 'Newly appointed employees', employees.filter(employee => isCalendarDate(employee.joined)
      && inRange(employee.joined) && includesEmployee(employee.id, employee.joined)).length], ['', 'Total manpower', toStaff.length],
  ] }, ...(hasOperations ? [operationsManpower] : []), ...(recruitmentTable ? [recruitmentTable] : []), ...(salaryTable ? [salaryTable] : []), manpowerTable,
  { title: 'Payroll, attendance and staff activity', columns: ['Measure', 'Result'], rows: metrics }];

  const scope = department === allDepartments ? 'All departments' : department;
  const report: OrganizationReportDocument = {
    filename: `monthly-report-${period}`, ...organizationReportBrand(company, settings),
    title: `Monthly Report for ${reportMonthLabel(`${period}-01`)}`,
    details: [['Department', scope], ['From Date', formatDate(from, reportDateFormat)], ['To Date', formatDate(to, reportDateFormat)],
      ['Report date', formatDate(currentMovementDate(), reportDateFormat)]],
    tables,
  };
  return <section className="panel monthly-report-print mt-4" aria-label="Monthly report preview">
    <OrganizationReportHeader report={report}>
      <Button type="button" variant="outline" onClick={() => window.print()}><Printer size={16} aria-hidden="true" />Print report</Button>
    </OrganizationReportHeader>
    {tables.map(table => <OrganizationReportTable key={table.title} table={table} />)}
  </section>;
}

function monthlyRecruitmentTable(recruitment: ReturnType<typeof useStore>['recruitment'], directory: ReadonlyMap<string, Employee>,
  matchesDepartment: (name: string) => boolean, inRange: (date: string) => boolean, to: string): ReportTable {
  const rows = recruitment.requisitions.flatMap(request => {
    if (!matchesDepartment(request.department) || request.requestDate > to) return [];
    const candidates = recruitment.candidates.filter(candidate => candidate.requisitionId === request.id);
    const first = candidates.filter(candidate => inRange(candidate.assessments.first?.date || candidate.appointments.first?.date || '')).length;
    const second = candidates.filter(candidate => inRange(candidate.assessments.second?.date || candidate.appointments.second?.date || '')).length;
    const offered = candidates.filter(candidate => candidate.offeredOn && inRange(candidate.offeredOn)).length;
    const hired = candidates.filter(candidate => candidate.employeeId && inRange(directory.get(candidate.employeeId)?.joined ?? '')).length;
    const rejected = candidates.filter(candidate => Object.values(candidate.assessments).some(item => item.outcome === 'Fail' && inRange(item.date))).length;
    if (!inRange(request.requestDate) && first + second + offered + hired + rejected === 0) return [];
    return [[request.position, request.vacancies, first, second, offered, hired, rejected]];
  });
  return { title: 'Recruitment & Selection', columns: ['No.', 'Position', 'Vacancies requested', '1st interview', '2nd interview', 'Offers', 'Hires', 'Rejected'],
    rows: rows.map((row, index) => [index + 1, ...row]) };
}
