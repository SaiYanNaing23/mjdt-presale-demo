import { employeeShiftForDate, isCalendarDate, type AttendanceShift, type Employee } from './data';

export type AttendanceDateWindow = { startDate: string; endDate: string };
type Recorded<T> = T & { id: string; createdAt: string; updatedAt?: string };

export type AttendancePeriod = Recorded<AttendanceDateWindow>;
export type LeaveEntitlementDraft = AttendanceDateWindow & { employeeId: string; leaveTypeId: string; entitlementDays?: number };
export type LeaveEntitlement = Recorded<LeaveEntitlementDraft>;

export const attendanceRuleFields = [
  { name: 'lateArrivalAfter', label: 'Late Arrival After' },
  { name: 'earlyDepartureBefore', label: 'Early Departure Before' },
  { name: 'halfDayAbsentAfter', label: 'Half Day Absent After' },
  { name: 'halfDayAbsentBefore', label: 'Half Day Absent Before' },
  { name: 'fullDayAbsentAfter', label: 'Full Day Absent After' },
  { name: 'fullDayAbsentBefore', label: 'Full Day Absent Before' },
] as const;
export type AttendanceRuleDraft = { shiftId: string } & Record<typeof attendanceRuleFields[number]['name'], string>;
export type AttendanceRule = Recorded<AttendanceRuleDraft>;

export type DriverAttendanceRow = { employeeId: string; date: string; checkIn: string; checkOut: string; shiftId?: string };
export type DriverAttendanceImport = { id: string; filename: string; createdAt: string; rows: DriverAttendanceRow[] };
export const driverAttendanceRowLimit = 1000;

export type AttendanceSetup = {
  periods: AttendancePeriod[];
  periodWindow?: AttendanceDateWindow;
  rules: AttendanceRule[];
  leaveEntitlements: LeaveEntitlement[];
  driverImports: DriverAttendanceImport[];
};

export const emptyAttendanceSetup: AttendanceSetup = { periods: [], rules: [], leaveEntitlements: [], driverImports: [] };

export function validAttendanceWindow(window: AttendanceDateWindow) {
  return isCalendarDate(window.startDate) && isCalendarDate(window.endDate) && window.startDate <= window.endDate;
}

export function validLeaveEntitlementDays(days: number | undefined) {
  return days === undefined || (Number.isFinite(days) && days >= 0);
}

export function attendanceMonthWindows(window: AttendanceDateWindow): AttendanceDateWindow[] {
  if (!validAttendanceWindow(window) || window.startDate === window.endDate) return [];
  const cutoffDay = Number(window.endDate.slice(8));
  const month = new Date(`${window.startDate}T00:00:00Z`);
  month.setUTCDate(1);
  const windows: AttendanceDateWindow[] = [];
  let startDate = window.startDate;

  while (startDate <= window.endDate) {
    const lastOfMonth = new Date(month);
    lastOfMonth.setUTCMonth(month.getUTCMonth() + 1, 0);
    const cutoffDate = new Date(month);
    cutoffDate.setUTCDate(Math.min(cutoffDay, lastOfMonth.getUTCDate()));
    const cutoff = cutoffDate.toISOString().slice(0, 10);
    if (cutoff >= startDate) {
      const endDate = cutoff < window.endDate ? cutoff : window.endDate;
      windows.push({ startDate, endDate });
      if (endDate === window.endDate) break;
      cutoffDate.setUTCDate(cutoffDate.getUTCDate() + 1);
      startDate = cutoffDate.toISOString().slice(0, 10);
    }
    month.setUTCMonth(month.getUTCMonth() + 1);
  }
  return windows;
}

export function validAttendanceTime(value: unknown): value is string {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function validAttendanceRule(rule: AttendanceRuleDraft) {
  const thresholds = attendanceRuleFields.map(field => rule[field.name]).filter(value => value !== '');
  return thresholds.length > 0 && thresholds.every(validAttendanceTime);
}

export function isDriver(employee: Pick<Employee, 'role'>) {
  return /\bdriver\b/i.test(employee.role);
}

export function validDriverAttendanceRow(row: DriverAttendanceRow) {
  return typeof row.employeeId === 'string' && Boolean(row.employeeId.trim()) && isCalendarDate(row.date)
    && (row.shiftId === undefined || (typeof row.shiftId === 'string' && Boolean(row.shiftId.trim())))
    && validAttendanceTime(row.checkIn) && validAttendanceTime(row.checkOut);
}

export function attendanceDayKey(row: Pick<DriverAttendanceRow, 'employeeId' | 'date'>) {
  return `${row.employeeId}:${row.date}`;
}

export function driverAttendanceRowKey(row: Pick<DriverAttendanceRow, 'employeeId' | 'date' | 'shiftId'>) {
  return row.shiftId ? `${attendanceDayKey(row)}:${encodeURIComponent(row.shiftId)}` : attendanceDayKey(row);
}

export function driverAttendanceShift(row: DriverAttendanceRow, employee: Employee, shifts: readonly AttendanceShift[]) {
  return row.shiftId || employeeShiftForDate(employee, row.date, shifts);
}

export function restoreAttendanceSetup(value: unknown): AttendanceSetup {
  if (!value || typeof value !== 'object') return emptyAttendanceSetup;
  const saved = value as Partial<AttendanceSetup>;
  const recorded = (record: Recorded<object>) => record && typeof record.id === 'string' && typeof record.createdAt === 'string';
  return {
    periods: Array.isArray(saved.periods) ? saved.periods.filter(period => recorded(period) && validAttendanceWindow(period)) : [],
    periodWindow: saved.periodWindow && validAttendanceWindow(saved.periodWindow) ? saved.periodWindow : undefined,
    rules: Array.isArray(saved.rules) ? saved.rules.filter(rule => recorded(rule)
      && typeof rule.shiftId === 'string' && validAttendanceRule(rule)) : [],
    leaveEntitlements: Array.isArray(saved.leaveEntitlements) ? saved.leaveEntitlements.filter(record => recorded(record)
      && typeof record.employeeId === 'string' && typeof record.leaveTypeId === 'string' && validAttendanceWindow(record)
      && validLeaveEntitlementDays(record.entitlementDays)) : [],
    driverImports: Array.isArray(saved.driverImports) ? saved.driverImports.filter(batch => recorded(batch)
      && typeof batch.filename === 'string' && Array.isArray(batch.rows) && batch.rows.length > 0
      && batch.rows.length <= driverAttendanceRowLimit && batch.rows.every(row => row && validDriverAttendanceRow(row))) : [],
  };
}
