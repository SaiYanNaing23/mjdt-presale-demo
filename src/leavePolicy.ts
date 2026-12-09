import { getAttendanceRecords } from './attendanceRecords';
import type { AttendanceDayEndRecord } from './attendanceDayEnd';
import type { LeaveCertificate } from './leaveCertificate';
import {
  attendancePunchWindow, DEFAULT_CARRYOVER_EXPIRY, employmentStatuses, initialLeaveRules, initialLeaveTypes, isCalendarDate, shiftClockMinutes,
  type AttendanceShift, type Employee, type EmploymentStatus, type LeaveRequest, type LeaveRules, type LeaveTypePolicy, type LeaveTypeSetup,
} from './data';
import { readEmployeeRecordDate } from './lib/employee-record-date';

export {
  DEFAULT_CARRYOVER_EXPIRY, employmentStatuses, initialLeaveRules, initialLeaveTypes,
  type EmploymentStatus, type LeaveRules, type LeaveTypePolicy,
};

export const leavePeriods = ['Full day', 'Morning', 'Afternoon'] as const;
export type LeavePeriod = (typeof leavePeriods)[number];
export type LeaveRequestDraft = {
  employeeId: string;
  leaveTypeId: string;
  from: string;
  to: string;
  period: LeavePeriod;
  handoverId: string;
  reason: string;
  certificate?: LeaveCertificate | null;
};
export type LeaveHandoverAssignment = Pick<LeaveRequest, 'id' | 'employeeId' | 'from' | 'to' | 'period' | 'status' | 'handoverRemark'> & {
  employeeName: string;
};

const dayMilliseconds = 86_400_000;
const officeClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Yangon', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function isTime(value: unknown): value is string {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function isLeaveDays(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && Number.isSafeInteger(value * 2);
}

function isCarryoverExpiry(value: unknown): value is string {
  return typeof value === 'string' && isCalendarDate(`2001-${value}`);
}

export function validateLeaveTypeLimits({ annualDays, carryoverDays, carryoverExpiresOn }: Omit<LeaveTypePolicy, 'id' | 'name'>) {
  for (const status of employmentStatuses) {
    const days = annualDays?.[status];
    if (days !== null && !isLeaveDays(days)) return `${status} annual days must be blank or a nonnegative number in half-day increments.`;
  }
  if (!isLeaveDays(carryoverDays)) return 'Enter a nonnegative carryover limit in half-day increments.';
  if (carryoverExpiresOn !== undefined && !isCarryoverExpiry(carryoverExpiresOn)) {
    return 'Choose a carryover expiry date that occurs every year.';
  }
  return null;
}

export function prepareLeaveTypeSetup(setup: LeaveTypeSetup): LeaveTypeSetup | string {
  if (typeof setup?.code !== 'string' || !setup.code.trim() || setup.code.trim().length > 100) return 'Enter a Leave Type Code up to 100 characters.';
  if (typeof setup.description !== 'string' || !setup.description.trim() || setup.description.trim().length > 100) {
    return 'Enter a Leave Type Description up to 100 characters.';
  }
  if (setup.maxDays !== null && !isLeaveDays(setup.maxDays)) return 'Enter valid Max Allow Day(s).';
  if (!isLeaveDays(setup.monthlyLimit)) return 'Enter a valid Not Exceed value.';
  if ([setup.entitlementDays, setup.deductDays].some(value => value !== null && !isLeaveDays(value))) {
    return 'Enter valid entitlement and deduction days.';
  }
  if ([setup.entitlementMonths, setup.validYear].some(value => value !== null && (!Number.isSafeInteger(value) || value < 0))) {
    return 'Enter a valid number of entitlement months and a valid year.';
  }
  if (![setup.entitled, setup.allowsHalfDay, setup.carryToNextYear, setup.paid].every(value => typeof value === 'boolean')
    || !['Both', 'M', 'F'].includes(setup.gender)) return 'Select valid leave type options.';
  return {
    ...setup, code: setup.code.normalize('NFC').trim(), description: setup.description.normalize('NFC').trim(),
    entitlementMonths: setup.entitled ? setup.entitlementMonths : 0,
    entitlementDays: setup.entitled ? setup.entitlementDays : 0,
    validYear: setup.carryToNextYear ? setup.validYear : null,
  };
}

