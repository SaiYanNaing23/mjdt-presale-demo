import { useState } from 'react';
import { Download, Search } from 'lucide-react';
import { classifyAttendanceDayEndResult } from '../attendanceDayEndResults';
import { demoAttendancePunchDate } from '../attendanceDemoSamples';
import { attendanceStatusForDay, displayAttendancePunch, getAttendanceRecords, type AttendanceRecord } from '../attendanceRecords';
import { attendanceReportException } from '../attendanceReportExceptions';
import { driverAttendanceRowKey, validAttendanceTime, validAttendanceWindow, type AttendanceDateWindow, type AttendanceRule } from '../attendanceSetup';
import { Pagination, usePagination } from '../components/pagination';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Badge, Button, EmptyState } from '../components/ui';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { attendancePunchWindow, DEMO_ATTENDANCE_HISTORY_START, DEMO_DATE, employeeShiftForDate, formatDate, statusTone,
  type AttendanceShift, type Employee, type LeaveRequest } from '../data';
import { exportAttendanceWorkbook } from '../lib/attendance-workbook';
import { useStore } from '../store';
import { sortByStaffNumber } from '../lib/staff-order';
import { leaveDaysInRange } from '../leavePolicy';

const recordDateOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
const monthDateOptions: Intl.DateTimeFormatOptions = { month: 'long', year: 'numeric' };
const pageSizeOptions = [10, 20, 50, 100];
const recordColumns = ['Date', 'Staff No', 'Staff Name', 'Department', 'Shift Code', 'Arrival Time', 'Departure Time', 'Status'];
const checkingStaffColumns = ['Staff No', 'Staff Name', 'Department', 'Position'];
const checkingColumns = ['Date', 'Arrival Time', 'Departure Time', 'Daily Working Hour', 'LateInMin', 'EarlyOutMin', 'ShiftCode', 'LeaveStatus'];
const checkingSummaryColumns = ['Current Month Working Days', 'Actual Working Days', 'Holiday', 'LateArrival', 'Leave',
  'Half Absent', 'Full Absent', 'Absent'];
const checkingIssues = ['Late arrival', 'Early departure', 'Missing check-in', 'Missing check-out', 'Absent', 'On leave', 'Off'] as const;
const checkingOptions = [
  { value: '', label: 'All records' },
  ...checkingIssues.map(issue => ({ value: issue, label: issue })),
];

function checkingEntry(record: AttendanceRecord, shift: AttendanceShift | undefined, rule: AttendanceRule | undefined,
  holiday: string | undefined, leave: readonly LeaveRequest[]) {
  const { date, checkIn, checkOut, status } = record;
  const punch = attendancePunchWindow(checkIn, checkOut, shift);
  const duration = punch ? punch.end - punch.start : undefined;
  const { late, early, missingPunch } = attendanceReportException(record, shift, rule);
  const hours = duration !== undefined ? `${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, '0')}`
    : missingPunch ? 'Incomplete punches' : displayAttendancePunch('', status);
  const applicableLeave = leave.filter(request => request.from <= date && request.to >= date);
  const leaveStatus = [...new Set(applicableLeave.map(request => request.type))].join(', ') || (status === 'On leave' ? status : 'No leave');
  return {
    record, late, early, holiday, category: classifyAttendanceDayEndResult(record, shift, rule),
    values: [date, displayAttendancePunch(checkIn, status), displayAttendancePunch(checkOut, status), hours,
      validAttendanceTime(checkIn) ? late : displayAttendancePunch('', status),
      validAttendanceTime(checkOut) ? early : displayAttendancePunch('', status), record.shiftId || record.shift, leaveStatus],
    issues: [
      late > 0 && 'Late arrival', early > 0 && 'Early departure',
      missingPunch && `Missing ${missingPunch.toLowerCase()}`,
      status === 'Absent' && 'Absent', (status === 'On leave' || applicableLeave.length > 0) && 'On leave', status === 'Off' && 'Off',
    ],
  };
}

