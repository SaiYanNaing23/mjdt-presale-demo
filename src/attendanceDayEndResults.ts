import type { AttendanceRecord } from './attendanceRecords';
import { attendanceReportException } from './attendanceReportExceptions';
import { validAttendanceTime, type AttendanceRule } from './attendanceSetup';
import { attendancePunchWindow, scheduledShiftMinutes, shiftClockMinutes, shiftEndsNextDay, type AttendanceShift } from './data';

export const dayEndResultCategories = [
  'Normal Staff', 'Absent Staff', 'Off Staff', 'Leave Staff', 'LateArrival', 'Early Departure',
  'Early In/Late Out', 'Late In/Early Out', 'Half Day Absent', 'Full Day Absent',
  'Incomplete (Arrival/Departure is missing)',
] as const;

export type DayEndResultCategory = typeof dayEndResultCategories[number];
type ResultEvidence = Pick<AttendanceRecord, 'checkIn' | 'checkOut' | 'status' | 'lateMinutes'>;

export function classifyAttendanceDayEndResult(record: ResultEvidence, shift?: AttendanceShift, rule?: AttendanceRule): DayEndResultCategory {
  if (record.status === 'Off') return 'Off Staff';
  if (record.status === 'On leave') return 'Leave Staff';
  const { checkIn, checkOut } = record;
  if (!validAttendanceTime(checkIn) && !validAttendanceTime(checkOut)) return 'Absent Staff';
  const punches = attendancePunchWindow(checkIn, checkOut, shift);
  if (!punches) return 'Incomplete (Arrival/Departure is missing)';

  const { late, early } = attendanceReportException(record, shift, rule);
  if (shift) {
    const start = shiftClockMinutes(shift.startTime);
    const end = start + scheduledShiftMinutes(shift);
    const nextDay = shiftEndsNextDay(shift);
    const dayMinutes = 24 * 60;
    const arrivalTime = (clock: number) => clock + (nextDay && clock - start < -dayMinutes / 2 ? dayMinutes : 0);
    const arrival = arrivalTime(punches.start);
    const departure = punches.end + arrival - punches.start;
    const departureTime = (clock: number) => clock + (nextDay && (clock < start || (shift.fullDay && clock === start)) ? dayMinutes : 0);
    // An empty or zero-valued threshold is inactive in the demo. Classifications remain presentation-only.
    function outsideAbsenceThresholds(after?: string, before?: string) {
      return (validAttendanceTime(after) && after !== '00:00' && arrival > arrivalTime(shiftClockMinutes(after)))
        || (validAttendanceTime(before) && before !== '00:00' && departure < departureTime(shiftClockMinutes(before)));
    }
    if (outsideAbsenceThresholds(rule?.fullDayAbsentAfter, rule?.fullDayAbsentBefore)) return 'Full Day Absent';
    if (outsideAbsenceThresholds(rule?.halfDayAbsentAfter, rule?.halfDayAbsentBefore)) return 'Half Day Absent';
    if (arrival < start && departure > end) return 'Early In/Late Out';
  }

  if (late && early) return 'Late In/Early Out';
  if (late) return 'LateArrival';
  if (early) return 'Early Departure';
  return 'Normal Staff';
}