export function getLeaveTypeSetup(type: LeaveTypePolicy): LeaveTypeSetup {
  if (type.setup) return type.setup;
  return initialLeaveTypes.find(seed => seed.id === type.id && seed.name === type.name)?.setup ?? {
    code: type.name, description: type.name, maxDays: type.annualDays.Permanent, entitled: true,
    entitlementMonths: 0, entitlementDays: null, deductDays: null, allowsHalfDay: true, gender: 'Both',
    monthlyLimit: 0, carryToNextYear: type.carryoverDays > 0, validYear: null, paid: false,
  };
}

export function validateLeaveRules(rules: LeaveRules) {
  if (!isTime(rules.morningCutoff) || !isTime(rules.earlyDepartureCutoff)) return 'Enter valid cutoff times.';
  if (typeof rules.enforceMorningCutoff !== 'boolean' || typeof rules.requireAfternoonFingerprint !== 'boolean'
    || typeof rules.requireFullDayForEarlyDeparture !== 'boolean') return 'Select valid half-day rule options.';
  return null;
}

function leaveTypeNameKey(name: string) {
  return name.normalize('NFC').trim().toLowerCase();
}

export function restoreLeaveTypes(types: unknown): LeaveTypePolicy[] {
  if (!Array.isArray(types)) return initialLeaveTypes;
  const ids = new Set<string>();
  const names = new Set<string>();
  return types.flatMap(type => {
    if (!type || typeof type.id !== 'string' || !type.id || typeof type.name !== 'string') return [];
    const expiry = isCarryoverExpiry(type.carryoverExpiresOn) ? type.carryoverExpiresOn : DEFAULT_CARRYOVER_EXPIRY;
    const setup = type.setup && prepareLeaveTypeSetup(type.setup);
    const restored: LeaveTypePolicy = {
      ...type, carryoverExpiresOn: expiry, setup: setup && typeof setup !== 'string' ? setup : undefined,
      createdAt: readEmployeeRecordDate(type.createdAt), updatedAt: readEmployeeRecordDate(type.updatedAt),
    };
    const name = leaveTypeNameKey(type.name);
    if (!name || ids.has(type.id) || names.has(name) || validateLeaveTypeLimits(restored)) return [];
    ids.add(type.id);
    names.add(name);
    return [{ ...restored, setup: getLeaveTypeSetup(restored) }];
  });
}

export function restoreLeaveRules(rules: unknown): LeaveRules {
  if (!rules || typeof rules !== 'object') return initialLeaveRules;
  const restored = { ...initialLeaveRules, ...rules };
  return validateLeaveRules(restored) ? initialLeaveRules : restored;
}

export function getEmploymentStatus(employee: Pick<Employee, 'employmentStatus'>): EmploymentStatus {
  const status = employee.employmentStatus;
  return status && employmentStatuses.includes(status) ? status : 'Permanent';
}

export function leaveRequestMatchesType(request: LeaveRequest, type: LeaveTypePolicy) {
  return request.leaveTypeId ? request.leaveTypeId === type.id : leaveTypeNameKey(request.type) === leaveTypeNameKey(type.name);
}

export function validateLeaveTypeEligibility(type: LeaveTypePolicy, employee: Pick<Employee, 'gender'>, period: LeavePeriod) {
  if (period !== 'Full day' && type.setup?.allowsHalfDay === false) return 'This leave type is available for full days only.';
  const gender = employee.gender?.trim().toLowerCase();
  const genderCode = gender === 'male' || gender === 'm' ? 'M' : gender === 'female' || gender === 'f' ? 'F' : undefined;
  const allowance = type.setup?.gender;
  if (genderCode && allowance && allowance !== 'Both' && allowance !== genderCode) return 'This leave type is restricted by Gender Allowance.';
  return null;
}

export function getLeaveRequestDays(from: string, to: string, period: LeavePeriod) {
  if (!isCalendarDate(from) || !isCalendarDate(to) || to < from) return 0;
  if (period !== 'Full day') return from === to ? 0.5 : 0;
  return (Date.parse(to) - Date.parse(from)) / dayMilliseconds + 1;
}

export function leaveDaysInRange(request: LeaveRequest, from: string, to: string) {
  if (to < from || request.from > to || request.to < from) return 0;
  if (request.from === request.to && request.days === 0.5) return 0.5;
  return getLeaveRequestDays(request.from > from ? request.from : from, request.to < to ? request.to : to, 'Full day');
}

function yearDate(year: number, monthDay: string) {
  return `${String(year).padStart(4, '0')}-${monthDay}`;
}

