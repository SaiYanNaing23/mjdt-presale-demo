import { type AttendanceRecord } from './attendanceRecords';
import type { AttendanceRequest } from './attendanceRequests';
import {
  attendanceDayKey, driverAttendanceRowKey, driverAttendanceShift, validAttendanceTime, validAttendanceWindow, validDriverAttendanceRow,
  type AttendanceDateWindow, type DriverAttendanceImport,
} from './attendanceSetup';
import { attendancePunchWindow, employeeShiftForDate, isCalendarDate, shiftClockMinutes, shiftEndsNextDay,
  type AttendanceShift, type Employee, type LeaveRequest } from './data';

export const allAttendanceDepartments = 'all';
export const dayEndStatuses = ['Pending', 'Approved', 'Returned'] as const;
type DayEndStatus = typeof dayEndStatuses[number];
const sources = ['Recorded attendance', 'Driver Excel', 'Approved correction', 'Approved leave'] as const;
const attendanceStatuses = ['Present', 'Late', 'Absent', 'On leave'] as const;

export type AttendanceDayEndRecord = {
  id: string;
  employeeId: string;
  department: string;
  date: string;
  shiftId: string;
  shift: string;
  checkIn: string;
  checkOut: string;
  hours: number;
  status: DayEndStatus;
  postedByDayEnd?: boolean;
  attendanceStatus: Employee['status'];
  lateMinutes?: number;
  source: typeof sources[number];
  note?: string;
};

export type AttendanceDayEndReview = {
  decision: 'Approved' | 'Returned';
  checkIn: string;
  checkOut: string;
  note: string;
};

export function inAttendanceDayEndScope(
  record: Pick<AttendanceDayEndRecord, 'department' | 'date'>, window: AttendanceDateWindow, department: string,
) {
  return (department === allAttendanceDepartments || record.department === department)
    && record.date >= window.startDate && record.date <= window.endDate;
}

export function restoreAttendanceDayEndRecords(value: unknown): AttendanceDayEndRecord[] {
  if (!Array.isArray(value)) return [];
  const records = new Map<string, AttendanceDayEndRecord>();
  for (const record of value) {
    if (!record || typeof record.employeeId !== 'string' || typeof record.department !== 'string'
      || !isCalendarDate(record.date) || typeof record.shiftId !== 'string' || typeof record.shift !== 'string'
      || (record.id !== attendanceDayKey(record) && record.id !== driverAttendanceRowKey(record))
      || !(record.checkIn === '' || validAttendanceTime(record.checkIn))
      || !(record.checkOut === '' || validAttendanceTime(record.checkOut))
      || !Number.isFinite(record.hours) || record.hours < 0 || !dayEndStatuses.includes(record.status)
      || !sources.includes(record.source) || !attendanceStatuses.includes(record.attendanceStatus)) continue;
    const slot = driverAttendanceRowKey(record);
    const previous = records.get(slot);
    if (!previous || (previous.postedByDayEnd && !record.postedByDayEnd && record.status !== 'Pending')) records.set(slot, record);
  }
  return [...records.values()];
}

type DayEndEvidence = Pick<AttendanceDayEndRecord, 'employeeId' | 'date' | 'checkIn' | 'checkOut' | 'source'>
  & { shiftId?: string; shift?: string; attendanceStatus?: AttendanceDayEndRecord['attendanceStatus'] };

function summarizePunches({ checkIn, checkOut, attendanceStatus }: DayEndEvidence, shift?: AttendanceShift) {
  const punch = attendancePunchWindow(checkIn, checkOut, shift);
  const overnight = shift ? shiftEndsNextDay(shift) : true;
  const minutes = shift && checkIn ? shiftClockMinutes(checkIn) - shiftClockMinutes(shift.startTime) : undefined;
  const lateMinutes = minutes === undefined ? undefined : Math.max(0, overnight && minutes < -720 ? minutes + 1440 : minutes);
  return {
    hours: punch ? Math.round((punch.end - punch.start) / 60 * 100) / 100 : 0,
    attendanceStatus: checkIn || checkOut
      ? lateMinutes ? 'Late' as const : 'Present' as const
      : attendanceStatus === 'On leave' ? 'On leave' as const : 'Absent' as const,
    lateMinutes,
  };
}

