import { useState, type FormEvent } from 'react';
import { ArrowRight, CalendarDays, Check, CheckCheck, ClipboardList, Clock3, Download, Plus, RotateCcw, Search, UserCheck, UserRoundX, X } from 'lucide-react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Avatar, Badge, Button, EmptyState, Modal } from '../components/ui';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { Pagination, usePagination } from '../components/pagination';
import { DEMO_DATE, employeeOptionName, employeeOvertimeAmount, employeeOvertimeRate, employeeShiftForDate, employeeShiftWeek, findOvertimePlan, formatDate, formatShiftHours, formatShiftWorkingDays, money, statusTone, type OvertimeRequest } from '../data';
import { useToday } from '../hooks/use-today';
import { attendanceSnapshotEmployees, displayAttendancePunch } from '../attendanceRecords';
import { sortByStaffNumber } from '../lib/staff-order';
import { companyForDepartment } from '../organizationGroups';
import { overtimeRuleWindow, overtimeWindowDuration } from '../overtimeWorkflow';
import { useStore } from '../store';
import { ConfiguredRequestApprovers } from './ApproverAssignments';
import { OvertimeApprovalProgress } from './OvertimeApprovalProgress';

const attendanceDateOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' };
const snapshotDateLabel = formatDate(DEMO_DATE, attendanceDateOptions);