type LeaveUsage = { approved: number; pending: number; eligibleForCarryover: number };

function getYearUsage(requests: readonly LeaveRequest[], year: number, expiry: string, through?: string): LeaveUsage {
  const start = yearDate(year, '01-01');
  const end = yearDate(year, '12-31');
  const cutoff = through && through < end ? through : end;
  const carryoverCutoff = yearDate(year, expiry);
  let approved = 0;
  let pending = 0;
  let eligibleForCarryover = 0;
  for (const request of requests) {
    const days = leaveDaysInRange(request, start, cutoff);
    if (request.status === 'Approved') approved += days;
    if (request.status === 'Pending') pending += days;
    eligibleForCarryover += carryoverCutoff < cutoff ? leaveDaysInRange(request, start, carryoverCutoff) : days;
  }
  return { approved, pending, eligibleForCarryover };
}

function annualDaysUsed(total: number, eligibleForCarryover: number, carryover: number) {
  return total - Math.min(eligibleForCarryover, carryover);
}

function unusedDaysToCarry(allowance: number, limit: number, used: number) {
  return Math.min(limit, Math.max(0, allowance - used));
}

function carryoverForYear(
  requests: readonly LeaveRequest[], year: number, joined: string, allowance: number | null, limit: number, expiry: string,
) {
  if (allowance === null || !limit) return 0;
  const previousUsage: LeaveUsage[] = [];
  for (let priorYear = year - 1; priorYear >= 1 && joined <= yearDate(priorYear, '12-31'); priorYear--) {
    const usage = getYearUsage(requests, priorYear, expiry);
    previousUsage.push(usage);
    // A year with no eligible usage leaves its base allowance independent of older carryover.
    if (!usage.eligibleForCarryover) break;
  }
  return previousUsage.reduceRight((carryover, usage) => {
    const used = annualDaysUsed(usage.approved + usage.pending, usage.eligibleForCarryover, carryover);
    return unusedDaysToCarry(allowance, limit, used);
  }, 0);
}

function reservedLeaveRequests(leaves: readonly LeaveRequest[], employeeId: string, type: LeaveTypePolicy) {
  return leaves.filter(request => request.employeeId === employeeId && (request.status === 'Approved' || request.status === 'Pending')
    && leaveRequestMatchesType(request, type));
}

/** Current-status allowance with approved and pending days, optionally through a report date. */
export function getLeaveBalance(
  employee: Pick<Employee, 'id' | 'joined' | 'employmentStatus'>,
  type: LeaveTypePolicy,
  year: number,
  leaves: readonly LeaveRequest[],
  through?: string,
  effectiveOn?: string,
) {
  const allowance = type.annualDays[getEmploymentStatus(employee)];
  const expiry = type.carryoverExpiresOn ?? DEFAULT_CARRYOVER_EXPIRY;
  const carryoverExpiresOn = yearDate(year, expiry);
  const requests = reservedLeaveRequests(leaves, employee.id, type);
  const carryover = carryoverForYear(requests, year, employee.joined, allowance, type.carryoverDays, expiry);
  const { approved, pending, eligibleForCarryover } = getYearUsage(requests, year, expiry, through);
  const carryoverUsed = Math.min(carryover, eligibleForCarryover);
  const annualUsed = approved + pending - carryoverUsed;
  const hasExpired = (effectiveOn ?? through ?? yearDate(year, '01-01')) > carryoverExpiresOn;
  const carryoverRemaining = hasExpired ? 0 : carryover - carryoverUsed;
  const expiredCarryover = hasExpired ? carryover - carryoverUsed : 0;
  const available = allowance === null ? null : annualUsed > allowance ? 0 : allowance - annualUsed + carryoverRemaining;
  return {
    allowance, carryover, carryoverUsed, carryoverRemaining, carryoverExpiresOn, expiredCarryover,
    approved, pending, annualUsed, available,
  };
}