function checkingSummary(staff: Employee, period: AttendanceDateWindow, entries: readonly ReturnType<typeof checkingEntry>[],
  shifts: readonly AttendanceShift[], holidays: ReadonlyMap<string, string>, leave: readonly LeaveRequest[]) {
  const days = new Map<string, { status: AttendanceRecord['status']; late: boolean; halfAbsent: boolean; fullAbsent: boolean }>();
  for (const { record, late, category } of entries) {
    const previous = days.get(record.date);
    days.set(record.date, {
      status: attendanceStatusForDay(previous?.status, record.status), late: Boolean(previous?.late || late),
      halfAbsent: Boolean(previous?.halfAbsent || category === 'Half Day Absent'),
      fullAbsent: Boolean(previous?.fullAbsent || category === 'Full Day Absent'),
    });
  }
  let scheduled = 0;
  let holiday = 0;
  let leaveDays = 0;
  for (const day = new Date(`${period.startDate}T00:00:00Z`); day <= new Date(`${period.endDate}T00:00:00Z`); day.setUTCDate(day.getUTCDate() + 1)) {
    const date = day.toISOString().slice(0, 10);
    if ((staff.joined && date < staff.joined) || (staff.employmentEndedOn && date > staff.employmentEndedOn)) continue;
    const entry = days.get(date);
    const working = entry ? entry.status !== 'Off' : Boolean(employeeShiftForDate(staff, date, shifts));
    if (holidays.has(date) || (!working && (staff.shift || staff.shiftSchedule))) holiday++;
    else if (working) scheduled++;
    const approved = leave.reduce((total, request) => total + leaveDaysInRange(request, date, date), 0);
    leaveDays += Math.min(1, approved || Number(entry?.status === 'On leave'));
  }
  const daily = [...days.values()];
  return [scheduled, daily.filter(day => day.status === 'Present' || day.status === 'Late').length, holiday,
    daily.filter(day => day.late).length, leaveDays, daily.filter(day => day.halfAbsent && !day.fullAbsent).length,
    daily.filter(day => day.fullAbsent).length, daily.filter(day => day.status === 'Absent').length];
}

