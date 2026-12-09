import { lazy, Suspense, useState } from 'react';
import { ArrowDownToLine, ArrowUpRight, Cake, CalendarDays, Check, ChevronRight, Clock3, ClipboardCheck, FileText, Megaphone, Plus, RotateCw, UserCheck, Users, Wallet } from 'lucide-react';
import { Avatar, Button, EmptyState, Modal } from '../components/ui';
import { Pagination, usePagination } from '../components/pagination';
import { EMPLOYEE_ROLE_ID } from '../accessControl';
import { DEMO_DATE, findApproverGroup, formatDate, isCalendarDate, type Employee, type Page } from '../data';
import { ATTENDANCE_REVIEWER_ID, canReviewAttendanceRequest, type AttendanceRequest } from '../attendanceRequests';
import { attendanceSnapshotEmployees } from '../attendanceRecords';
import { useToday } from '../hooks/use-today';
import { attendanceRequestPath, canAccessWorkspacePath, leaveApprovalPath } from '../navigation';
import { useStore } from '../store';
import { downloadCsv } from '../lib/utils';
import { LeaveRequestAlert } from './LeaveRequestAlert';

const AttendanceByStatus = lazy(() => import('../components/AttendanceByStatus'));
const Calendar = lazy(() => import('../components/ui/calendar').then(module => ({ default: module.Calendar })));
const EmployeeDashboard = lazy(() => import('./EmployeeDashboard'));
const ManagementDashboardActivity = lazy(() => import('./ManagementDashboardActivity'));
const headingDateFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
});

