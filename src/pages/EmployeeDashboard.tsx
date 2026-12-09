import { ArrowUpRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { getAttendanceRecords } from '../attendanceRecords';
import { Pagination, usePagination } from '../components/pagination';
import { Avatar, Badge, Button } from '../components/ui';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import {
  DEMO_DATE, employeeShiftWeek, formatDate, formatShiftHours, isCalendarDate, shiftWeekdays, statusTone, type Employee,
} from '../data';
import { getLeaveBalance, getLeaveTypeSetup } from '../leavePolicy';
import { canAccessWorkspacePath, employeeProfilePath } from '../navigation';
import { useStore } from '../store';

const dateFormat = { day: '2-digit', month: 'short', year: 'numeric' } as const;
const dateLabel = (date: string) => formatDate(date, dateFormat);
const leaveYear = Number(DEMO_DATE.slice(0, 4));

type RecordRow = { key: string; cells: ReactNode[] };
type RecordsTab = { id: string; label: string; columns: string[]; rows: RecordRow[] };

function serviceLength(joined: string) {
  if (!isCalendarDate(joined)) return 'Joining date pending';
  if (joined > DEMO_DATE) return 'Employment starts later';
  const [year, month, day] = DEMO_DATE.split('-').map(Number);
  const [joinedYear, joinedMonth, joinedDay] = joined.split('-').map(Number);
  const months = (year - joinedYear) * 12 + month - joinedMonth - Number(day < joinedDay);
  const years = Math.floor(months / 12);
  const remainder = months % 12;
  return `${years} ${years === 1 ? 'year' : 'years'}, ${remainder} ${remainder === 1 ? 'month' : 'months'}`;
}

function clockTime(value: string | undefined, fallback: string) {
  return value && value !== '—' ? value : fallback;
}

function PersonalFields({ fields }: { fields: readonly (readonly [string, ReactNode])[] }) {
  return <dl className="grid grid-cols-2 gap-x-3 gap-y-4 px-4 pb-5 sm:px-5">
    {fields.map(([label, value]) => <div key={label} className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 break-words text-sm font-semibold text-ink">{value}</dd>
    </div>)}
  </dl>;
}

function PersonalRecords({ tab }: { tab: RecordsTab }) {
  const paging = usePagination(tab.rows, tab.id, 6);
  if (!paging.total) return <p className="px-4 py-5 text-sm text-muted sm:px-5">No records to display.</p>;
  return <>
    <div className="table-wrap" role="region" aria-label={`${tab.label} table`} tabIndex={0}>
      <table className="data-table" aria-label={tab.label}>
        <thead><tr>{tab.columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
        <tbody>{paging.items.map(row => <tr key={row.key}>
          {row.cells.map((value, index) => <td key={tab.columns[index]}>{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    <Pagination {...paging} />
  </>;
}

export default function EmployeeDashboard({ employee }: { employee: Employee }) {
  const { attendanceShifts, attendanceRequests, attendanceDayEndRecords, leaves, leaveTypes, overtime,
    currentRole, isWorkspaceAdmin } = useStore();
  const canOpen = (path: string) => canAccessWorkspacePath(path, currentRole, isWorkspaceAdmin, employee.id);
  const canSeeAttendance = canOpen('attendance');
  const canSeeHistory = canOpen('attendance/records');
  const canSeeShift = canOpen('attendance/shifts');
  const ownAttendance = canSeeAttendance || canSeeHistory
    ? getAttendanceRecords([employee], attendanceShifts, attendanceRequests, attendanceDayEndRecords)
      .filter(record => record.employeeId === employee.id).sort((left, right) => right.date.localeCompare(left.date))
    : [];
  const snapshot = ownAttendance.find(record => record.date === DEMO_DATE);
  const schedule = canSeeShift ? employeeShiftWeek(employee, attendanceShifts) : undefined;
  const ownLeaves = leaves.filter(leave => leave.employeeId === employee.id);
  const tabs: RecordsTab[] = [];

  if (canOpen('leave/reports')) tabs.push({
    id: 'leave-balance', label: 'Leave balance', columns: ['Leave type', 'Annual allowance', 'Approved', 'Pending', 'Available'],
    rows: leaveTypes.map(type => {
      const balance = getLeaveBalance(employee, type, leaveYear, ownLeaves, undefined, DEMO_DATE);
      return { key: type.id, cells: [getLeaveTypeSetup(type).description, balance.allowance ?? 'Unlimited',
        balance.approved, balance.pending, balance.available ?? 'Unlimited'] };
    }),
  });
  if (canOpen('leave')) tabs.push({
    id: 'leave-history', label: 'Leave taken', columns: ['Leave type', 'From date', 'To date', 'Days', 'Status'],
    rows: [...ownLeaves].sort((left, right) => right.from.localeCompare(left.from)).map(leave => ({
      key: leave.id, cells: [leave.type, dateLabel(leave.from), dateLabel(leave.to), leave.days.toFixed(2),
        <Badge tone={statusTone(leave.status)}>{leave.status}</Badge>],
    })),
  });
  if (canSeeHistory) tabs.push({
    id: 'attendance', label: 'Attendance', columns: ['Date', 'Shift', 'Arrival time', 'Departure time', 'Status'],
    rows: ownAttendance.map(record => ({ key: record.date, cells: [dateLabel(record.date), clockTime(record.shift, 'Unassigned'),
      clockTime(record.checkIn, 'No check-in'), clockTime(record.checkOut, 'No check-out'),
      <Badge tone={statusTone(record.status)}>{record.status}</Badge>] })),
  });
  if (canOpen('overtime')) tabs.push({
    id: 'overtime', label: 'Overtime', columns: ['Date', 'Planned hours', 'Recorded hours', 'Status'],
    rows: overtime.filter(request => request.employeeId === employee.id).sort((left, right) => right.date.localeCompare(left.date))
      .map(request => ({ key: request.id, cells: [dateLabel(request.date), request.planned, request.actual,
        <Badge tone={statusTone(request.status)}>{request.status}</Badge>] })),
  });

  return <section className="grid min-w-0 gap-4" aria-label="Employee dashboard">
    <div className={schedule || canSeeAttendance ? 'grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]' : undefined}>
      <section className="panel min-w-0" aria-labelledby="employee-dashboard-profile">
        <div className="panel-header flex-wrap">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={employee.name} photo={employee.photo} />
            <div className="min-w-0">
              <h2 id="employee-dashboard-profile" className="panel-title">My profile</h2>
              <p className="mt-1 break-words text-sm font-semibold text-ink">{employee.name}</p>
            </div>
          </div>
          {canOpen('employees') && <Button asChild size="sm" variant="outline">
            <a href={`#/${employeeProfilePath(employee.id)}`}>View profile <ArrowUpRight size={14} aria-hidden="true" /></a>
          </Button>}
        </div>
        <PersonalFields fields={[
          ['Staff No', employee.staffNo || employee.id], ['Position', employee.role],
          ['Department', employee.department], ['Length of service', serviceLength(employee.joined)],
        ]} />
      </section>
      {(schedule || canSeeAttendance) && <section className="panel min-w-0" aria-labelledby="employee-dashboard-shift">
        <div className="panel-header flex-wrap">
          <h2 id="employee-dashboard-shift" className="panel-title">My shift</h2>
          {canSeeAttendance && <span className="text-xs text-muted">{dateLabel(DEMO_DATE)}</span>}
        </div>
        {canSeeAttendance && <PersonalFields fields={[
          ['Scheduled shift', clockTime(snapshot?.shift, 'Unassigned')], ['Attendance status', snapshot?.status || 'No attendance recorded'],
          ['Arrival time', clockTime(snapshot?.checkIn, 'No check-in')], ['Departure time', clockTime(snapshot?.checkOut, 'No check-out')],
        ]} />}
        {schedule && <ul className="grid grid-cols-2 gap-2 px-4 pb-5 min-[420px]:grid-cols-4 sm:px-5 xl:grid-cols-7" aria-label="Weekly shift schedule">
          {shiftWeekdays.map(day => {
            const shift = attendanceShifts.find(item => item.id === schedule[day]);
            return <li key={day} className="min-w-0 rounded-lg border border-line bg-background px-2 py-2 text-xs">
              <p className="font-semibold text-muted" title={day}>{day.slice(0, 3)}</p>
              <p className="mt-1 break-words font-semibold text-ink">{shift?.name ?? (schedule[day] ? 'Unassigned' : 'Off')}</p>
              {shift && <p className="mt-1 break-words text-muted">{formatShiftHours(shift)}</p>}
            </li>;
          })}
        </ul>}
      </section>}
    </div>
    {tabs.length > 0 && <section className="panel min-w-0" aria-labelledby="employee-dashboard-records">
      <div className="panel-header flex-wrap">
        <h2 id="employee-dashboard-records" className="panel-title">My records</h2>
      </div>
      <Tabs defaultValue={tabs[0].id} key={tabs.map(tab => tab.id).join(':')}>
        <TabsList aria-label="Personal records" className="mx-4 mb-2 h-auto max-w-[calc(100%-2rem)] flex-wrap justify-start gap-1 sm:mx-5">
          {tabs.map(tab => <TabsTrigger key={tab.id} value={tab.id}>{tab.label}</TabsTrigger>)}
        </TabsList>
        {tabs.map(tab => <TabsContent key={tab.id} value={tab.id}>
          {tab.id === 'leave-balance' && <p className="px-4 pb-3 text-xs text-muted sm:px-5">{leaveYear} allowance year</p>}
          <PersonalRecords tab={tab} />
        </TabsContent>)}
      </Tabs>
    </section>}
  </section>;
}