export function AttendanceRecordsPage({ checking = false }: { checking?: boolean } = {}) {
  const { employees, attendanceShifts, attendanceHolidays, attendanceRequests, attendanceDayEndRecords, attendanceSetup,
    isWorkspaceAdmin, leaves, toast } = useStore();
  const records = getAttendanceRecords(employees, attendanceShifts, attendanceRequests, attendanceDayEndRecords);
  const lastRecordDate = records.reduce((last, record) => record.date > last ? record.date : last, DEMO_DATE);
  const [fromDate, setFromDate] = useState(`${DEMO_DATE.slice(0, 7)}-01`);
  const [toDate, setToDate] = useState(lastRecordDate);
  const [query, setQuery] = useState('');
  const [pageSize, setPageSize] = useState(20);
  const [exporting, setExporting] = useState(false);
  const [staffId, setStaffId] = useState('');
  const [periodId, setPeriodId] = useState('');
  const [preview, setPreview] = useState('');
  const [issue, setIssue] = useState('');
  const [error, setError] = useState('');
  const staffNumbers = new Map(employees.map(employee => [employee.id, employee.staffNo || employee.id]));
  const shiftsByName = new Map(attendanceShifts.map(shift => [shift.name, shift]));
  const shiftsById = new Map(attendanceShifts.map(shift => [shift.id, shift]));
  const rulesByShift = new Map(attendanceSetup.rules.map(rule => [rule.shiftId, rule]));
  const holidaysByDate = new Map(attendanceHolidays.map(holiday => [holiday.date, holiday.name]));
  const visibleEmployeeIds = new Set(employees.map(employee => employee.id));
  const months = checking ? [...new Set(records.filter(record => visibleEmployeeIds.has(record.employeeId))
    .map(record => record.date.slice(0, 7)))].sort().reverse() : [];
  const periods = attendanceSetup.periods.length
    ? attendanceSetup.periods.map(({ id, startDate, endDate }) => ({ value: id,
      label: `${formatDate(endDate, monthDateOptions)} · ${formatDate(startDate, recordDateOptions)} – ${formatDate(endDate, recordDateOptions)}`, startDate, endDate }))
    : months.map(value => {
      const startDate = `${value}-01`;
      const lastDay = new Date(`${startDate}T00:00:00Z`);
      lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
      return { value, label: formatDate(startDate, monthDateOptions),
        startDate, endDate: lastDay.toISOString().slice(0, 10) };
    });
  const selectedStaff = employees.find(employee => employee.id === staffId);
  const selectedPeriod = periods.find(period => period.value === periodId);
  const sampleRecord = records.find(record => record.date === demoAttendancePunchDate
    && visibleEmployeeIds.has(record.employeeId) && validAttendanceTime(record.checkOut));
  const samplePeriod = periods.find(period => period.startDate <= demoAttendancePunchDate && period.endDate >= demoAttendancePunchDate);
  const validDates = validAttendanceWindow({ startDate: fromDate, endDate: toDate });
  const selection = checking ? selectedStaff && selectedPeriod ? `${staffId}:${selectedPeriod.startDate}:${selectedPeriod.endDate}` : ''
    : validDates ? JSON.stringify([fromDate, toDate, query.trim()]) : '';
  const showResults = Boolean(selection) && preview === selection;
  const periodRecords = showResults && selectedPeriod ? records.filter(record => record.employeeId === staffId
    && record.date >= selectedPeriod.startDate && record.date <= selectedPeriod.endDate) : [];
  const approvedLeave = selectedPeriod ? leaves.filter(request => request.employeeId === staffId && request.status === 'Approved'
    && request.from <= selectedPeriod.endDate && request.to >= selectedPeriod.startDate) : [];
  const checkingEntries = new Map(periodRecords.map(record => {
    const shift = shiftsById.get(record.shiftId ?? '') ?? shiftsByName.get(record.shift);
    const entry = checkingEntry(record, shift, shift && rulesByShift.get(shift.id), holidaysByDate.get(record.date), approvedLeave);
    return [record, entry];
  }));
  const summary = showResults && selectedStaff && selectedPeriod && periodRecords.length
    ? checkingSummary(selectedStaff, selectedPeriod, [...checkingEntries.values()], attendanceShifts, holidaysByDate, approvedLeave) : undefined;
  const search = query.trim().toLowerCase();
  const filtered = !showResults ? [] : checking ? periodRecords.filter(record => !issue || checkingEntries.get(record)?.issues.includes(issue))
    : records.filter(record => (isWorkspaceAdmin || visibleEmployeeIds.has(record.employeeId))
      && record.date >= fromDate && record.date <= toDate
      && `${record.employeeName} ${record.employeeId} ${staffNumbers.get(record.employeeId) ?? ''}`.toLowerCase().includes(search));
  const dateScope = checking ? `${staffId}-${selectedPeriod?.startDate}-to-${selectedPeriod?.endDate}`
    : `${fromDate}-to-${toDate}`;
  const heading = checking ? 'Attendance Checking' : 'Attendance records';
  const paging = usePagination(filtered, `${heading}:${dateScope}:${query}:${pageSize}:${issue}`, pageSize);
  const columns = checking ? checkingColumns : recordColumns;
  function cells(record: AttendanceRecord) {
    return checking ? checkingEntries.get(record)!.values
      : [record.date, staffNumbers.get(record.employeeId) ?? record.employeeId, record.employeeName, record.department,
        record.shift, displayAttendancePunch(record.checkIn, record.status), displayAttendancePunch(record.checkOut, record.status), record.status];
  }

  async function download() {
    setExporting(true);
    try {
      await exportAttendanceWorkbook(`attendance-${checking ? 'checking' : 'records'}-${dateScope}.xlsx`, [
        checking ? ['Staff No', 'Staff Name', ...columns] : columns,
        ...filtered.map(record => checking ? [selectedStaff?.staffNo || record.employeeId, record.employeeName, ...cells(record)] : cells(record)),
      ]);
      toast('Attendance records exported.');
    } catch {
      toast('Could not export attendance records. Try again.');
    } finally {
      setExporting(false);
    }
  }

  return <>
    <div className="page-heading">
      <div>
        <h1 className="page-title">{heading}</h1>
        <p className="mt-1 text-xs text-muted">Demo records through {formatDate(lastRecordDate, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      </div>
      {showResults && <Button onClick={download} disabled={!filtered.length || exporting}>
        <Download size={16} />{exporting ? 'Exporting…' : 'Export Excel'}
      </Button>}
    </div>
    <section className="panel" aria-label={heading}>
      {sampleRecord && (!checking || samplePeriod) && <div className="px-4 pt-4 sm:px-6">
        <DemoFilterHint onApply={() => {
          if (checking && samplePeriod) {
            setStaffId(sampleRecord.employeeId);
            setPeriodId(samplePeriod.value);
          } else {
            setFromDate(demoAttendancePunchDate);
            setToDate(demoAttendancePunchDate);
            setQuery('');
          }
          setPreview('');
          setIssue('');
          setError('');
        }}>
          {checking && samplePeriod ? `${sampleRecord.employeeName} · ${samplePeriod.label}`
            : formatDate(demoAttendancePunchDate, recordDateOptions)}
        </DemoFilterHint>
      </div>}
      {checking && <form aria-label="Attendance Checking filters" onSubmit={event => {
        event.preventDefault();
        setIssue('');
        setPreview(selection);
        paging.setPage(1);
      }}>
        <div className="px-4 pt-4 sm:px-6">
          <SearchableComboboxField id="attendance-checking-staff" label="Staff No"
            options={sortByStaffNumber(employees).map(employee => ({ value: employee.id, label: `${employee.name} · ${employee.staffNo || employee.id}` }))}
            value={staffId} onValueChange={value => { setStaffId(value); setPreview(''); }} required className="w-full sm:w-64" />
        </div>
        {selectedStaff && <section className="px-4 pt-4 sm:px-6" aria-labelledby="attendance-checking-identity-heading">
          <h2 id="attendance-checking-identity-heading" className="mb-2 font-semibold">Monthly Attendance Report</h2>
          <div className="table-wrap rounded-lg border border-line" role="region" tabIndex={0} aria-label="Selected staff details">
            <table className="data-table" aria-label="Selected staff">
              <thead><tr>{checkingStaffColumns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
              <tbody><tr><td>{selectedStaff.staffNo || selectedStaff.id}</td><td>{selectedStaff.name}</td>
                <td>{selectedStaff.department}</td><td>{selectedStaff.role}</td></tr></tbody>
            </table>
          </div>
        </section>}
        <div className="toolbar flex-wrap items-end">
          <SearchableComboboxField id="attendance-checking-month" label="For Month"
            options={periods} value={periodId} onValueChange={value => { setPeriodId(value); setPreview(''); }} required className="w-full sm:w-64" />
          <Button type="submit" disabled={!selection}>Preview</Button>
        </div>
      </form>}
      {!checking && <form className="toolbar flex-wrap items-end" aria-label="Attendance records filters" onSubmit={event => {
        event.preventDefault();
        if (!validDates) return setError('To Date must be on or after From Date.');
        setError(''); setPreview(selection); paging.setPage(1);
      }}>
        <DatePicker label="From Date" value={fromDate} min={DEMO_ATTENDANCE_HISTORY_START} max={lastRecordDate} required
          onValueChange={value => { setFromDate(value); setPreview(''); setError(''); }} className="w-full sm:w-44" />
        <DatePicker label="To Date" value={toDate} min={fromDate || DEMO_ATTENDANCE_HISTORY_START} max={lastRecordDate} required
          onValueChange={value => { setToDate(value); setPreview(''); setError(''); }} className="w-full sm:w-44" />
        <label className="relative min-w-0 flex-1 basis-full sm:max-w-sm sm:basis-48">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <Input type="search" className="h-10 border-line bg-surface pl-10" aria-label="Search attendance records"
            placeholder="Search employee or ID…" value={query} onChange={event => { setQuery(event.target.value); setPreview(''); }} />
        </label>
        <Button type="submit">Filter</Button>
        {error && <p className="basis-full text-sm text-red-700" role="alert">{error}</p>}
      </form>}
      {showResults && <>
      {checking && selectedPeriod && <div className="toolbar flex-wrap items-end justify-between">
        <div><h2 className="font-semibold">Daily attendance</h2><p className="mt-1 text-sm text-muted">
          {formatDate(selectedPeriod.startDate, recordDateOptions)} – {formatDate(selectedPeriod.endDate, recordDateOptions)}
        </p></div>
        <SearchableComboboxField id="attendance-checking-issue" label="Attendance review"
          options={checkingOptions} value={issue} onValueChange={setIssue} className="w-full sm:w-52" />
      </div>}
      <div className="table-wrap" role={checking ? 'region' : undefined} tabIndex={checking ? 0 : undefined}
        aria-label={checking ? 'Daily attendance results' : undefined}>
        <table className="data-table" aria-label={checking ? 'Daily attendance' : undefined}>
          <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
          <tbody>{paging.items.map(record => {
            const entry = checkingEntries.get(record);
            const note = entry?.holiday || (entry?.category === 'Half Day Absent' || entry?.category === 'Full Day Absent' ? entry.category : undefined);
            return <tr key={driverAttendanceRowKey(record)}>
              <td><time className="font-semibold" dateTime={record.date}>{formatDate(record.date, recordDateOptions)}</time>
                {note && <div className="mt-1"><Badge tone={entry?.holiday ? 'purple' : 'orange'}>{note}</Badge></div>}
              </td>
              {cells(record).slice(1).map((value, index) => <td key={columns[index + 1]} className="tabular-nums">
                {columns[index + 1] === 'Status' ? <Badge tone={statusTone(record.status)}>{record.status}</Badge> : value}
                {index === 0 && !!entry?.late && <div className="mt-1"><Badge tone="orange">Late arrival</Badge></div>}
                {index === 1 && !!entry?.early && <div className="mt-1"><Badge tone="orange">Early departure</Badge></div>}
              </td>)}
            </tr>;
          })}</tbody>
        </table>
      </div>
      {!filtered.length && <EmptyState title="No attendance records found"
        description={checking ? 'Choose another staff member, period or review filter.' : 'Try another date range or search term.'} />}
      <Pagination {...paging} pageSizeControl={{ options: pageSizeOptions, onChange: setPageSize }} />
      {summary && <section className="border-t border-line p-4 sm:p-6" aria-labelledby="attendance-checking-summary-heading">
        <h2 id="attendance-checking-summary-heading" className="mb-2 font-semibold">Attendance Summary</h2>
        <div className="table-wrap rounded-lg border border-line" role="region" tabIndex={0} aria-label="Monthly attendance totals">
          <table className="data-table" aria-label="Attendance Summary">
            <thead><tr>{checkingSummaryColumns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
            <tbody><tr>{summary.map((value, index) => <td key={checkingSummaryColumns[index]} className="font-semibold tabular-nums">{value}</td>)}</tr></tbody>
          </table>
        </div>
      </section>}
      </>}
    </section>
  </>;
}
