import type { AttendanceRecord } from './attendanceRecords';
import { validAttendanceTime, type AttendanceRule } from './attendanceSetup';
import { attendancePunchWindow, shiftClockMinutes, shiftEndsNextDay, type AttendanceShift } from './data';

export function attendanceReportException(record: Pick<AttendanceRecord, 'checkIn' | 'checkOut' | 'status' | 'lateMinutes'>,
  shift?: AttendanceShift, rule?: AttendanceRule) {
  const { checkIn, checkOut } = record;
  const hasArrival = validAttendanceTime(checkIn);
  const hasDeparture = validAttendanceTime(checkOut);
  const missingPunch = record.status !== 'Off' && hasArrival !== hasDeparture
    ? hasArrival ? 'Check-out' : 'Check-in'
    : undefined;
  if (record.status === 'Off' || !shift) return { missingPunch, late: hasArrival && record.status !== 'Off' ? record.lateMinutes ?? 0 : 0, early: 0 };
  const start = shiftClockMinutes(shift.startTime);
  const overnight = shiftEndsNextDay(shift);
  const relativeTime = (time: string) => {
    const delta = shiftClockMinutes(time) - start;
    return overnight && delta < -720 ? delta + 1440 : delta;
  };
  const late = !hasArrival ? 0 : rule?.lateArrivalAfter
    ? Math.max(0, relativeTime(checkIn) - relativeTime(rule.lateArrivalAfter)) : record.lateMinutes ?? 0;
  const departureTime = (time: string) => {
    const clock = shiftClockMinutes(time);
    return clock + (overnight && (clock < start || (shift.fullDay && clock === start)) ? 1440 : 0);
  };
  const departure = shift.fullDay ? attendancePunchWindow(checkIn, checkOut, shift)?.end
    : hasDeparture ? departureTime(checkOut) : undefined;
  const early = departure === undefined ? 0 : Math.max(0, departureTime(rule?.earlyDepartureBefore || shift.endTime) - departure);
  return { missingPunch, late, early };
}