function calendarDay(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function Dashboard({ navigate }: { navigate: (page: Page) => void }) {
  const {
    employees, departments, leaves, overtime, attendanceRequests, attendanceDayEndRecords, announcements, settings, decideLeave, addAnnouncement,
    currentUser, currentRole, isWorkspaceAdmin, canManageUsers, canApproveRequests, canReviewOvertimeRequest, approverGroups,
  } = useStore();
  const today = useToday();
  const asOf = calendarDay(today);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [postOpen, setPostOpen] = useState(false);
  const [announcementError, setAnnouncementError] = useState('');
  const [birthdaysOpen, setBirthdaysOpen] = useState(false);
  const [leaveReviewError, setLeaveReviewError] = useState('');
  const employeeId = currentUser?.employeeId;
  const personal = !canManageUsers && !isWorkspaceAdmin && Boolean(currentUser?.roleIds.includes(EMPLOYEE_ROLE_ID));
  const employee = personal ? employees.find(person => person.id === employeeId) : undefined;
  const canOpen = (path: string) => canAccessWorkspacePath(path, currentRole, isWorkspaceAdmin, employeeId);
  const canSeeOrganization = !personal && canOpen('organization/listing');
  const canSeeEmployees = !personal && canOpen('employees');
  const canSeeAttendance = !personal && canOpen('attendance');
  const canSeeLeave = !personal && canOpen('leave');
  const canSeePayroll = !personal && canOpen('payroll');
  const canReviewLeave = !personal && canManageUsers && canApproveRequests && canOpen(leaveApprovalPath());
  const canReviewOvertime = !personal && canManageUsers && canApproveRequests && canOpen('overtime/pending');
  const canReviewAttendance = !personal && canManageUsers && canOpen('attendance/requests');
  const reviewerId = canReviewAttendance ? isWorkspaceAdmin ? ATTENDANCE_REVIEWER_ID : employeeId : undefined;
  const hasReviewPanels = canSeeAttendance || canReviewLeave || Boolean(reviewerId);
  const fullOverview = canSeeAttendance && canReviewLeave && Boolean(reviewerId);
  const people = new Map(employees.map(person => [person.id, person]));

  function assignedLeaveReviewer(requestEmployeeId: string) {
    if (isWorkspaceAdmin) return true;
    const person = people.get(requestEmployeeId);
    if (!person || !employeeId || requestEmployeeId === employeeId) return false;
    const group = findApproverGroup(approverGroups, 'Leave', person);
    return !group || group.approverIds.includes(employeeId);
  }

  const pending = canReviewLeave ? leaves.filter(leave => leave.status === 'Pending' && assignedLeaveReviewer(leave.employeeId)) : [];
  const pendingAttendance = reviewerId ? attendanceRequests.filter(request => canReviewAttendanceRequest(request, reviewerId)) : [];
  const pendingOvertime = canReviewOvertime ? overtime.filter(canReviewOvertimeRequest).length : 0;
  const visibleAnnouncements = canSeePayroll ? announcements : announcements.filter(item => item.category !== 'Payroll');
  const leavePaging = usePagination(pending, pending.map(leave => leave.id).join(','), 4);
  const announcementPaging = usePagination(visibleAnnouncements, visibleAnnouncements.map(item => item.id).join(','), 2);
  const snapshot = attendanceSnapshotEmployees(employees, attendanceDayEndRecords);
  const present = snapshot.filter(employee => employee.status === 'Present' || employee.status === 'Late').length;
  const onLeave = snapshot.filter(employee => employee.status === 'On leave').length;
  const absent = snapshot.filter(employee => employee.status === 'Absent').length;
  const newJoiners = snapshot.filter(employee => employee.joined.startsWith(DEMO_DATE.slice(0, 7))).length;
  const workforce = Math.max(snapshot.length, 1);
  const attendancePercent = Math.round(present / workforce * 100);
  const displayedAnnouncement = visibleAnnouncements.find(item => item.id === announcement);
  const pendingLinks = [
    ...(canReviewLeave ? [{ label: `${pending.length} leave`, href: `#/${leaveApprovalPath()}` }] : []),
    ...(reviewerId ? [{ label: `${pendingAttendance.length} attendance`, href: `#/${attendanceRequestPath()}` }] : []),
    ...(canReviewOvertime ? [{ label: `${pendingOvertime} overtime`, href: '#/overtime/pending' }] : []),
  ];
  const quickLinks = [
    { label: 'Attendance Checking', path: 'attendance/checking', icon: ClipboardCheck },
    { label: 'Leave Request', path: 'leave', icon: CalendarDays },
    { label: 'Overtime Request', path: 'overtime', icon: Clock3 },
    ...(personal ? [{ label: 'My payslips', path: 'payslips', icon: Wallet }] : []),
  ].filter(item => canOpen(item.path));
  const birthdayPeople = canSeeEmployees ? employees.filter(person => !person.employmentEndedOn && isCalendarDate(person.dateOfBirth)
    && person.dateOfBirth.slice(5, 7) === asOf.slice(5, 7)).sort((left, right) => left.dateOfBirth!.slice(8).localeCompare(right.dateOfBirth!.slice(8))) : [];
  const activity = {
    workforce: canSeeOrganization || canSeeEmployees,
    leave: canOpen('leave/reports'),
    hires: canSeeEmployees || canOpen('employees/staff-report/new-staff'),
    termination: canOpen('employees/movement/termination') || canOpen('employees/movement-report/termination'),
    promotion: canOpen('employees/movement/promotion') || canOpen('employees/promotion-report/staff'),
    demotion: canOpen('employees/movement/demotion') || canOpen('employees/movement-report/demotion'),
    transfer: canOpen('employees/movement/transfer') || canOpen('employees/movement-report/transfer'),
    travel: canOpen('employees/travel') || canOpen('employees/staff-report/travel'),
  };
  const metrics: [string, number][] = [];
  if (canSeeEmployees || canSeeOrganization) metrics.push(['Total employees', employees.length]);
  if (canSeeAttendance) metrics.push(['Present (including late)', present]);
  if (canSeeLeave) metrics.push(['On leave', onLeave]);
  if (canSeeAttendance) metrics.push(['Absent', absent]);
  if (canReviewLeave) metrics.push(['Pending leave requests', pending.length]);
  if (reviewerId) metrics.push(['Pending attendance requests', pendingAttendance.length]);
  if (canReviewOvertime) metrics.push(['Pending overtime requests', pendingOvertime]);
  if (canSeeOrganization) metrics.push(['Departments', departments.length]);

  function exportOverview() {
    downloadCsv(`people-hr-overview-${DEMO_DATE}.csv`, [
      ['People HR — Demo overview', DEMO_DATE],
      ['Metric', 'Count'],
      ...metrics,
    ]);
  }

  const announcementsPanel = <section className="panel announcements-panel">
    <div className="panel-header"><h2 className="panel-title">Announcements</h2>{isWorkspaceAdmin && <button className="icon-button" aria-label="Create announcement" onClick={() => setPostOpen(true)}><Plus size={17} /></button>}</div>
    {visibleAnnouncements.length ? <>
      <div className="announcement-list">{announcementPaging.items.map((item, index) => <button className="announcement-row" key={item.id} onClick={() => setAnnouncement(item.id)}>
        <span className={`announcement-icon announcement-icon-${index % 2}`}>{item.category === 'Payroll' ? <Wallet size={18} /> : <Megaphone size={18} />}</span>
        <span><span className="announcement-category">{item.category}<span>· {formatDate(item.date)}</span></span><strong>{item.title}</strong><p>{item.body}</p></span><ChevronRight size={13} />
      </button>)}</div>
      <Pagination {...announcementPaging} />
    </> : <EmptyState title="No announcements" description={isWorkspaceAdmin ? 'Create an announcement to add a team update.' : 'Workspace announcements will appear here.'} />}
  </section>;

  return <div className="overview-page">
    <div className="page-heading overview-heading">
      <h1 className="page-title">{headingDateFormat.format(today)}</h1>
      {metrics.length > 0 && <Button variant="outline" onClick={exportOverview}><ArrowDownToLine size={15} />Export report</Button>}
    </div>

    <div className="overview-top">
      <DashboardCalendar today={today} />
      <div className="overview-top-main grid min-w-0 content-start gap-4">
        <section className="panel" aria-labelledby="overview-shortcuts-title">
          <div className="panel-header">
            <h2 id="overview-shortcuts-title" className="panel-title">Quick Access</h2>
            <Button variant="ghost" size="sm" onClick={() => window.location.reload()}>
              <RotateCw size={14} aria-hidden="true" />Refresh
            </Button>
          </div>
          {(quickLinks.length > 0 || canSeeEmployees) && <div className="overview-shortcuts">
            {quickLinks.map(({ label, path, icon: Icon }) => <Button key={path} asChild variant="outline">
              <a href={`#/${path}`}>
                <span className="overview-shortcut-icon"><Icon size={16} aria-hidden="true" /></span>{label}
              </a>
            </Button>)}
            {canSeeEmployees && <Button variant="outline" onClick={() => setBirthdaysOpen(true)}>
              <span className="overview-shortcut-icon"><Cake size={16} aria-hidden="true" /></span>Birthday List
            </Button>}
          </div>}
        </section>

        {metrics.length > 0 && <div className="stat-grid overview-stats">
          {(canSeeEmployees || canSeeOrganization) && <Stat label="Total employees" value={employees.length} icon={Users} color="green" detail={`${newJoiners} joined this month`} />}
          {canSeeAttendance && <Stat label="Present today" value={present} icon={UserCheck} color="lime" detail={`${attendancePercent}% checked in`} />}
          {canSeeLeave && <Stat label="On leave today" value={onLeave} icon={CalendarDays} color="purple" detail="Approved leave" />}
          {pendingLinks.length > 0 && <Stat label="Pending requests" value={pending.length + pendingAttendance.length + pendingOvertime} icon={Clock3} color="peach"
            detail={pendingLinks.map(item => <a key={item.href} className="stat-action" href={item.href}>{item.label}</a>)} />}
        </div>}

        {canReviewOvertime && <section className="panel">
          <div className="panel-header">
            <div className="flex items-center gap-2.5"><h2 className="panel-title">Overtime approvals</h2><span className="count-pill">{pendingOvertime}</span></div>
            <a className="text-button" href="#/overtime/pending">View all <ArrowUpRight size={14} /></a>
          </div>
        </section>}
        {!hasReviewPanels && announcementsPanel}
      </div>
    </div>

    {personal && <div className="mb-5">{employee
      ? <Suspense fallback={<div className="min-h-40" aria-busy="true" />}><EmployeeDashboard employee={employee} /></Suspense>
      : <section className="panel"><EmptyState title="No employee profile linked" description="Your personal records appear here once your account is linked to an employee." /></section>}</div>}

    {hasReviewPanels && <div className={fullOverview
      ? 'dashboard-columns overview-panels'
      : 'grid items-start gap-5 sm:grid-cols-2'}>
        {canSeeAttendance && <section className="panel attendance-panel">
          <div className="panel-header">
            <h2 className="panel-title">Attendance</h2>
            <button className="text-button" onClick={() => navigate('Attendance')}>View details <ArrowUpRight size={14} /></button>
          </div>
          <div className="attendance-chart-body">
            <Suspense fallback={<div className="h-52" aria-busy="true" />}>
              <AttendanceByStatus counts={{ present, onLeave, absent }} total={snapshot.length} />
            </Suspense>
          </div>
          <div className="attendance-foot"><span>{snapshot.length} {snapshot.length === 1 ? 'employee' : 'employees'}</span><span className="attendance-office">{settings.office}</span></div>
        </section>}

        {canReviewLeave && <section className="panel leave-panel">
          <div className="panel-header">
            <div className="flex items-center gap-2.5"><h2 className="panel-title">Pending leave requests</h2><span className="count-pill">{pending.length}</span></div>
            <a className="text-button" href={`#/${leaveApprovalPath()}`}>View all <ArrowUpRight size={14} /></a>
          </div>
          {pending.length ? <>
            <div className="table-wrap"><table className="data-table dashboard-leave-table">
              <thead><tr><th>Employee</th><th>Leave type</th><th>Duration</th><th className="text-right">Action</th></tr></thead>
              <tbody>{leavePaging.items.map(leave => {
                const index = employees.findIndex(employee => employee.id === leave.employeeId);
                const person = employees[index];
                return <tr key={leave.id}>
                  <td><div className="person-cell"><Avatar name={person?.name ?? 'Employee'} index={index} small /><span><strong className="person-name">{person?.name ?? leave.employeeId}</strong><small className="person-meta">{person?.department}</small></span></div></td>
                  <td><span className={`leave-type-indicator type-${leave.type.split(' ')[0].toLowerCase()}`} />{leave.type}</td>
                  <td><span className="duration-date">{formatDate(leave.from)}{leave.to !== leave.from && ` – ${formatDate(leave.to)}`}</span><small className="person-meta">{leave.days} {leave.days === 1 ? 'day' : 'days'}</small></td>
                  <td><div className="request-actions">
                    <button aria-label={`Review ${person?.name ?? leave.employeeId}'s leave request`} title="View request details"
                      onClick={() => { window.location.hash = `/${leaveApprovalPath(leave.id)}`; }}><FileText size={15} /></button>
                    <button className="approve-icon" aria-label={`Approve ${person?.name ?? leave.employeeId}'s leave request`} title="Approve request"
                      onClick={() => setLeaveReviewError(decideLeave(leave.id, 'Approved') ?? '')}><Check size={15} /></button>
                  </div></td>
                </tr>;
              })}</tbody>
            </table></div>
            <Pagination {...leavePaging} />
          </> : <EmptyState title="No pending leave requests" description="New requests will appear here." />}
        </section>}
        {reviewerId && <PendingAttendancePanel requests={pendingAttendance} employees={employees} />}
        {announcementsPanel}
    </div>}

    {!personal && Object.values(activity).some(Boolean) && <div className="mt-5">
      <Suspense fallback={<div className="min-h-40" aria-busy="true" />}>
        <ManagementDashboardActivity asOf={asOf} visible={activity} />
      </Suspense>
    </div>}
    <Modal open={birthdaysOpen && canSeeEmployees} onOpenChange={setBirthdaysOpen} title="Birthday List"
      description={formatDate(asOf, { month: 'long', year: 'numeric' })}>
      {birthdayPeople.length ? <ul className="max-h-80 overflow-y-auto divide-y divide-line">
        {birthdayPeople.map(person => <li key={person.id} className="flex items-center gap-3 py-3 text-sm">
          <Avatar name={person.name} small />
          <span className="min-w-0 flex-1"><strong className="person-name">{person.name}</strong><small className="person-meta">{person.department}</small></span>
          <time dateTime={person.dateOfBirth?.slice(5)} className="shrink-0 tabular-nums text-muted">
            {person.dateOfBirth && formatDate(person.dateOfBirth, { day: 'numeric', month: 'short' })}
          </time>
        </li>)}
      </ul> : <p className="text-sm text-muted">No birthdays recorded this month.</p>}
    </Modal>

    <Modal open={!!displayedAnnouncement} onOpenChange={value => { if (!value) setAnnouncement(null); }} title={displayedAnnouncement?.title ?? 'Announcement'} description={`${displayedAnnouncement?.category ?? ''} · ${displayedAnnouncement ? formatDate(displayedAnnouncement.date) : ''}`}>
      <div className="announcement-detail"><p>{displayedAnnouncement?.body}</p></div>
    </Modal>
    <LeaveRequestAlert error={leaveReviewError} onClose={() => setLeaveReviewError('')} title="Unable to review leave request" />
    <Modal open={postOpen && isWorkspaceAdmin} onOpenChange={value => { setPostOpen(value); setAnnouncementError(''); }} title="Create announcement" description="Save a team update in this browser.">
      <form className="modal-form" onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const title = String(data.get('title')).trim();
        const body = String(data.get('body')).trim();
        if (!title || !body) { setAnnouncementError('Add a title and message.'); return; }
        addAnnouncement({ title, body, category: String(data.get('category')), date: DEMO_DATE });
        setPostOpen(false);
        setAnnouncementError('');
      }}>
        <label className="field">Title<input name="title" required maxLength={100} className="input" /></label>
        <label className="field">Category<select className="select" name="category"><option>People & culture</option><option>HR update</option><option>Payroll</option></select></label>
        <label className="field">Message<textarea className="input" name="body" required maxLength={1000} rows={4} /></label>
        {announcementError && <p role="alert" className="text-sm text-danger">{announcementError}</p>}
        <div className="modal-actions"><Button type="button" variant="outline" onClick={() => { setPostOpen(false); setAnnouncementError(''); }}>Cancel</Button><Button type="submit">Save announcement</Button></div>
      </form>
    </Modal>
  </div>;
}