function exportCSV(filename: string, rows: (string | number)[][]) {
  const cell = (value: string | number) => `"${String(value).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AttendancePage({ view = 'daily' }: { view?: string }) {
  const { employees, organization, organizationGroups, attendanceShifts, attendanceHolidays, attendanceDayEndRecords, isWorkspaceAdmin, toast } = useStore();
  const todayLabel = useToday().toLocaleDateString('en-GB', attendanceDateOptions);
  const [query, setQuery] = useState('');
  const [companyChoice, setCompanyChoice] = useState('');
  const [department, setDepartment] = useState('');
  const [shift, setShift] = useState('all');
  const [showDaily, setShowDaily] = useState(false);
  const companies = organizationGroups.filter(group => group.kind === 'company');
  const company = companies.find(item => item.id === companyChoice) ?? companies[0];
  const departments = new Set(organization.filter(unit => companyForDepartment(organizationGroups, unit)?.id === company?.id)
    .map(unit => unit.name));
  const search = query.trim().toLowerCase();
  const shiftsById = new Map(attendanceShifts.map(item => [item.id, item]));
  const snapshot = attendanceSnapshotEmployees(employees, attendanceDayEndRecords);
  const attendanceRows = snapshot.map(person => {
    const shiftId = employeeShiftForDate(person, DEMO_DATE, attendanceShifts);
    const off = !shiftId && Boolean(person.shift || person.shiftSchedule);
    return { person, shiftId, off };
  });
  const filtered = attendanceRows.filter(({ person, shiftId, off }) => {
    const filterValue = off ? 'off' : shiftId;
    return departments.has(person.department) && (!department || person.department === department)
      && (shift === 'all' || filterValue === shift)
      && `${person.name} ${person.id} ${person.staffNo ?? ''}`.toLowerCase().includes(search);
  });
  const paging = usePagination(filtered, `${view}:${query}:${company?.id}:${department}:${shift}`);
  const weeklyAssignments = employees.map(person => Object.values(employeeShiftWeek(person, attendanceShifts)));
  const shiftRows = attendanceShifts.map(item => ({
    id: item.id, name: item.name, hours: formatShiftHours(item),
    days: formatShiftWorkingDays(item),
    headcount: weeklyAssignments.filter(week => week.includes(item.id)).length,
  })).filter(item => `${item.name} ${item.hours} ${item.days}`.toLowerCase().includes(search));
  const shiftPaging = usePagination(shiftRows, `${view}:${query}`, 2);
  const snapshotHolidays = attendanceHolidays.filter(holiday => holiday.date === DEMO_DATE);
  const matchingPeople = filtered.map(row => row.person);
  const summary = [
    { label: 'Checked in', value: matchingPeople.filter(person => ['Present', 'Late'].includes(person.status)).length, icon: UserCheck, color: 'bg-brand-light text-brand', detail: 'Present and late arrivals' },
    { label: 'Late arrivals', value: matchingPeople.filter(person => person.status === 'Late').length, icon: Clock3, color: 'bg-peach text-orange', detail: 'After scheduled shift start' },
    { label: 'On leave', value: matchingPeople.filter(person => person.status === 'On leave').length, icon: CalendarDays, color: 'bg-lavender text-purple', detail: 'Approved time away' },
    { label: 'Absent', value: matchingPeople.filter(person => person.status === 'Absent').length, icon: UserRoundX, color: 'bg-red-50 text-red-600', detail: 'No check-in recorded' },
  ];
  function download() {
    exportCSV(`people-attendance-${DEMO_DATE}.csv`, [
      ['Date', 'Staff No', 'Staff Name', 'Department', 'Position', 'Shift Code', 'Arrival Time', 'Departure Time', 'Status'],
      ...filtered.map(({ person, shiftId, off }) => [DEMO_DATE, person.staffNo || person.id, person.name, person.department,
        person.role, off ? 'Off' : employeeOptionName(shiftId, attendanceShifts), person.checkIn, person.checkOut, person.status]),
    ]);
    toast('Attendance report exported.');
  }
  return <>
    <div className="page-heading">
      {view === 'shifts' ? <h1 className="page-title">Attendance</h1> : <div className="min-w-0">
        <h1 className="page-title flex items-center gap-2">
          <CalendarDays size={20} className="shrink-0 text-brand" aria-hidden="true" />
          {todayLabel}
        </h1>
        {todayLabel !== snapshotDateLabel && <p className="mt-1 text-xs text-muted">Demo snapshot · {snapshotDateLabel}</p>}
        {snapshotHolidays.length > 0 && <div className="mt-2 flex flex-wrap gap-2">
          {snapshotHolidays.map(holiday => <span key={holiday.id} className="min-w-0 break-words rounded-lg bg-brand-light px-2 py-1 text-xs font-semibold text-brand">
            {holiday.name}
          </span>)}
        </div>}
      </div>}
      {view === 'shifts'
        ? isWorkspaceAdmin && <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><a href="#/settings/attendance?tab=shifts">Manage shifts</a></Button>
          <Button asChild><a href="#/settings/attendance?tab=shifts&amp;section=assignments">Manage assignments</a></Button>
        </div>
        : showDaily && <Button variant="outline" onClick={download}><Download size={16} />Export attendance</Button>}
    </div>
    {view === 'shifts' ? <section className="panel">
      <div className="panel-header"><h2 className="panel-title">Shift schedules</h2><span className="text-xs text-muted">{shiftRows.length} shifts</span></div>
      <div className="toolbar"><label className="relative w-full max-w-sm"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input className="input pl-10" aria-label="Search shifts" placeholder="Search shifts…" value={query} onChange={event => setQuery(event.target.value)} />
      </label></div>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th>Shift</th><th>Working hours</th><th>Working days</th><th>Assigned employees</th></tr></thead>
        <tbody>{shiftPaging.items.map(item => <tr key={item.id}>
          <td className="font-semibold">{item.name}</td><td>{item.hours}</td><td>{item.days}</td><td>{item.headcount}</td>
        </tr>)}</tbody>
      </table></div>
      {!shiftRows.length && <EmptyState title="No shifts found" description={attendanceShifts.length ? 'Try another shift name.' : 'Add shifts in Attendance settings.'} />}
      <Pagination {...shiftPaging} />
    </section> : <>
    {showDaily && <div className="stat-grid mb-6">{summary.map(item => <div className="stat-card" key={item.label}><span className={`stat-icon ${item.color}`}><item.icon size={20} /></span><p className="stat-label">{item.label}</p><p className="stat-value">{item.value.toString().padStart(2, '0')}</p></div>)}</div>}
    <section className="panel" aria-label="Daily attendance">
      {attendanceRows.some(({ person }) => departments.has(person.department)) && <div className="px-4 pt-4 sm:px-6">
        <DemoFilterHint onApply={() => {
          setQuery('');
          setDepartment('');
          setShift('all');
          setShowDaily(false);
        }}>{snapshotDateLabel} · All departments</DemoFilterHint>
      </div>}
      <form className="toolbar flex-wrap items-end" aria-label="Daily attendance filters" onSubmit={event => {
        event.preventDefault(); setShowDaily(true); paging.setPage(1);
      }}>
        <label className="relative min-w-48 flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input pl-10" placeholder="Search employee or ID…" aria-label="Search attendance" value={query}
            onChange={event => { setQuery(event.target.value); setShowDaily(false); }} />
        </label>
        {companies.length > 1 && <SearchableComboboxField id="daily-attendance-company" label="Company" className="w-full sm:w-56"
          options={companies.map(item => ({ value: item.id, label: item.description }))} value={company?.id ?? ''}
          onValueChange={value => { setCompanyChoice(value); setDepartment(''); setShowDaily(false); }} />}
        <SearchableComboboxField id="daily-attendance-department" label="Filter attendance by department" className="w-full sm:w-56"
          options={[{ value: '', label: 'All departments' }, ...[...departments].map(value => ({ value, label: value }))]}
          value={department} onValueChange={value => { setDepartment(value); setShowDaily(false); }} />
        <SearchableComboboxField id="daily-attendance-shift" label="Filter attendance by shift" className="w-full sm:w-44"
          options={[{ value: 'all', label: 'All shifts' }, ...attendanceShifts.map(item => ({ value: item.id, label: item.name })),
            { value: 'off', label: 'Off' }, { value: '', label: 'Unassigned' }]}
          value={shift} onValueChange={value => { setShift(value); setShowDaily(false); }} />
        <Button type="submit">Filter</Button>
      </form>
      {showDaily && <>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th>Staff No</th><th>Staff Name</th><th>Department</th><th>Position</th><th>Shift Code</th><th>Arrival Time</th><th>Departure Time</th><th>Status</th></tr></thead>
        <tbody>{paging.items.map(({ person, shiftId, off }, index) => {
          const assigned = shiftsById.get(shiftId);
          return <tr key={person.id}>
            <td>{person.staffNo || person.id}</td>
            <td><div className="person-cell"><Avatar name={person.name} index={index} small /><div className="person-name">{person.name}</div></div></td>
            <td><span className="inline-block max-w-48 whitespace-normal leading-relaxed">{person.department}</span></td>
            <td>{person.role}</td>
            <td><span className="font-semibold">{assigned ? `${assigned.name} shift` : off ? 'Off' : 'Unassigned'}</span>
              {assigned && <span className="person-meta block">{formatShiftHours(assigned)}</span>}</td>
            <td><span className={person.status === 'Late' ? 'font-semibold text-orange' : 'font-semibold'}>
              {displayAttendancePunch(person.checkIn, off ? 'Off' : person.status)}
            </span></td>
            <td>{displayAttendancePunch(person.checkOut, off ? 'Off' : person.status)}</td><td><Badge tone={statusTone(person.status)}>{person.status}</Badge></td>
          </tr>;
        })}</tbody>
      </table></div>
      {!filtered.length && <EmptyState title="No attendance records found" description="Try a different employee, department or shift." />}
      <Pagination {...paging} />
      </>}
    </section></>}
  </>;
}

type Decision = 'Approved' | 'Rejected' | 'Returned';

export function OvertimePage({ view = 'requests' }: { view?: string }) {
  const {
    employees, departments, employeeClassTypes, attendanceShifts, overtimeSetup, overtime, overtimePlans, addOvertime,
    decideOvertime, canReviewOvertimeRequest, canAdjustOvertime, getOvertimeAttendanceHours, getOvertimeReviewContact, canViewStaffSalary,
  } = useStore();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('All requests');
  const [department, setDepartment] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [requestEmployeeId, setRequestEmployeeId] = useState('');
  const [requestDate, setRequestDate] = useState(DEMO_DATE);
  const [emergencyTypeId, setEmergencyTypeId] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [decision, setDecision] = useState<Decision>('Approved');
  const [note, setNote] = useState('');
  const [adjustedHours, setAdjustedHours] = useState('');
  const [error, setError] = useState('');
  const [addError, setAddError] = useState('');
  const requestPlan = findOvertimePlan(overtimePlans, requestEmployeeId, requestDate);
  const requestEmployee = employees.find(person => person.id === requestEmployeeId);
  const emergencyWindow = !requestPlan && emergencyTypeId ? overtimeRuleWindow(overtimeSetup, emergencyTypeId, requestEmployee, requestDate, attendanceShifts, true) : undefined;
  const requestWindow = requestPlan ?? emergencyWindow;
  const fixedWindow = overtimeRuleWindow(overtimeSetup, requestPlan?.overtimeTypeId ?? emergencyTypeId, requestEmployee, requestDate, attendanceShifts);
  const attendanceHours = requestWindow?.start && requestWindow.end
    ? getOvertimeAttendanceHours(requestEmployeeId, requestDate, requestWindow.start, requestWindow.end) : null;
  const employeeOptions = sortByStaffNumber(employees.filter(person => employeeOptionName(person.classType, employeeClassTypes).trim().toLowerCase() !== 'class b'))
    .map(person => ({ value: person.id, label: `${person.name} · ${person.staffNo || person.id}` }));
  const selected = overtime.find(request => request.id === selectedId);
  const selectedEmployee = employees.find(person => person.id === selected?.employeeId);
  const selectedRate = employeeOvertimeRate(selectedEmployee, employeeClassTypes);
  const selectedAmount = selected ? employeeOvertimeAmount(selected.actual, selectedRate) : null;
  const selectedPlan = overtimePlans.find(plan => plan.id === selected?.planId);
  const selectedContact = selected ? getOvertimeReviewContact(selected.id, 'request') : undefined;
  const filtered = overtime.filter(request => {
    const person = employees.find(employee => employee.id === request.employeeId);
    const matchesView = view === 'pending' ? request.status === 'Pending' : view === 'reviewed' ? request.status !== 'Pending' : true;
    const selectedStatus = view === 'pending' || (view === 'reviewed' && status === 'Pending') ? 'All requests' : status;
    return matchesView && (selectedStatus === 'All requests' || request.status === selectedStatus) && (!department || person?.department === department)
      && `${person?.name ?? ''} ${request.id} ${request.planId ?? ''} ${request.overtimeTypeName ?? ''} ${request.reason}`.toLowerCase().includes(query.trim().toLowerCase());
  });
  const paging = usePagination(filtered, `${view}:${query}:${department}:${status}`, 2);
  const pending = overtime.filter(request => request.status === 'Pending').length;
  const approved = overtime.filter(request => request.status === 'Approved');
  const canReview = canReviewOvertimeRequest;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const error = addOvertime({
      employeeId: requestEmployeeId, date: requestDate, actual: attendanceHours ?? Number(values.get('actual')),
      source: attendanceHours !== null ? 'attendance' : 'manual',
      emergencyTypeId: emergencyTypeId || undefined,
      reason: String(values.get('reason') ?? ''),
    });
    if (error) return setAddError(error);
    setAddOpen(false);
    setAddError('');
  }
  function openAdd() {
    setRequestEmployeeId(employeeOptions.length === 1 ? employeeOptions[0].value : '');
    setRequestDate(DEMO_DATE);
    setEmergencyTypeId('');
    setAddError('');
    setAddOpen(true);
  }
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !canReview(selected)) return setError('This request is unavailable for review.');
    if (decision !== 'Approved' && !note.trim()) return setError('Please add a reason before rejecting or returning this request.');
    const result = decideOvertime(selected.id, decision, note.trim() || undefined,
      canAdjustOvertime && decision === 'Approved' && adjustedHours.trim() ? Number(adjustedHours) : undefined);
    if (result) return setError(result);
    setSelectedId(null);
    setError('');
  }
  function openRequest(request: OvertimeRequest) {
    setSelectedId(request.id); setDecision('Approved'); setNote(''); setAdjustedHours(String(request.actual)); setError('');
  }

  return <>
    <div className="page-heading"><h1 className="page-title">Overtime</h1>{employeeOptions.length > 0 && view !== 'reviewed' && <Button onClick={openAdd}><Plus size={17} />New overtime request</Button>}</div>
    <div className="stat-grid mb-6">{[
      { label: 'Awaiting review', value: pending.toString().padStart(2, '0'), icon: Clock3, color: 'bg-peach text-orange', detail: 'Requests that need a decision' },
      { label: 'Approved hours', value: `${approved.reduce((total, request) => total + request.actual, 0)}h`, icon: CheckCheck, color: 'bg-brand-light text-brand', detail: 'Actual hours in approved requests' },
      { label: 'Total requests', value: overtime.length.toString().padStart(2, '0'), icon: ClipboardList, color: 'bg-lavender text-purple', detail: 'Across all request statuses' },
    ].map(item => <div className="stat-card" key={item.label}><span className={`stat-icon ${item.color}`}><item.icon size={20} /></span><p className="stat-label">{item.label}</p><p className="stat-value">{item.value}</p></div>)}</div>
    <section className="panel"><div className="panel-header"><h2 className="panel-title">{view === 'pending' ? 'Pending requests' : view === 'reviewed' ? 'Reviewed requests' : 'Overtime requests'}</h2><span className="text-xs text-muted">{filtered.length} requests</span></div>
      <div className="toolbar flex-wrap"><label className="relative min-w-48 flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input className="input pl-10" aria-label="Search overtime requests" placeholder="Search employee, ID or reason…" value={query} onChange={event => setQuery(event.target.value)} /></label><select className="select max-w-full md:max-w-60" aria-label="Filter overtime by department" value={department} onChange={event => setDepartment(event.target.value)}><option value="">All departments</option>{departments.map(item => <option key={item}>{item}</option>)}</select>{view !== 'pending' && <select className="select" aria-label="Filter overtime by status" value={view === 'reviewed' && status === 'Pending' ? 'All requests' : status} onChange={event => setStatus(event.target.value)}><option>All requests</option>{view !== 'reviewed' && <option>Pending</option>}<option>Approved</option><option>Rejected</option><option>Returned</option></select>}</div>
      <div className="table-wrap"><table className="data-table"><thead><tr><th>Employee</th><th>Date</th><th>Overtime type</th><th>Planned</th><th>Actual</th>{canViewStaffSalary && <th>Overtime amount (MMK)</th>}<th>Reason</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{paging.items.map((request, index) => {
        const person = employees.find(employee => employee.id === request.employeeId);
        const amount = employeeOvertimeAmount(request.actual, employeeOvertimeRate(person, employeeClassTypes));
        return <tr key={request.id}>
          <td><div className="person-cell"><Avatar name={person?.name ?? 'Unknown employee'} index={index} small /><div><div className="person-name">{person?.name ?? 'Unknown employee'}</div><div className="person-meta">{request.id}</div></div></div></td>
          <td>{formatDate(request.date)}</td><td>{request.overtimeTypeName ?? 'Unspecified'}</td><td><span className="font-semibold">{request.planned}h</span></td><td><span className="font-semibold text-brand">{request.actual}h</span></td>
          {canViewStaffSalary && <td className={amount === null ? 'text-muted' : 'font-semibold tabular-nums'}>{amount === null ? 'Not configured' : money(amount)}</td>}
          <td><span className="inline-block max-w-60 whitespace-normal leading-relaxed">{request.reason}</span></td>
          <td><Badge tone={statusTone(request.status)}>{request.status}</Badge></td><td><button className="text-button" onClick={() => openRequest(request)} aria-label={`${canReview(request) ? 'Review' : 'View'} overtime request ${request.id}`}>{canReview(request) ? 'Review' : 'View'}<ArrowRight size={14} /></button></td>
        </tr>;
      })}</tbody></table></div>
      {!filtered.length && <EmptyState title="No overtime requests found" description="Adjust the filters or create a new overtime request." />}
      <Pagination {...paging} />
    </section>
    <Modal open={addOpen} onOpenChange={setAddOpen} title="New overtime request" description="Select the employee and date to find their overtime plan."><form className="modal-form" onSubmit={submit}>
      {addError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{addError}</p>}
      <div className="form-grid">
        <SearchableComboboxField id="overtime-request-employee" label="Employee" options={employeeOptions} value={requestEmployeeId} required
          onValueChange={value => { setRequestEmployeeId(value); setAddError(''); }} />
        <DatePicker label="Overtime date" value={requestDate} required onValueChange={date => { setRequestDate(date); setAddError(''); }} />
      </div>
      {requestPlan ? <dl className="grid gap-3 rounded-lg bg-background p-4 sm:grid-cols-3">
        <div><dt className="person-meta">Overtime plan</dt><dd className="font-semibold">{requestPlan.id}</dd></div>
        <div><dt className="person-meta">Overtime type</dt><dd className="font-semibold">{requestPlan.overtimeTypeName ?? 'Unspecified'}</dd></div>
        <div><dt className="person-meta">Planned hours</dt><dd className="font-semibold">{requestPlan.hours}h</dd></div>
      </dl> : requestEmployeeId && requestDate && <p className="text-sm text-muted">No active overtime plan for this employee and date.</p>}
      {requestEmployeeId && !requestPlan && <SearchableComboboxField id="overtime-emergency-type" label="Emergency overtime type"
        value={emergencyTypeId} onValueChange={setEmergencyTypeId}
        options={[{ value: '', label: 'Regular request' }, ...overtimeSetup.types.filter(type => type.enabled)
          .map(type => ({ value: type.id, label: type.name }))]} />}
      {requestWindow?.start && requestWindow.end && <dl className="grid grid-cols-2 rounded-lg bg-background p-4">
        <div><dt className="person-meta">Overtime In</dt><dd>{requestWindow.start}</dd></div>
        <div><dt className="person-meta">Overtime Out</dt><dd>{requestWindow.end}</dd></div>
      </dl>}
      {attendanceHours !== null ? <p className="text-sm" role="status"><strong>{attendanceHours}h</strong> actual overtime from recorded attendance.</p>
        : <label className="field">Actual hours<input className="input" name="actual" type="number" min="0"
          max={fixedWindow?.start && fixedWindow.end ? overtimeWindowDuration(fixedWindow.start, fixedWindow.end) : 24} step="0.25" defaultValue="2" required /></label>}
      <label className="field">Reason for overtime<textarea className="input min-h-24 resize-y" name="reason" rows={3} maxLength={1000} required placeholder="Reason for overtime" /></label><div className="modal-actions"><Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button><Button type="submit"><Plus size={16} />Submit request</Button></div>
    </form></Modal>
    <Modal open={!!selected} onOpenChange={open => { if (!open) setSelectedId(null); }} title={selected && canReview(selected) ? 'Review overtime request' : 'Overtime request details'} description={selected ? `${selected.id} · ${formatDate(selected.date, { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Request details'}>
      {selected && <div className="modal-form"><div className="flex items-center justify-between gap-3 rounded-xl bg-background p-4"><div className="person-cell"><Avatar name={selectedEmployee?.name ?? 'Unknown employee'} /><div><h3 className="person-name">{selectedEmployee?.name ?? 'Unknown employee'}</h3><p className="person-meta">{selectedEmployee?.department}</p></div></div><Badge tone={statusTone(selected.status)}>{selected.status}</Badge></div>
        <div className="grid grid-cols-2 gap-3"><div className="rounded-xl border border-line p-4"><p className="mb-2 text-xs text-muted">Planned hours</p><p className="text-2xl font-extrabold">{selected.planned}<span className="ml-1 text-sm font-medium text-muted">hours</span></p></div><div className="rounded-xl border border-line p-4"><p className="mb-2 text-xs text-muted">Actual hours</p><p className="text-2xl font-extrabold text-brand">{selected.actual}<span className="ml-1 text-sm font-medium text-muted">hours</span></p></div></div>
        {selected.planId && <dl className="form-grid rounded-lg bg-background p-4">
          <div><dt className="person-meta">Overtime plan</dt><dd className="font-semibold">{selected.planId}</dd></div>
          <div><dt className="person-meta">Overtime type</dt><dd className="font-semibold">{selected.overtimeTypeName ?? 'Unspecified'}</dd></div>
        </dl>}
        {(selected.start || selectedPlan) && <dl className="form-grid rounded-lg bg-background p-4">
          <div><dt className="person-meta">Overtime In</dt><dd>{selected.start ?? selectedPlan?.start}</dd></div>
          <div><dt className="person-meta">Overtime Out</dt><dd>{selected.end ?? selectedPlan?.end}</dd></div>
          {selected.source && <div><dt className="person-meta">Hours source</dt><dd>{selected.source === 'attendance' ? 'Recorded attendance' : 'Manual entry'}</dd></div>}
          {selected.originalActual !== undefined && <div><dt className="person-meta">Hours before adjustment</dt><dd>{selected.originalActual}h</dd></div>}
        </dl>}
        <dl className="grid gap-3 rounded-lg border border-line p-4 sm:grid-cols-3">
          <div><dt className="text-xs text-ink/70">Employee class</dt><dd className="mt-1 break-words text-sm font-semibold">{employeeOptionName(selectedEmployee?.classType ?? '', employeeClassTypes) || 'Unassigned'}</dd></div>
          {canViewStaffSalary && <>
            <div><dt className="text-xs text-ink/70">Overtime rate (MMK/hour)</dt><dd className="mt-1 text-sm font-semibold tabular-nums">{selectedRate === null ? 'Not configured' : money(selectedRate)}</dd></div>
            <div><dt className="text-xs text-ink/70">Overtime amount (MMK)</dt><dd className="mt-1 text-sm font-semibold tabular-nums">{selectedAmount === null ? 'Not configured' : money(selectedAmount)}</dd></div>
          </>}
        </dl>
        <div><h3 className="mb-2 text-xs font-bold text-muted">REASON FOR OVERTIME</h3><p className="whitespace-pre-wrap text-sm leading-relaxed">{selected.reason}</p></div>
        {selected.approval ? <OvertimeApprovalProgress approval={selected.approval} status={selected.status} employees={employees} />
          : canReview(selected) && <ConfiguredRequestApprovers workflow="Overtime" employeeId={selected.employeeId} />}
        {selectedContact && <div><Button asChild variant="outline"><a href={`mailto:${encodeURIComponent(selectedContact.email)}?subject=${encodeURIComponent(
          `Overtime request ${selected.id} needs review`,
        )}&body=${encodeURIComponent(`Please review overtime request ${selected.id} for ${selected.date} in People HR.`)}`}>Prepare approver email</a></Button></div>}
        {canReview(selected) ? <form onSubmit={review} className="space-y-4 border-t border-line pt-5"><fieldset><legend className="mb-3 text-sm font-bold">Your decision</legend><div className="flex flex-wrap gap-2">{([{ value: 'Approved', label: 'Approve', icon: Check }, { value: 'Rejected', label: 'Reject', icon: X }, { value: 'Returned', label: 'Return', icon: RotateCcw }] as const).map(item => <label key={item.value} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold ${decision === item.value ? 'border-brand bg-brand-light text-brand' : 'border-line text-muted'}`}><input type="radio" name="decision" value={item.value} checked={decision === item.value} onChange={() => { setDecision(item.value); setError(''); }} className="accent-[#176B57]" /><item.icon size={14} />{item.label}</label>)}</div></fieldset>
          {canAdjustOvertime && decision === 'Approved' && <label className="field">Approved actual hours
            <input className="input" type="number" min="0" max="24" step="0.01" value={adjustedHours} required
              onChange={event => { setAdjustedHours(event.target.value); setError(''); }} />
          </label>}
          {decision === 'Approved' && selectedPlan && selectedPlan.status !== 'Approved' && <p className="text-sm text-muted">
            Approve its overtime plan before approving the actual hours.
          </p>}
          <label className="field">{decision === 'Approved' ? 'Review note (optional)' : decision === 'Returned' ? 'Reason for returning' : 'Reason for rejection'}<textarea className="input min-h-24 resize-y" value={note} onChange={event => { setNote(event.target.value); setError(''); }} required={decision !== 'Approved'} maxLength={1000} placeholder={decision === 'Returned' ? 'Required changes' : 'Review note'} /></label>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<div className="modal-actions"><Button type="button" variant="outline" onClick={() => setSelectedId(null)}>Cancel</Button><Button type="submit" variant={decision === 'Rejected' ? 'danger' : 'default'}>{decision === 'Approved' ? <Check size={16} /> : decision === 'Returned' ? <RotateCcw size={16} /> : <X size={16} />}{decision === 'Approved' ? 'Approve request' : decision === 'Returned' ? 'Return request' : 'Reject request'}</Button></div></form> : <>{selected.note && <div className="rounded-xl bg-background p-4"><h3 className="mb-2 text-xs font-bold text-muted">REVIEW NOTE</h3><p className="whitespace-pre-wrap text-sm leading-relaxed">{selected.note}</p></div>}<div className="modal-actions"><Button variant="outline" onClick={() => setSelectedId(null)}>Close details</Button></div></>}
      </div>}
    </Modal>
  </>;
}
