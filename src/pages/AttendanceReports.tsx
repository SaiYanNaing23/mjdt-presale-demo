import { useMemo, useState, type FormEvent } from 'react';
import { demoAttendancePunchDate } from '../attendanceDemoSamples';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { allAttendanceDepartments } from '../attendanceDayEnd';
import { attendanceReportException } from '../attendanceReportExceptions';
import { attendanceStatusForDay, displayAttendancePunch, getAttendanceRecords, type AttendanceRecord } from '../attendanceRecords';
import { OrganizationReportHeader, OrganizationReportTable } from '../components/OrganizationReport';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { DEMO_DATE, formatDate, isCalendarDate, type Employee, type LeaveRequest, type LeaveTypePolicy } from '../data';
import { leaveDaysInRange } from '../leavePolicy';
import { companyForDepartment } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { useStore } from '../store';
import { sortByStaffNumber } from '../lib/staff-order';

const reportChoices = [
  { value: 'attendance', label: 'Daily In/Out Listing' },
  { value: 'attendance-board', label: 'Attendance Board' },
  { value: 'staff-attendance', label: 'Staff Attendance Sheet' },
  { value: 'finger-in-out', label: 'Fingerprint In Out Report' },
  { value: 'late-staff', label: 'Late Staff Listing By Month' },
  { value: 'missing-punch', label: 'Missing Punch Report' },
  { value: 'early-out', label: 'Early Out Report' },
] as const;

type ReportChoice = typeof reportChoices[number];
type ReportFilters = { companyId: string; department: string; start: string; end: string; period: string; fromStaff: string; toStaff: string };

const initialFilters: ReportFilters = { companyId: '', department: '', start: DEMO_DATE, end: DEMO_DATE, period: '', fromStaff: '', toStaff: '' };
const staffOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const reportDateOptions = { day: '2-digit', month: 'short', year: 'numeric' } as const;

function staffAttendanceTable(records: AttendanceRecord[], staff: Map<string, Employee>, leaveTypes: LeaveTypePolicy[],
  leaves: LeaveRequest[], from: string, to: string) {
  const dates = [...new Set(records.map(record => record.date))];
  const byStaff = new Map<string, Map<string, AttendanceRecord['status']>>();
  for (const record of records) {
    const byDate = byStaff.get(record.employeeId) ?? new Map();
    byDate.set(record.date, attendanceStatusForDay(byDate.get(record.date), record.status));
    byStaff.set(record.employeeId, byDate);
  }
  const approved = leaves.filter(leave => leave.status === 'Approved' && leave.from <= to && leave.to >= from);
  const rows = Array.from(byStaff, ([id, punches], index) => {
    const person = staff.get(id);
    const requests = approved.filter(leave => leave.employeeId === id);
    const dateCells = dates.map(date => {
      if (person?.employmentEndedOn && date > person.employmentEndedOn) return 'TER';
      if (person?.joined && date < person.joined) return 'NEW';
      const status = punches.get(date);
      if (status === 'On leave') return requests.find(leave => leave.from <= date && leave.to >= date)?.type ?? 'Leave';
      return status === 'Absent' ? 'ABS' : status === 'Off' ? 'OFF' : status ? '✓' : '';
    });
    const leaveTotals = leaveTypes.map(type => requests.filter(leave => leave.leaveTypeId === type.id || (!leave.leaveTypeId && leave.type === type.name))
      .reduce((sum, leave) => sum + leaveDaysInRange(leave, from, to), 0));
    return [index + 1, person?.staffNo || id, person?.name ?? '', person?.joined ? formatDate(person.joined, reportDateOptions) : '', ...dateCells, ...leaveTotals];
  });
  return { columns: ['NO.', 'EMP NO', 'EMPLOYEE NAME', 'JOINED Date', ...dates.map(date => date.slice(-2)), ...leaveTypes.map(type => type.name)], rows };
}