function DashboardCalendar({ today }: { today: Date }) {
  const { attendanceHolidays } = useStore();
  const [month, setMonth] = useState(today);
  const monthKey = calendarDay(month).slice(0, 7);
  const holidays = attendanceHolidays.filter(holiday => holiday.date.startsWith(monthKey))
    .sort((left, right) => left.date.localeCompare(right.date));

  return <section className="panel overview-calendar min-w-0" aria-labelledby="overview-calendar-title">
    <div className="panel-header">
      <h2 id="overview-calendar-title" className="panel-title flex items-center gap-2">
        <CalendarDays size={17} className="text-brand" aria-hidden="true" />Calendar
      </h2>
      <Button variant="ghost" size="sm" onClick={() => setMonth(today)} disabled={monthKey === calendarDay(today).slice(0, 7)}>Today</Button>
    </div>
    <Suspense fallback={<div className="h-60" aria-busy="true" />}>
      <Calendar className="mx-auto px-0 py-2 [--cell-size:1.875rem]" today={today}
        month={month} onMonthChange={setMonth} fixedWeeks
        modifiers={{ holiday: holidays.map(holiday => new Date(`${holiday.date}T00:00:00`)) }}
        modifiersClassNames={{ holiday: 'rounded-md bg-brand-light font-semibold text-brand' }} />
    </Suspense>
    <div className="mx-4 mb-4 rounded-lg border border-line bg-background px-3 py-3">
      <h3 className="text-xs font-bold text-ink">Public holidays</h3>
      {holidays.length ? <ul className="mt-2 space-y-2 text-xs">
        {holidays.map(holiday => <li key={holiday.id} className="flex items-start gap-2">
          <time dateTime={holiday.date} className="min-w-[3rem] shrink-0 font-semibold text-brand">{formatDate(holiday.date, { day: 'numeric', month: 'short' })}</time>
          <span className="min-w-0 break-words">{holiday.name}</span>
        </li>)}
      </ul> : <p className="mt-1 text-xs text-ink/70">No holidays this month.</p>}
    </div>
  </section>;
}