function emptyEvidence(employeeId: string, date: string): DayEndEvidence {
  return { employeeId, date, checkIn: '', checkOut: '', source: 'Recorded attendance' };
}

type AttendanceDayEndSources = {
  employees: readonly Employee[];
  shifts: readonly AttendanceShift[];
  attendance: readonly AttendanceRecord[];
  corrections: readonly AttendanceRequest[];
  imports: readonly DriverAttendanceImport[];
  leaves: readonly LeaveRequest[];
};

export function prepareAttendanceDayEnd(
  window: AttendanceDateWindow, department: string, sources: AttendanceDayEndSources,
): AttendanceDayEndRecord[] {
  if (!validAttendanceWindow(window)) return [];
  const employees = new Map(sources.employees
    .filter(employee => department === allAttendanceDepartments || employee.department === department)
    .map(employee => [employee.id, employee]));
  function inScope(employeeId: string, date: string) {
    const employee = employees.get(employeeId);
    if (employee && date >= window.startDate && date <= window.endDate
      && (!employee.joined || date >= employee.joined)
      && (!employee.employmentEndedOn || date <= employee.employmentEndedOn)) return employee;
  }

  const evidence = new Map<string, DayEndEvidence>();
  for (const row of sources.attendance) {
    if (!inScope(row.employeeId, row.date) || row.status === 'Off') continue;
    evidence.set(attendanceDayKey(row), {
      ...emptyEvidence(row.employeeId, row.date),
      checkIn: validAttendanceTime(row.checkIn) ? row.checkIn : '',
      checkOut: validAttendanceTime(row.checkOut) ? row.checkOut : '',
      shiftId: row.shiftId,
      shift: row.shift,
      attendanceStatus: row.status,
    });
  }

  const imported = new Map<string, Map<string, DayEndEvidence>>();
  // The latest batch for a shift replaces that shift's punches only.
  for (const batch of [...sources.imports].reverse()) {
    for (const row of batch.rows) {
      const employee = inScope(row.employeeId, row.date);
      if (!employee || !validDriverAttendanceRow(row)) continue;
      const day = attendanceDayKey(row);
      const shifts = imported.get(day) ?? new Map<string, DayEndEvidence>();
      const shiftId = driverAttendanceShift(row, employee, sources.shifts);
      shifts.set(shiftId, { ...row, shiftId, source: 'Driver Excel' });
      imported.set(day, shifts);
    }
  }
  for (const [day, slots] of imported) {
    // Uploaded records replace the generated demo record for that staff member and day.
    // Old uploads with no resolvable shift are used only if there is no named shift.
    if (slots.size > 1) slots.delete('');
    evidence.delete(day);
  }

  // Correction requests are stored newest first. Apply a correction to its own shift.
  for (const correction of [...sources.corrections].reverse()) {
    if (correction.status !== 'Approved' || !inScope(correction.employeeId, correction.date)
      || !validAttendanceTime(correction.time)) continue;
    const id = attendanceDayKey(correction);
    const importSlots = imported.get(id);
    const field = correction.action === 'Check-in' ? 'checkIn' : 'checkOut';
    if (importSlots) {
      const shiftId = correction.shift || (importSlots.size === 1 ? importSlots.keys().next().value : undefined);
      const row = shiftId === undefined ? undefined : importSlots.get(shiftId);
      if (row && shiftId !== undefined) importSlots.set(shiftId, { ...row, [field]: correction.time, source: 'Approved correction' });
      continue;
    }
    const row = evidence.get(id) ?? emptyEvidence(correction.employeeId, correction.date);
    evidence.set(id, { ...row, [field]: correction.time, shiftId: correction.shift || row.shiftId, source: 'Approved correction' });
  }
  for (const leave of sources.leaves) {
    if (leave.status !== 'Approved' || leave.period !== 'Full day' || !employees.has(leave.employeeId)) continue;
    const first = leave.from > window.startDate ? leave.from : window.startDate;
    const last = leave.to < window.endDate ? leave.to : window.endDate;
    if (!isCalendarDate(first) || !isCalendarDate(last) || first > last) continue;
    const day = new Date(`${first}T00:00:00Z`);
    for (let date = first; date <= last; day.setUTCDate(day.getUTCDate() + 1), date = day.toISOString().slice(0, 10)) {
      if (!inScope(leave.employeeId, date)) continue;
      const id = attendanceDayKey({ employeeId: leave.employeeId, date });
      if (imported.has(id)) continue;
      const row = evidence.get(id) ?? emptyEvidence(leave.employeeId, date);
      if (!row.checkIn && !row.checkOut) {
        evidence.set(id, { ...row, source: 'Approved leave', attendanceStatus: 'On leave' });
      }
    }
  }

  for (const slots of imported.values()) {
    for (const row of slots.values()) evidence.set(driverAttendanceRowKey(row), row);
  }

  const shifts = new Map(sources.shifts.map(shift => [shift.id, shift]));
  return [...evidence].flatMap(([id, row]): AttendanceDayEndRecord[] => {
    const employee = employees.get(row.employeeId);
    if (!employee) return [];
    const recordedShift = row.shift && [...shifts.values()].find(shift => shift.name === row.shift);
    const importedOrCorrectedShift = row.shiftId && shifts.has(row.shiftId) ? row.shiftId : '';
    const resolvedShift = imported.has(attendanceDayKey(row)) ? row.shiftId : importedOrCorrectedShift;
    const shiftId = resolvedShift || (recordedShift && recordedShift.id) || employeeShiftForDate(employee, row.date, sources.shifts);
    const shift = shifts.get(shiftId);
    return [{
      ...row, ...summarizePunches(row, shift), id, department: employee.department,
      shiftId, shift: shift?.name || row.shift || shiftId || 'Unassigned', status: 'Pending',
    }];
  });
}