export function AttendanceReportsPage({ query }: { query: URLSearchParams }) {
  const report = reportChoices.find(item => item.value === query.get('report')) ?? reportChoices[0];
  const companyId = query.get('company') ?? '';
  const department = query.get('department') ?? '';
  const start = query.get('from') ?? '';
  const end = query.get('to') ?? '';
  return <AttendanceReport key={JSON.stringify([report.value, companyId, department, start, end])} report={report}
    options={{ ...initialFilters, companyId, department, start: isCalendarDate(start) ? start : initialFilters.start,
      end: isCalendarDate(end) ? end : isCalendarDate(start) ? start : initialFilters.end }} />;
}

function AttendanceReport({ report, options }: { report: ReportChoice; options: ReportFilters }) {
  const { employees, leaves, leaveTypes, organization, organizationGroups, settings, attendanceShifts, attendanceRequests,
    attendanceDayEndRecords, attendanceSetup } = useStore();
  const attendance = useMemo(() => getAttendanceRecords(employees, attendanceShifts, attendanceRequests, attendanceDayEndRecords),
    [employees, attendanceShifts, attendanceRequests, attendanceDayEndRecords]);
  const companies = organizationGroups.filter(group => group.kind === 'company');
  const [filters, setFilters] = useState(() => {
    const unit = organization.find(item => item.name === options.department);
    const departmentCompany = unit && companyForDepartment(organizationGroups, unit);
    const company = companies.find(item => item.id === options.companyId) ?? departmentCompany ?? companies[0];
    return { ...options, companyId: company?.id ?? '',
      department: options.department === allAttendanceDepartments || (unit && departmentCompany?.id === company?.id) ? options.department : '',
    };
  });
  const company = companies.find(item => item.id === filters.companyId) ?? companies[0];
  const departments = new Set(organization.filter(unit => companyForDepartment(organizationGroups, unit)?.id === company?.id)
    .map(unit => unit.name));
  const [preview, setPreview] = useState<OrganizationReportDocument | null>(null);
  const [error, setError] = useState('');
  const daily = report.value === 'attendance';
  const fingerprints = report.value === 'finger-in-out';
  const staffSheet = report.value === 'staff-attendance';
  const late = report.value === 'late-staff';
  const missing = report.value === 'missing-punch';
  const early = report.value === 'early-out';
  const hasStaffRange = report.value === 'attendance-board' || fingerprints;
  const selectedStaff = employees.filter(employee => departments.has(employee.department)
    && (filters.department === allAttendanceDepartments || employee.department === filters.department));
  const staffNos = new Map(employees.map(employee => [employee.id, employee.staffNo || employee.id]));
  const staff = new Map(employees.map(employee => [employee.id, employee]));
  const staffChoices = sortByStaffNumber(selectedStaff).map(employee => ({ value: employee.id, label: `${employee.name} · ${staffNos.get(employee.id)}` }));
  const table = preview?.tables[0];
  const paging = usePagination(table?.rows ?? [], '', 20);
  const months = late ? [...new Set(attendance.map(record => record.date.slice(0, 7)))].sort().reverse() : [];
  const configuredMonths = new Set(attendanceSetup.periods.map(period => period.endDate.slice(0, 7)));
  const periods = [
    ...attendanceSetup.periods.map(period => ({
      value: period.id, label: formatDate(period.endDate, { month: 'long', year: 'numeric' }), start: period.startDate, end: period.endDate,
    })),
    ...months.filter(month => !configuredMonths.has(month)).map(month => {
      const start = `${month}-01`;
      const end = new Date(`${start}T00:00:00Z`);
      end.setUTCMonth(end.getUTCMonth() + 1, 0);
      return { value: month, label: formatDate(start, { month: 'long', year: 'numeric' }), start, end: end.toISOString().slice(0, 10) };
    }),
  ];
  const selectedPeriod = periods.find(period => period.value === filters.period);
  const shifts = new Map(attendanceShifts.map(shift => [shift.name, shift]));
  const rules = new Map(attendanceSetup.rules.map(rule => [rule.shiftId, rule]));
  const exception = (record: AttendanceRecord) => {
    const shift = shifts.get(record.shift);
    return attendanceReportException(record, shift, shift && rules.get(shift.id));
  };
  const sampleRecord = late || missing || early ? attendance.find(record => {
    if (!staffNos.has(record.employeeId) || !departments.has(record.department)) return false;
    const issues = exception(record);
    return late ? issues.late > 0 : early ? issues.early > 0 : Boolean(issues.missingPunch);
  }) : undefined;
  const samplePeriod = sampleRecord && periods.find(period => period.start <= sampleRecord.date && period.end >= sampleRecord.date);
  const sampleDate = late || missing || early ? sampleRecord?.date : demoAttendancePunchDate;
  const showSample = sampleDate && (!late || samplePeriod)
    && employees.some(person => departments.has(person.department) && person.joined <= sampleDate);

  function change(patch: Partial<ReportFilters>) {
    setFilters(current => ({ ...current, ...patch }));
    setPreview(null);
    paging.setPage(1);
    setError('');
  }

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { department, fromStaff, toStaff } = filters;
    const start = late ? selectedPeriod?.start ?? '' : filters.start;
    const end = late ? selectedPeriod?.end ?? '' : daily ? start : filters.end;
    if (!company) return setError('Choose an available company.');
    if (department !== allAttendanceDepartments && !departments.has(department)) return setError('Choose a department.');
    if (late && !selectedPeriod) return setError('Choose a payroll month.');
    if (!isCalendarDate(start) || !isCalendarDate(end)) return setError(daily ? 'Enter a valid date.' : 'Enter a valid start and end date.');
    if (end < start) return setError('The end date must be on or after the start date.');
    const lower = staffNos.get(fromStaff);
    const upper = staffNos.get(toStaff);
    if (lower && upper && staffOrder.compare(lower, upper) > 0) return setError('To Staff No. must be on or after From Staff No.');

    const matching = attendance.filter(record => {
      const number = staffNos.get(record.employeeId);
      return number && departments.has(record.department) && (department === allAttendanceDepartments || record.department === department)
        && record.date >= start && record.date <= end
        && (!lower || staffOrder.compare(number, lower) >= 0) && (!upper || staffOrder.compare(number, upper) <= 0);
    }).sort((left, right) => left.date.localeCompare(right.date)
      || staffOrder.compare(staffNos.get(left.employeeId) ?? '', staffNos.get(right.employeeId) ?? ''));
    const columns = fingerprints ? ['Sr', 'StaffNo', 'Staff Name', 'Position', 'Date']
      : ['Staff No', 'Staff Name', 'Department', 'Position', 'Arrival Time', 'Departure Time', ...(!daily ? ['Date'] : [])];
    const rows = matching.filter(record => !fingerprints || record.checkIn.includes(':') || record.checkOut.includes(':'))
      .map((record, index) => {
        const staffNo = staffNos.get(record.employeeId) ?? record.employeeId;
        const position = staff.get(record.employeeId)?.role ?? '';
        return fingerprints ? [index + 1, staffNo, record.employeeName, position, record.date]
          : [staffNo, record.employeeName, record.department, position,
            displayAttendancePunch(record.checkIn, record.status), displayAttendancePunch(record.checkOut, record.status), ...(!daily ? [record.date] : [])];
      });
    const details = { columns, rows };
    if (late || missing || early) {
      const issues = matching.map(record => ({ record, ...exception(record) }))
        .filter(issue => late ? issue.late > 0 : early ? issue.early > 0 : Boolean(issue.missingPunch));
      details.columns = missing ? ['Staff No', 'Staff Name', 'Department', 'Date', 'Shift Code', 'Missing Punch', 'Arrival Time', 'Departure Time']
        : ['Sr', 'StaffNo', 'Staff Name', 'Position', 'Attendance Date', 'Shift Code', 'In Time', 'Late Min', 'Out Time', 'Early Min'];
      details.rows = issues.map(({ record, late, early, missingPunch }, index) => {
        const staffNo = staffNos.get(record.employeeId) ?? record.employeeId;
        const position = staff.get(record.employeeId)?.role ?? '';
        const arrival = displayAttendancePunch(record.checkIn, record.status);
        const departure = displayAttendancePunch(record.checkOut, record.status);
        return missing
          ? [staffNo, record.employeeName, record.department, record.date, record.shift, missingPunch ?? '', arrival, departure]
          : [index + 1, staffNo, record.employeeName, position, record.date, record.shift, arrival, late, departure, early];
      });
    }
    setPreview({
      ...organizationReportBrand(company, settings), title: report.label, filename: `${report.value}-${start}${daily ? '' : `-${end}`}`,
      details: [['Department', department === allAttendanceDepartments ? 'All departments' : department],
        [daily ? 'Date' : 'From Date', formatDate(start, reportDateOptions)],
        ...(!daily ? [['To Date', formatDate(end, reportDateOptions)] as const] : []),
        ...(lower ? [['From Staff No.', lower] as const] : []), ...(upper ? [['To Staff No.', upper] as const] : [])],
      tables: [staffSheet ? staffAttendanceTable(matching, staff, leaveTypes, leaves, start, end) : details],
    });
    paging.setPage(1);
    setError('');
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{report.label}</h1></div>
    <form onSubmit={run} className="panel grid gap-4 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3" aria-label="Attendance report filters">
      {showSample && <div className="sm:col-span-2 xl:col-span-3">
        <DemoFilterHint onApply={() => change({
          department: allAttendanceDepartments, start: sampleDate, end: sampleDate, period: samplePeriod?.value ?? '', fromStaff: '', toStaff: '',
        })}>{late ? samplePeriod?.label : formatDate(sampleDate, reportDateOptions)} · All departments</DemoFilterHint>
      </div>}
      <SearchableComboboxField id="attendance-report-program" label="Report" options={reportChoices} value={report.value}
        onValueChange={value => { if (value) window.location.hash = `/attendance/reports?report=${value}`; }} />
      {companies.length > 1 && <SearchableComboboxField id="attendance-report-company" label="Company" required value={company?.id ?? ''}
        options={companies.map(item => ({ value: item.id, label: item.description }))}
        onValueChange={companyId => change({ companyId, department: '', fromStaff: '', toStaff: '' })} />}
      <SearchableComboboxField id="attendance-report-department" label="Department" required value={filters.department}
        options={[{ value: allAttendanceDepartments, label: 'All departments' }, ...[...departments].map(value => ({ value, label: value }))]}
        onValueChange={department => change({ department, fromStaff: '', toStaff: '' })} />
      {late && <SearchableComboboxField id="attendance-report-period" label="Payroll Month" options={periods} required
        value={filters.period} onValueChange={period => change({ period })} />}
      <DatePicker label={daily ? 'Date' : 'From Date'} required={!late} disabled={late} value={late ? selectedPeriod?.start : filters.start}
        onValueChange={start => change({ start })} />
      {!daily && <DatePicker label="To Date" required={!late} disabled={late} value={late ? selectedPeriod?.end : filters.end}
        min={filters.start || undefined} onValueChange={end => change({ end })} />}
      {hasStaffRange && <>
        <SearchableComboboxField id="attendance-report-from-staff" label="From Staff No." value={filters.fromStaff}
          options={[{ value: '', label: 'First available staff' }, ...staffChoices]} onValueChange={fromStaff => change({ fromStaff })} />
        <SearchableComboboxField id="attendance-report-to-staff" label="To Staff No." value={filters.toStaff}
          options={[{ value: '', label: 'Last available staff' }, ...staffChoices]} onValueChange={toStaff => change({ toStaff })} />
      </>}
      {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2 xl:col-span-3">{error}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-3">
        <Button type="submit">Preview</Button>
        <Button type="button" variant="outline" onClick={() => change(initialFilters)}>Cancel</Button>
      </div>
    </form>
    {preview && table && <section className="panel mt-4" aria-label="Attendance report preview">
      <OrganizationReportHeader report={preview} />
      <OrganizationReportTable table={{ ...table, rows: paging.items }} label={report.label} />
      <Pagination {...paging} />
    </section>}
  </>;
}