function PendingAttendancePanel({ requests, employees }: { requests: AttendanceRequest[]; employees: Employee[] }) {
  const paging = usePagination(requests, requests.map(request => request.id).join(','), 4);
  return <section className="panel pending-attendance-panel">
    <div className="panel-header">
      <div className="flex items-center gap-2.5"><h2 className="panel-title">Pending attendance requests</h2><span className="count-pill">{requests.length}</span></div>
      <a className="text-button" href={`#/${attendanceRequestPath()}`}>View all <ArrowUpRight size={14} /></a>
    </div>
    {requests.length ? <>
      <ul className="attendance-review-list">{paging.items.map(request => {
        const name = employees.find(employee => employee.id === request.employeeId)?.name ?? request.employeeId;
        return <li key={request.id}>
          <a href={`#/${attendanceRequestPath(request.id)}`} aria-label={`Review ${name}'s attendance request`}>
            <Avatar name={name} small />
            <span className="min-w-0"><strong className="person-name">{name}</strong><span className="person-meta">{request.action}</span></span>
            <span className="attendance-review-date">{formatDate(request.date)}<small className="person-meta">{request.time}</small></span>
            <ChevronRight size={15} aria-hidden="true" />
          </a>
        </li>;
      })}</ul>
      <Pagination {...paging} />
    </> : <p className="px-5 pb-5 text-sm text-muted">No attendance requests to review.</p>}
  </section>;
}

function Stat({ label, value, icon: Icon, color, detail }: { label: string; value: number; icon: typeof Users; color: string; detail: React.ReactNode }) {
  return <section className="stat-card">
    <div className="stat-card-top"><span className="stat-label">{label}</span><span className={`stat-icon stat-icon-${color}`}><Icon size={19} strokeWidth={1.8} /></span></div>
    <div className="stat-value">{value}</div>
    <div className="stat-detail">{detail}</div>
  </section>;
}