export function validateHalfDayLeave(
  request: Pick<LeaveRequestDraft, 'from' | 'period'>,
  employee: Employee,
  rules: LeaveRules,
  shifts: readonly AttendanceShift[],
  now = new Date(),
  dayEnd: readonly AttendanceDayEndRecord[] = [],
  purpose: 'submission' | 'approval' = 'submission',
) {
  if (request.period === 'Full day') return null;
  const clock = Object.fromEntries(officeClock.formatToParts(now).map(part => [part.type, part.value]));
  const officeDate = `${clock.year}-${clock.month}-${clock.day}`;
  const officeTime = `${clock.hour}:${clock.minute}`;
  const punches = employee.noFingerprint || request.from > officeDate ? [] : leaveFingerprintPunches(employee, request.from, shifts, dayEnd);
  const lastRecordedTime = request.from === officeDate ? officeTime : '23:59';
  const cutoff = shiftClockMinutes(rules.earlyDepartureCutoff);
  if (rules.requireFullDayForEarlyDeparture && punches.some(record => {
    if (record.checkOut > lastRecordedTime) return false;
    const shift = shifts.find(item => item.id === record.shiftId);
    const window = attendancePunchWindow(record.checkIn, record.checkOut, shift);
    return window !== null && window.end <= cutoff;
  })) {
    return `Request full-day leave when fingerprint check-out is at or before ${rules.earlyDepartureCutoff}.`;
  }
  if (purpose === 'approval') return null;
  if (request.period === 'Morning' && rules.enforceMorningCutoff
    && (request.from < officeDate || (request.from === officeDate && officeTime >= rules.morningCutoff))) {
    return `Morning half-day leave must be submitted before ${rules.morningCutoff} Myanmar time on the leave date.`;
  }
  if (request.period === 'Afternoon' && rules.requireAfternoonFingerprint
    && !punches.some(record => isTime(record.checkIn) && record.checkIn <= lastRecordedTime)) {
    return 'Afternoon half-day leave requires a fingerprint check-in on the leave date.';
  }
  return null;
}

function leaveFingerprintPunches(employee: Employee, date: string, shifts: readonly AttendanceShift[], dayEnd: readonly AttendanceDayEndRecord[]) {
  const published = dayEnd.filter(record => record.employeeId === employee.id && record.date === date && record.status === 'Approved');
  if (published.length) return published.filter(record => record.source === 'Recorded attendance');
  // The demo's recorded attendance history stands in for the fingerprint device feed.
  return getAttendanceRecords([employee], shifts).filter(record => record.employeeId === employee.id && record.date === date);
}

export function validateLeaveAllowance(request: LeaveRequest, employee: Employee, type: LeaveTypePolicy, leaves: LeaveRequest[]) {
  const allowance = type.annualDays[getEmploymentStatus(employee)];
  if (allowance === null) return null;
  const firstYear = Number(request.from.slice(0, 4));
  const lastYear = Number(request.to.slice(0, 4));
  const expiry = type.carryoverExpiresOn ?? DEFAULT_CARRYOVER_EXPIRY;
  const requests = reservedLeaveRequests(leaves, employee.id, type);
  let existingCarryover = carryoverForYear(requests, firstYear, employee.joined, allowance, type.carryoverDays, expiry);
  let proposedCarryover = existingCarryover;

  for (let year = firstYear; year <= 9999 && (year <= lastYear || proposedCarryover < existingCarryover); year++) {
    const { approved, pending, eligibleForCarryover } = getYearUsage(requests, year, expiry);
    const start = yearDate(year, '01-01');
    const end = yearDate(year, '12-31');
    const expiresOn = yearDate(year, expiry);
    const requested = leaveDaysInRange(request, start, end);
    const eligible = leaveDaysInRange(request, start, expiresOn);
    const existingUsed = annualDaysUsed(approved + pending, eligibleForCarryover, existingCarryover);
    const proposedUsed = annualDaysUsed(approved + pending + requested, eligibleForCarryover + eligible, proposedCarryover);

    if (proposedUsed > allowance) {
      if (year > lastYear) {
        return `This request would reduce carryover already reserved for ${type.name} in ${year}.`;
      }
      const used = annualDaysUsed(approved + pending, eligibleForCarryover, proposedCarryover);
      const carryRemaining = Math.max(0, proposedCarryover - eligibleForCarryover);
      const available = used > allowance ? 0 : allowance - used + Math.min(eligible, carryRemaining);
      const expiryNote = requested > eligible && carryRemaining > eligible
        ? ` Carried days can only be used through ${expiresOn}.` : '';
      return `Only ${available} ${available === 1 ? 'day' : 'days'} of ${type.name} available in ${year}.${expiryNote}`;
    }

    const limit = employee.joined <= end ? type.carryoverDays : 0;
    existingCarryover = unusedDaysToCarry(allowance, limit, existingUsed);
    proposedCarryover = unusedDaysToCarry(allowance, limit, proposedUsed);
  }
  return null;
}