export function publishAttendanceDayEndRecords(previous: readonly AttendanceDayEndRecord[], prepared: readonly AttendanceDayEndRecord[]) {
  const bySlot = new Map(previous.map(record => [driverAttendanceRowKey(record), record]));
  const byId = new Map(previous.map(record => [record.id, record]));
  const reviewed = (record: AttendanceDayEndRecord) => record.status !== 'Pending' && !record.postedByDayEnd;
  const posted = prepared.flatMap(record => {
    const existing = bySlot.get(driverAttendanceRowKey(record)) ?? byId.get(record.id);
    if (existing && reviewed(existing)) return [];
    return [{ ...record, id: existing?.id ?? record.id, status: 'Approved' as const, postedByDayEnd: true }];
  });
  const replaced = new Set(posted.map(record => record.id));
  const processedDays = new Set(posted.map(attendanceDayKey));
  const records = [...posted, ...previous.filter(record => !replaced.has(record.id)
    && (!processedDays.has(attendanceDayKey(record)) || reviewed(record)))];
  return { records, count: posted.length };
}

export function reviewAttendanceDayEndRecord(
  record: AttendanceDayEndRecord, review: AttendanceDayEndReview, shift?: AttendanceShift,
): AttendanceDayEndRecord | string {
  if (record.status === 'Approved') return 'This attendance entry has already been approved.';
  const note = review.note.trim();
  if (note.length > 1000) return 'Keep the review note under 1,000 characters.';
  if (review.decision === 'Returned') {
    return note ? { ...record, status: 'Returned', note } : 'Enter a reason for returning this entry.';
  }
  const { checkIn, checkOut } = review;
  const recordedAbsence = record.attendanceStatus === 'Absent' || record.attendanceStatus === 'On leave';
  if (!(recordedAbsence && !checkIn && !checkOut)) {
    if (!validAttendanceTime(checkIn) || !validAttendanceTime(checkOut)) {
      return 'Enter a valid check-in and check-out before approving.';
    }
    if (!attendancePunchWindow(checkIn, checkOut, shift)) return 'Check-out must be after check-in for this shift.';
  }
  const row = { ...record, checkIn, checkOut };
  return { ...row, ...summarizePunches(row, shift), status: 'Approved', note: note || undefined };
}
