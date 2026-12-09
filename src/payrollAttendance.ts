import { employeeShiftForDate, type AttendanceShift, type Employee, type LeaveRequest } from './data';
import type { AttendanceRecord } from './attendanceRecords';
import { leaveDaysInRange } from './leavePolicy';

export function payrollAttendanceDays(attendance: readonly AttendanceRecord[]) {
  return new Set(attendance.filter(record => record.status === 'Present' || record.status === 'Late')
    .map(record => record.date)).size;
}

export function payrollAttendanceForPeriod({ employee, attendance, leave, shifts, holidays, from, to }: {
  employee: Employee;
  attendance: readonly AttendanceRecord[];
  leave: readonly LeaveRequest[];
  shifts: readonly AttendanceShift[];
  holidays: ReadonlySet<string>;
  from: string;
  to: string;
}) {
  const lateRecords = attendance.filter(record => record.status === 'Late');
  const chargeableLates = lateRecords.filter(record => !holidays.has(record.date)
    && !leave.some(request => request.period !== 'Afternoon' && request.from <= record.date && request.to >= record.date));
  // The demo's attendance deduction is daily. Use the greatest observed late interval on a day with several shifts.
  const lateByDay = new Map<string, number>();
  for (const record of chargeableLates) lateByDay.set(record.date, Math.max(lateByDay.get(record.date) ?? 0, record.lateMinutes ?? 0));
  const lateMinutes = !attendance.length || chargeableLates.some(record => record.lateMinutes === undefined)
    ? null : [...lateByDay.values()].reduce((sum, minutes) => sum + minutes, 0);

  let approvedLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let unpaidLeaveWorkDays = 0;
  for (const request of leave) {
    const days = leaveDaysInRange(request, from, to);
    approvedLeaveDays += days;
    if (request.leaveTypeId !== 'unpaid-leave' && request.type.trim().toLowerCase() !== 'unpaid leave') continue;
    unpaidLeaveDays += days;
    const start = [from, request.from, employee.joined].sort().at(-1)!;
    const end = request.to < to ? request.to : to;
    for (let timestamp = Date.parse(start); timestamp <= Date.parse(end); timestamp += 86_400_000) {
      const date = new Date(timestamp).toISOString().slice(0, 10);
      if (!holidays.has(date) && employeeShiftForDate(employee, date, shifts)) {
        unpaidLeaveWorkDays += request.from === request.to && request.days === 0.5 ? 0.5 : 1;
      }
    }
  }

  return { lateArrivals: attendance.length ? new Set(lateRecords.map(record => record.date)).size : null,
    lateMinutes, approvedLeaveDays, unpaidLeaveDays, unpaidLeaveWorkDays };
}

export function payrollAbsenceDeduction(units: number | null, rate: number | null) {
  if (units === null || units <= 0) return undefined;
  return rate === null ? null : Math.round(units * rate);
}
