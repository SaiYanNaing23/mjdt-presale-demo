import { useEffect, useState, useSyncExternalStore } from 'react';
import { ArrowDownToLine, ArrowUpRight, Building2, CalendarDays, ClipboardList, FileBarChart2, FileText, Search, Users, Wallet } from 'lucide-react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { OrganizationReportExport } from '../components/OrganizationReportExport';
import { Avatar, Badge, Button, EmptyState, Modal } from '../components/ui';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { usePagination, Pagination } from '../components/pagination';
import { canAccessModule } from '../accessControl';
import { DEMO_DATE, employeeBankAccount, employeeOptionName, employeeOvertimeAmount, employeeOvertimeRate, employeeShiftForDate, formatDate, isCalendarDate, money, payrollGroupDateRange, type Employee, type PayrollGroup } from '../data';
import { attendanceSnapshotEmployees } from '../attendanceRecords';
import { useStore } from '../store';
import { getEmploymentStatus, getLeaveBalance } from '../leavePolicy';
import { canAccessWorkspacePath, organizationChartLink } from '../navigation';
import { companyForDepartment } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import { formatPayrollAmount } from '../payrollProcess';
import { payrollReportPath } from '../payrollReports';
import { PayrollGroupsPage } from './PayrollGroups';

const periodLabel = (period: string) => new Date(`${period}-01T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const payrollDateColumns = ['Payroll start date', 'Payroll end date'];
type CsvValue = string | number;
function downloadCsv(filename: string, rows: CsvValue[][]) {
  const escape = (value: CsvValue) => {
    const text = String(value);
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = '\ufeff' + rows.map(row => row.map(escape).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function generatedPayrollRows(groups: readonly PayrollGroup[], period: string) {
  return groups.flatMap(group => {
    if (group.status === 'Draft' || group.period !== period) return [];
    const { from, to } = payrollGroupDateRange(group);
    return group.rows.map(row => ({ ...row, groupId: group.id, groupName: group.name, from, to }));
  });
}

function suggestedPayrollGroup(groups: readonly PayrollGroup[]) {
  const generated = groups.filter(group => group.status !== 'Draft' && group.rows.length > 0);
  return generated.find(group => group.period === DEMO_DATE.slice(0, 7))
    ?? generated.find(group => group.id === 'demo-payroll-2026-10') ?? generated[0];
}

function payrollRows(groups: readonly PayrollGroup[], period: string, department: string): CsvValue[][] {
  const rows = generatedPayrollRows(groups, period).filter(row => !department || row.department === department);
  const includesSsb = rows.some(row => row.ssbEmployee !== undefined || row.ssbEmployer !== undefined);
  return [
    ['Report', 'Generated payroll estimates'],
    ['Period', periodLabel(period)],
    ['Group', 'Staff No', 'Employee', 'Department', 'Basic Pay (MMK)', 'Actual Pay (MMK)', 'Allowance (MMK)', 'Deduction (MMK)', 'Insurance (MMK)', 'Gross Pay (MMK)',
      'Estimated Income Tax (MMK)', 'Estimated Net Pay (MMK)', 'Late arrivals', 'Approved leave (days)', 'Unpaid leave (days)',
      'Approved overtime (hours)', 'Overtime pay (MMK)', 'Allowance detail', 'Deduction detail',
      'Late minutes', 'Unpaid leave workdays', 'Late deduction (MMK)', 'Unpaid leave deduction (MMK)', ...payrollDateColumns,
      ...(includesSsb ? ['SSB (MMK)', 'Employer SSB (MMK)'] : [])],
    ...rows.map(row => [row.groupName, row.employeeId, row.name, row.department, row.salary, row.actualPay ?? row.salary, row.allowance, row.deduction, row.insurance ?? 0,
      row.grossPay ?? 'Needs review', row.incomeTax ?? 'Needs review', row.netPay ?? 'Needs review', row.lateArrivals ?? '',
      row.approvedLeaveDays ?? '', row.unpaidLeaveDays ?? '', row.overtimeHours ?? '',
      row.overtimePay === null ? 'Needs review' : row.overtimePay ?? '',
      row.allowanceItems?.map(item => `${item.name}: ${item.amount}`).join(', ') ?? '',
      row.deductionItems?.map(item => `${item.name}: ${item.amount}`).join(', ') ?? '',
      row.lateMinutes ?? '', row.unpaidLeaveWorkDays ?? '',
      row.lateDeduction === null ? 'Rate not set' : row.lateDeduction ?? '',
      row.unpaidLeaveDeduction === null ? 'Rate not set' : row.unpaidLeaveDeduction ?? '', row.from, row.to,
      ...(includesSsb ? [row.ssbEmployee ?? '', row.ssbEmployer ?? ''] : [])]),
  ];
}

export function PayrollPage({ view, initialGroupId }: { view?: string; initialGroupId?: string | null } = {}) {
  const { canViewStaffSalary } = useStore();
  if (view === 'tax') return canViewStaffSalary ? <PayrollTaxReportsPage /> : <>
    <div className="page-heading"><h1 className="page-title">Tax Reports</h1></div>
    <section className="panel"><EmptyState title="Salary information is hidden" description="Salary visibility is set in Manage Data Access Level." /></section>
  </>;
  if (view === 'bank') return <PayrollBankPage />;
  return <PayrollGroupsPage initialGroupId={initialGroupId} />;
}

function PayrollBankPage() {
  const {
    employees, departments, organization, organizationGroups, employeeCodeRecords, settings, readPayrollReportGroups,
    canViewStaffSalary, isPayrollEmployeeRestricted,
  } = useStore();
  const payrollGroups = readPayrollReportGroups('payroll/bank');
  const sample = suggestedPayrollGroup(payrollGroups);
  const sampleDate = sample && `${sample.period}-01`;
  const [search, setSearch] = useState('');
  const [periodDate, setPeriodDate] = useState(sampleDate ?? DEMO_DATE);
  const [department, setDepartment] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const period = periodDate.slice(0, 7);
  const payments = new Map(generatedPayrollRows([...payrollGroups].reverse(), period).map(row => [row.employeeId, row.netPay]));
  const columns = ['Staff No', 'Staff Name', 'Department', 'Bank Name', 'Branch', 'Bank Account Number',
    ...(canViewStaffSalary ? ['Bank Transfer Amount'] : [])];
  const rows = employees.filter(employee => !employee.excludeFromPayroll && !isPayrollEmployeeRestricted(employee)
    && (!department || employee.department === department)).map(employee => {
    const account = employeeBankAccount(employee);
    const bank = employeeCodeRecords.bank.find(item => item.id === account?.bankId)?.name ?? account?.bankName;
    const branch = employeeCodeRecords['bank-branches'].find(item => item.id === account?.branchId)?.name;
    const payment = payments.get(employee.id);
    return { id: employee.id, name: employee.name, cells: [
      employee.staffNo || employee.id, employee.name, employee.department, bank || 'Not recorded', branch || 'Not recorded',
      account?.accountReference || 'Not recorded',
      ...(canViewStaffSalary ? [!account ? 'No bank transfer' : payment === null ? 'Needs review' : payment ?? 'No payroll'] : []),
    ] };
  }).filter(row => [row.id, ...row.cells].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const selected = rows.find(row => row.id === selectedId);
  const paging = usePagination(rows, `${search}|${department}|${period}`, 5);
  const company = department ? companyForDepartment(organizationGroups, organization.find(unit => unit.name === department)) : undefined;
  const report = {
    ...organizationReportBrand(company, settings), title: 'Bank Information', filename: `bank-information-${period}`,
    details: [['Payroll Month', periodLabel(period)], ['Department', department || 'All departments']] as const,
    tables: [{ columns, rows: rows.map(row => row.cells) }],
  };

  return <>
    <div className="page-heading"><h1 className="page-title">Bank Information</h1>
      {rows.length > 0 && <OrganizationReportExport report={report} />}
    </div>
    <section className="panel" aria-label="Bank Information Listing">
      <div className="grid items-end gap-4 border-b border-line p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
        {sample && sampleDate && <div className="sm:col-span-2 lg:col-span-3"><DemoFilterHint actionLabel="Use sample date" onApply={() => {
          setPeriodDate(sampleDate);
          setDepartment('');
          setSearch('');
        }}>{periodLabel(sample.period)} · Bank transfer amounts</DemoFilterHint></div>}
        <DatePicker label="Payroll period" value={periodDate} onValueChange={date => { if (isCalendarDate(date)) setPeriodDate(date); }} />
        <SearchableComboboxField id="payroll-bank-department" label="Department" value={department}
          options={[{ value: '', label: 'All departments' }, ...departments.map(value => ({ value, label: value }))]}
          onValueChange={setDepartment} />
        <label className="field">Search employees
          <input className="input" aria-label="Search Bank Information" placeholder="Search staff or bank account"
            value={search} onChange={event => setSearch(event.target.value)} />
        </label>
      </div>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Bank information results">
        <table className="data-table">
          <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}
            <th scope="col"><span className="sr-only">Details</span></th>
          </tr></thead>
          <tbody>{paging.items.map(row => <tr key={row.id}>
            {row.cells.map((cell, index) => <td key={columns[index]}>{typeof cell === 'number' ? formatPayrollAmount(cell) : cell}</td>)}
            <td><Button size="icon" variant="ghost" aria-label={`View Bank Information for ${row.name}`} onClick={() => setSelectedId(row.id)}>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Button></td>
          </tr>)}</tbody>
        </table>
      </div>
      {!rows.length && <EmptyState title="No employees found" description="Try another search or department." />}
      <Pagination {...paging} />
    </section>
    <Modal open={!!selected} onOpenChange={open => { if (!open) setSelectedId(undefined); }}
      title="Bank Information details" description={selected?.name ?? ''}>
      {selected && <dl className="space-y-3">
        {selected.cells.map((cell, index) => <div key={columns[index]} className="flex justify-between gap-4 border-b border-line pb-2 text-sm">
          <dt className="text-muted">{columns[index]}</dt><dd className="break-words text-right font-semibold">{typeof cell === 'number' ? formatPayrollAmount(cell) : cell}</dd>
        </div>)}
      </dl>}
    </Modal>
  </>;
}

function PayrollTaxReportsPage() {
  const { readPayrollReportGroups } = useStore();
  const groupsForReport = readPayrollReportGroups('payroll/tax');
  const sample = suggestedPayrollGroup(groupsForReport);
  const sampleDate = sample && `${sample.period}-01`;
  const [periodDate, setPeriodDate] = useState(sampleDate ?? DEMO_DATE);
  const period = periodDate.slice(0, 7);
  const rows = generatedPayrollRows(groupsForReport, period);
  const paging = usePagination(rows, period);

  function exportTaxes() {
    downloadCsv(`payroll-tax-${period}.csv`, [
      ['Period', period],
      ['Payroll group', 'Staff No', 'Employee', 'Gross Pay (MMK)', 'Estimated Income Tax (MMK)', ...payrollDateColumns],
      ...rows.map(row => [row.groupName, row.staffNo || row.employeeId, row.name, row.grossPay ?? 'Needs review', row.incomeTax ?? 'Needs review', row.from, row.to]),
    ]);
  }

  return <>
    <div className="page-heading"><h1 className="page-title">Tax Reports</h1>
      <Button onClick={exportTaxes} disabled={!rows.length}><ArrowDownToLine size={16} />Export CSV</Button>
    </div>
    <section className="panel">
      {sample && sampleDate && <div className="px-4 pt-4 sm:px-5"><DemoFilterHint actionLabel="Use sample date"
        onApply={() => setPeriodDate(sampleDate)}>{periodLabel(sample.period)} · Generated payroll tax</DemoFilterHint></div>}
      <div className="toolbar">
        <DatePicker label="Payroll period" value={periodDate} className="w-full sm:w-48"
          onValueChange={date => { if (isCalendarDate(date)) setPeriodDate(date); }} />
      </div>
      {rows.length ? <div className="table-wrap"><table className="data-table">
        <thead><tr><th>Payroll group</th><th>Employee</th><th>Payroll date range</th><th>Gross pay (MMK)</th><th>Estimated income tax (MMK)</th></tr></thead>
        <tbody>{paging.items.map(row => <tr key={`${row.groupId}:${row.employeeId}`}>
          <td>{row.groupName}</td><td><span className="person-name">{row.name}</span><span className="person-meta">{row.staffNo || row.employeeId}</span></td>
          <td>{formatDate(row.from, { day: 'numeric', month: 'short', year: 'numeric' })} – {formatDate(row.to, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
          <td>{row.grossPay === null ? 'Needs review' : money(row.grossPay)}</td><td>{row.incomeTax === null ? 'Needs review' : money(row.incomeTax)}</td>
        </tr>)}</tbody>
      </table></div> : <EmptyState title="No generated payroll for this period" description="Choose another month or generate a payroll group." />}
      <Pagination {...paging} />
    </section>
  </>;
}

const reports = [
  { id: 'organization', name: 'Organization Chart Report', category: 'Organization', description: 'Teams, sections, positions and employees by department', icon: Building2 },
  { id: 'manpower', name: 'Monthly Report', category: 'Organization', description: 'Manpower and monthly workforce activity', icon: Users },
  { id: 'attendance', name: 'Daily In Out Listing', category: 'Attendance', description: 'Check-in and check-out times', icon: CalendarDays },
  { id: 'daily-leave', name: 'Daily Leave Report', category: 'Leave', description: 'Leave dates and handovers', icon: ClipboardList },
  { id: 'leave-summary', name: 'Leave Summary List', category: 'Leave', description: 'Leave days and decisions', icon: FileText },
  { id: 'overtime-detail', name: 'Overtime Detail Report', category: 'Overtime', description: 'Planned and actual hours with class-based overtime estimates', icon: FileBarChart2 },
  { id: 'overtime-plan', name: 'Overtime Plan Report', category: 'Overtime', description: 'Plans and approval status', icon: CalendarDays },
  { id: 'payroll', name: 'Payroll Summary Report', category: 'Payroll', description: 'Estimated pay and income tax from generated groups', icon: Wallet },
  { id: 'attendance-board', name: 'Attendance Board', category: 'Attendance', description: 'Headcount by attendance status', icon: Users },
  { id: 'staff-attendance', name: 'Staff Attendance Sheet', category: 'Attendance', description: 'Daily shift register', icon: ClipboardList },
  { id: 'finger-in-out', name: 'Fingerprint In Out Report', category: 'Attendance', description: 'Recorded check-in and check-out events', icon: CalendarDays },
  { id: 'late-staff', name: 'Monthly Late Staff Listing', category: 'Attendance', description: 'Late check-ins in the available attendance records', icon: CalendarDays },
  { id: 'leave-by-staff', name: 'Leave by Staff No.', category: 'Leave', description: 'Requests sorted by staff number', icon: Users },
  { id: 'leave-by-department', name: 'Leave by Department', category: 'Leave', description: 'Leave requests by department, date range, and leave type', icon: Building2 },
  { id: 'leave-balance', name: 'Leave Balance Listing', category: 'Leave', description: 'Entitlements, carryover, and available days by employee and leave type', icon: ClipboardList },
  { id: 'monthly-leave', name: 'Monthly Leave Report', category: 'Leave', description: 'Approved leave days by type', icon: CalendarDays },
] as const;
type ReportId = typeof reports[number]['id'];
const reportModules = { Organization: 'organization', Attendance: 'attendance', Leave: 'leave', Overtime: 'overtime', Payroll: 'payroll' } as const;

function subscribeToReportLocation(listener: () => void) {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

export function ReportsPage({ initialCategory = 'All reports' }: { initialCategory?: string } = {}) {
  const {
    employees: allEmployees, departments, employeeClassTypes, attendanceShifts, attendanceDayEndRecords, leaves, leaveTypes,
    overtime, overtimePlans, readPayrollReportGroups, currentRole, currentUser, isWorkspaceAdmin, canViewStaffSalary, toast,
  } = useStore();
  const hash = useSyncExternalStore(subscribeToReportLocation, () => window.location.hash);
  const requestedReport = new URLSearchParams(hash.split('?')[1]).get('report');
  const [category, setCategory] = useState(initialCategory);
  const [selectedReport, setSelectedReport] = useState(requestedReport);
  const [department, setDepartment] = useState('');
  const [period, setPeriod] = useState('2026-11');
  const payrollSummaryPath = payrollReportPath('summary');
  const canOpenPayrollSummary = canViewStaffSalary
    && canAccessWorkspacePath(payrollSummaryPath, currentRole, isWorkspaceAdmin, currentUser?.employeeId);
  const reportPayrollGroups = readPayrollReportGroups(payrollSummaryPath);
  const generatedPeriods = reportPayrollGroups.filter(group => group.status !== 'Draft' && group.rows.length > 0).map(group => group.period);
  const reportPeriods = [...new Set(['2026-10', '2026-11', '2026-12', ...generatedPeriods])].sort();
  useEffect(() => {
    setCategory(initialCategory);
    setSelectedReport(requestedReport);
  }, [initialCategory, requestedReport]);
  const employees = allEmployees.filter(employee => !department || employee.department === department);
  const employeeIds = new Set(employees.map(employee => employee.id));
  const availableCategories = Object.entries(reportModules)
    .filter(([label, module]) => label === 'Payroll' ? canOpenPayrollSummary : isWorkspaceAdmin || canAccessModule(currentRole, module))
    .map(([label]) => label);
  const activeCategory = availableCategories.includes(category) ? category : 'All reports';
  const categoryReports = reports.filter(report => availableCategories.includes(report.category)
    && (activeCategory === 'All reports' || report.category === activeCategory)
    && (report.category !== 'Organization' || canAccessWorkspacePath(report.id === 'organization' ? 'organization/hierarchy' : 'organization/monthly', currentRole, isWorkspaceAdmin)));
  const selectedCard = categoryReports.find(report => report.id === selectedReport);
  const shown = selectedCard ? [selectedCard] : categoryReports;
  const csvReports = shown.filter(report => report.category !== 'Organization');
  const sampleOvertimeMonth = DEMO_DATE.slice(0, 7);
  const showOvertimeSample = activeCategory === 'Overtime'
    && [...overtime, ...overtimePlans].some(record => record.date.startsWith(sampleOvertimeMonth));
  const payrollSample = activeCategory === 'Payroll' ? suggestedPayrollGroup(reportPayrollGroups) : undefined;
  const monthlyReportQuery = new URLSearchParams({ period });
  if (department) monthlyReportQuery.set('department', department);
  const paging = usePagination(shown, `${activeCategory}|${selectedCard?.id}|${period}|${department}`, 6);
  const monthEnd = new Date(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0).getDate();
  const periodStart = `${period}-01`;
  const periodEnd = `${period}-${String(monthEnd).padStart(2, '0')}`;
  const monthLeaves = leaves.filter(leave => employeeIds.has(leave.employeeId) && leave.from <= periodEnd && leave.to >= periodStart);
  const monthOvertime = overtime.filter(request => employeeIds.has(request.employeeId) && request.date.startsWith(period));
  function getReportRows(id: ReportId) {
    let rows: CsvValue[][] = [];
    const employeeName = (employeeId: string) => employees.find(employee => employee.id === employeeId)?.name ?? employeeId;
    const snapshotShiftName = (employee: Employee) => {
      const shiftId = employeeShiftForDate(employee, DEMO_DATE, attendanceShifts);
      const off = !shiftId && Boolean(employee.shift || employee.shiftSchedule);
      return off ? 'Off' : employeeOptionName(shiftId, attendanceShifts);
    };
    const metadata: CsvValue[][] = [['Report', reports.find(report => report.id === id)?.name ?? id], ['Selected period', periodLabel(period)], ['Department', department || 'All departments'], ['Data source', 'Local demonstration data']];
    const selectedDepartments = departments.filter(item => !department || item === department);
    const matchesSnapshot = DEMO_DATE.startsWith(period);
    const snapshot = matchesSnapshot ? attendanceSnapshotEmployees(employees, attendanceDayEndRecords) : [];
    if (id === 'attendance') rows = [...metadata, ['Available attendance date', DEMO_DATE], ['Date', 'Staff No', 'Employee', 'Department', 'Shift', 'Check In', 'Check Out', 'Status'], ...(matchesSnapshot ? snapshot.map(employee => [DEMO_DATE, employee.id, employee.name, employee.department, snapshotShiftName(employee), employee.checkIn, employee.checkOut, employee.status]) : [['No attendance records for the selected period']])];
    if (id === 'daily-leave') rows = [...metadata, ['Request', 'Staff No', 'Employee', 'Type', 'From', 'To', 'Requested Calendar Days', 'Period', 'Handover', 'Status'], ...monthLeaves.map(leave => [leave.id, leave.employeeId, employeeName(leave.employeeId), leave.type, leave.from, leave.to, leave.days, leave.period, leave.handover, leave.status])];
    if (id === 'leave-summary') rows = [...metadata, ['Scope', 'Requests overlapping selected month; days reflect full request duration'], ['Staff No', 'Employee', 'Pending Requests', 'Approved Requests', 'Rejected Requests', 'Approved Calendar Days'], ...employees.map(employee => { const requests = monthLeaves.filter(leave => leave.employeeId === employee.id); return [employee.id, employee.name, requests.filter(leave => leave.status === 'Pending').length, requests.filter(leave => leave.status === 'Approved').length, requests.filter(leave => leave.status === 'Rejected').length, requests.filter(leave => leave.status === 'Approved').reduce((sum, leave) => sum + leave.days, 0)]; })];
    if (id === 'overtime-detail') rows = [
      ...metadata,
      ...(canViewStaffSalary ? [['Amount basis', 'Demo estimate using actual hours and the current hourly rate for the employee’s class']] : []),
      ['Request', 'Staff No', 'Employee', 'Date', 'Planned Hours', 'Actual Hours', 'Reason', 'Status', 'Review Note', 'Employee class',
        ...(canViewStaffSalary ? ['Overtime rate (MMK/hour)', 'Overtime amount (MMK)'] : []), 'Overtime type', 'Plan ID'],
      ...monthOvertime.map(request => {
        const employee = employees.find(person => person.id === request.employeeId);
        const rate = canViewStaffSalary ? employeeOvertimeRate(employee, employeeClassTypes) : null;
        return [request.id, request.employeeId, employee?.name ?? request.employeeId, request.date, request.planned, request.actual, request.reason,
          request.status, request.note ?? '', employeeOptionName(employee?.classType ?? '', employeeClassTypes),
          ...(canViewStaffSalary ? [rate ?? '', employeeOvertimeAmount(request.actual, rate) ?? ''] : []),
          request.overtimeTypeName ?? '', request.planId ?? ''];
      }),
    ];
    if (id === 'overtime-plan') {
      const selectedPlans = overtimePlans.filter(plan => employeeIds.has(plan.employeeId) && plan.date.startsWith(period));
      rows = [...metadata, ['Plan', 'Staff No', 'Employee', 'Date', 'Planned hours', 'Reason', 'Status', 'Overtime type'],
        ...selectedPlans.map(plan => [plan.id, plan.employeeId, employeeName(plan.employeeId), plan.date, plan.hours, plan.reason, plan.status, plan.overtimeTypeName ?? ''])];
    }
    if (id === 'attendance-board') rows = [...metadata, ['Snapshot date', DEMO_DATE], ['Status', 'Staff count'],
      ...['Present', 'Late', 'On leave', 'Absent'].map(status => [status, snapshot.filter(e => e.status === status).length])];
    if (id === 'staff-attendance' || id === 'late-staff') {
      const staff = id === 'late-staff' ? snapshot.filter(e => e.status === 'Late') : snapshot;
      rows = [...metadata, ['Staff No', 'Name', 'Date', 'Shift', 'Check-in', 'Check-out', 'Status'],
        ...staff.map(e => [e.id, e.name, DEMO_DATE, snapshotShiftName(e), e.checkIn, e.checkOut, e.status])];
    }
    if (id === 'finger-in-out') {
      const events = snapshot.flatMap(e => [['In', e.checkIn], ['Out', e.checkOut]]
        .filter(([, time]) => time.includes(':')).map(([action, time]) => [e.id, e.name, DEMO_DATE, action, time]));
      rows = [...metadata, ['Staff No', 'Name', 'Date', 'Direction', 'Time'], ...events];
    }
    const withinMonth = (from: string, to: string, days: number) => {
      if (days === 0.5) return 0.5;
      const start = from > periodStart ? from : periodStart;
      const end = to < periodEnd ? to : periodEnd;
      return (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
    };
    const approved = monthLeaves.filter(l => l.status === 'Approved');
    if (id === 'leave-by-staff') {
      const sorted = [...monthLeaves].sort((a, b) => a.employeeId.localeCompare(b.employeeId, 'en', { numeric: true }));
      rows = [...metadata, ['Staff No', 'Name', 'Type', 'From', 'To', 'Status'],
        ...sorted.map(l => [l.employeeId, employeeName(l.employeeId), l.type, l.from, l.to, l.status])];
    }
    if (id === 'leave-by-department' || id === 'monthly-leave') {
      const groups = id === 'monthly-leave' ? ['Annual leave', 'Personal leave', 'Sick leave', 'Unpaid leave']
        : selectedDepartments;
      rows = [...metadata, [id === 'monthly-leave' ? 'Leave type' : 'Department', 'Approved requests', 'Approved days in month'],
        ...groups.map(group => {
          const records = approved.filter(l => id === 'monthly-leave' ? l.type === group : employees.find(e => e.id === l.employeeId)?.department === group);
          return [group, records.length, records.reduce((sum, l) => sum + withinMonth(l.from, l.to, l.days), 0)];
        })];
    }
    if (id === 'leave-balance') {
      const year = Number(period.slice(0, 4));
      rows = [
        ...metadata,
        ['Leave year', year],
        ['Staff No', 'Employee', 'Employment status', 'Leave type', 'Annual days', 'Carried over days', 'Approved days', 'Pending days', 'Available days',
          'Carryover valid through', 'Carryover remaining', 'Carryover expired'],
        ...employees.flatMap(employee => leaveTypes.map(type => {
          const balance = getLeaveBalance(employee, type, year, leaves, periodEnd);
          return [
            employee.id, employee.name, getEmploymentStatus(employee), type.name,
            balance.allowance ?? 'Unlimited', balance.carryover, balance.approved, balance.pending, balance.available ?? 'Unlimited',
            type.carryoverDays > 0 && balance.allowance !== null ? balance.carryoverExpiresOn : '',
            balance.carryoverRemaining, balance.expiredCarryover,
          ];
        })),
      ];
    }
    if (id === 'payroll') rows = payrollRows(reportPayrollGroups, period, department);
    return rows;
  }
  function exportReport(id: ReportId) {
    if (!csvReports.some(report => report.id === id)) return;
    downloadCsv(`${id}-${period}.csv`, getReportRows(id));
    toast(`${reports.find(report => report.id === id)?.name} exported as CSV.`);
  }
  function exportCategory() {
    if (!csvReports.length) return;
    downloadCsv(`reports-${activeCategory.toLowerCase().replaceAll(' ', '-')}-${period}.csv`, csvReports.flatMap(report => [...getReportRows(report.id), []]));
    toast(`${activeCategory} exported.`);
  }
  return <>
    <div className="page-heading"><h1 className="page-title">Reports</h1><div className="flex flex-wrap items-center gap-3"><label className="sr-only" htmlFor="report-department">Report department</label><select id="report-department" className="select w-auto max-w-60" value={department} onChange={event => setDepartment(event.target.value)}><option value="">All departments</option>{departments.map(item => <option key={item} value={item}>{item}</option>)}</select><label className="sr-only" htmlFor="report-period">Report period</label><select id="report-period" className="select w-auto" value={period} onChange={event => setPeriod(event.target.value)}>{reportPeriods.map(month => <option key={month} value={month}>{periodLabel(month)}</option>)}</select>{csvReports.length > 0 && <Button onClick={exportCategory}><ArrowDownToLine size={16} /> Export category</Button>}</div></div>
    {showOvertimeSample && <div className="mb-4"><DemoFilterHint onApply={() => {
      setPeriod(sampleOvertimeMonth);
      setDepartment('');
    }}>{periodLabel(sampleOvertimeMonth)} · Overtime requests and plans</DemoFilterHint></div>}
    {payrollSample && <div className="mb-4"><DemoFilterHint onApply={() => {
      setPeriod(payrollSample.period);
      setDepartment('');
    }}>{periodLabel(payrollSample.period)} · Generated payroll estimates</DemoFilterHint></div>}
    <div className="panel mb-6"><div className="toolbar flex-wrap">
      <div className="tabs" aria-label="Report categories">
        {['All reports', ...availableCategories].map(item => <button className={`tab ${activeCategory === item ? 'tab-active' : ''}`} key={item}
          aria-pressed={item === activeCategory} onClick={() => { setCategory(item); setSelectedReport(null); }}>{item}</button>)}
      </div>
      {selectedCard ? <Button type="button" size="sm" variant="outline" onClick={() => setSelectedReport(null)}>Show category reports</Button>
        : <span className="text-xs text-slate-500">{shown.length} reports available</span>}
    </div></div>
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">{paging.items.map(report => {
      const Icon = report.icon;
      const leavePreview = report.category === 'Leave'
        && canAccessWorkspacePath('leave/reports', currentRole, isWorkspaceAdmin);
      const leaveQuery = new URLSearchParams({ report: report.id, ...(department ? { department } : {}) });
      return <section key={report.id} className="panel p-6 flex flex-col items-start">
        <div className="flex items-center justify-between w-full mb-5"><span className="stat-icon bg-green-50 text-green-700"><Icon size={23} /></span><span className="text-xs text-slate-400">{report.category}</span></div>
        <h2 className="font-semibold text-base text-slate-800">{report.name}</h2>
        <p className="text-sm text-slate-500 mt-2 mb-5 flex-1">{report.id === 'overtime-detail' && !canViewStaffSalary
          ? 'Planned and actual overtime hours' : report.description}</p>
        <div className="flex justify-between items-center w-full pt-4 border-t border-slate-100">
          {report.category === 'Organization'
            ? <a className="text-button" href={report.id === 'organization' ? organizationChartLink(department) : `#/organization/monthly?${monthlyReportQuery}`}>View report <ArrowUpRight size={15} /></a>
            : <>{report.category === 'Attendance'
                ? <a className="text-button" href={`#/attendance/reports?report=${report.id}`}>View report <ArrowUpRight size={15} /></a>
                : leavePreview ? <a className="text-button" href={`#/leave/reports?${leaveQuery}`}>View report <ArrowUpRight size={15} /></a>
                : report.category === 'Overtime' && ['overtime-detail', 'overtime-plan'].includes(report.id)
                  ? <a className="text-button" href={`#/overtime/reports?${leaveQuery}`}>View report <ArrowUpRight size={15} /></a>
                : <span className="text-xs text-slate-400">CSV</span>}
              <Button variant="ghost" size="sm" onClick={() => exportReport(report.id)} aria-label={`Export ${report.name}`}><ArrowDownToLine size={15} /> Export</Button></>}
        </div>
      </section>;
    })}</div>
    {shown.length ? <div className="panel mt-5"><Pagination {...paging} /></div>
      : <EmptyState title="No reports available" description="Report categories follow your role permissions." />}
    <p className="text-xs text-slate-500 mt-5">
      Demo records.
      {availableCategories.includes('Attendance') && <> Attendance snapshot is {formatDate(DEMO_DATE, { day: 'numeric', month: 'short', year: 'numeric' })}.</>}
      {availableCategories.includes('Payroll') && <> Payroll reports use generated payroll estimates.</>}
    </p>
  </>;
}
