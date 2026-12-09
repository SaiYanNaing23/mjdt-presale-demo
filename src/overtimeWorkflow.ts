import { attendancePunchWindow, employeeShiftForDate, findApproverGroup, findOvertimePlan, isCalendarDate, shiftClockMinutes, shiftEndsNextDay,
  type ApproverGroup, type AttendanceShift, type Employee, type OvertimeApproval, type OvertimePlan, type OvertimePlanDraft,
  type OvertimePlanSource, type OvertimeSetupRule, type OvertimeSetup } from './data';
import { type AttendanceRecord } from './attendanceRecords';
import { coveredAttendanceMinutes } from './attendanceIntervals';
import { validAttendanceTime } from './attendanceSetup';

const minutesInDay = 24 * 60;

export const overtimePlanSources = [
  { value: 'manual', label: 'Manual' }, { value: 'excel', label: 'Excel upload' },
  { value: 'emergency', label: 'Emergency' }, { value: 'unrecorded', label: 'Source not recorded' },
] as const;

export function overtimePlanSource(plan: Pick<OvertimePlan, 'source' | 'emergency'>) {
  return plan.emergency ? 'emergency' : plan.source ?? 'unrecorded';
}

export function overtimePlanSourceLabel(plan: Pick<OvertimePlan, 'source' | 'emergency'>) {
  return overtimePlanSources.find(item => item.value === overtimePlanSource(plan))?.label ?? 'Source not recorded';
}

export function restoreOvertimePlanSource(value: unknown): OvertimePlanSource | undefined {
  return value === 'manual' || value === 'excel' || value === 'emergency' ? value : undefined;
}

export function overtimePlanMonth(date: string) {
  return isCalendarDate(date) ? date.slice(0, 7) : '';
}

export function startOvertimeApproval(groups: readonly ApproverGroup[], employee: Employee, employees: readonly Employee[]) {
  const group = findApproverGroup(groups, 'Overtime', employee);
  if (!group?.sequential) return undefined;
  const approverIds = group.approverIds.filter(id => id !== employee.id
    && employees.some(person => person.id === id && !person.employmentEndedOn));
  return { approverIds, completed: [] } satisfies OvertimeApproval;
}

export function pendingOvertimeApprover(approval?: OvertimeApproval) {
  return approval?.approverIds[approval.completed.length];
}

export function restoreOvertimeApproval(value?: OvertimeApproval) {
  if (!value || !Array.isArray(value.approverIds) || !value.approverIds.length || !Array.isArray(value.completed)
    || value.approverIds.some(id => typeof id !== 'string' || !id) || new Set(value.approverIds).size !== value.approverIds.length
    || value.completed.length > value.approverIds.length
    || value.completed.some((row, index) => !row || row.approverId !== value.approverIds[index] || typeof row.reviewedBy !== 'string'
      || typeof row.reviewedAt !== 'string' || !Number.isFinite(Date.parse(row.reviewedAt))
      || (row.note !== undefined && (typeof row.note !== 'string' || row.note.length > 1000)))) return undefined;
  return value;
}

export function recordOvertimeDecision(approval: OvertimeApproval | undefined, status: Exclude<OvertimePlan['status'], 'Pending'>,
  reviewedBy: string, note?: string): Pick<OvertimePlan, 'approval' | 'status'> {
  const approverId = pendingOvertimeApprover(approval);
  if (!approval || !approverId || status !== 'Approved') return { approval, status };
  const completed = [...approval.completed, { approverId, reviewedBy, reviewedAt: new Date().toISOString(), note }];
  return { approval: { ...approval, completed }, status: completed.length === approval.approverIds.length ? 'Approved' : 'Pending' };
}

export function overtimeWindowDuration(start: string, end: string) {
  if (!validAttendanceTime(start) || !validAttendanceTime(end) || start === end) return 0;
  return (shiftClockMinutes(end) - shiftClockMinutes(start) + minutesInDay) % minutesInDay / 60;
}

export function overtimeHoursFromAttendance(
  records: readonly Pick<AttendanceRecord, 'employeeId' | 'date' | 'checkIn' | 'checkOut' | 'shiftId'>[],
  plan: Pick<OvertimePlan, 'employeeId' | 'date' | 'start' | 'end'>,
  employee?: Employee, shifts: readonly AttendanceShift[] = [],
) {
  const hours = overtimeWindowDuration(plan.start, plan.end);
  if (!hours) return null;
  const assignedShift = employee && employeeShiftForDate(employee, plan.date, shifts);
  const windows = records.flatMap(record => {
    if (record.employeeId !== plan.employeeId || record.date !== plan.date) return [];
    const shift = shifts.find(item => item.id === (record.shiftId || assignedShift));
    const punch = attendancePunchWindow(record.checkIn, record.checkOut, shift);
    if (!punch || (!shift && punch.end >= minutesInDay)) return [];
    return [{ ...punch, overnight: shift && shiftEndsNextDay(shift) }];
  });
  if (!windows.length) return null;
  const planStart = shiftClockMinutes(plan.start);
  const planEnd = planStart + hours * 60;
  // A post-midnight window attached to the previous shift uses the same clock on the next day.
  const offsets = windows.some(window => window.overnight) ? [0, minutesInDay] : [0];
  const overlap = (offset: number) => coveredAttendanceMinutes(windows.flatMap(window => {
    const start = Math.max(planStart + offset, window.start);
    const end = Math.min(planEnd + offset, window.end);
    return start < end ? [{ start, end }] : [];
  }));
  return Math.round(Math.max(...offsets.map(overlap)) / 60 * 100) / 100;
}

export function overtimeRuleWindow(setup: OvertimeSetup, overtimeTypeId: string, employee: Employee | undefined, date: string,
  shifts: readonly AttendanceShift[], includeDefaults = false) {
  const type = setup.types.find(item => item.id === overtimeTypeId && item.enabled);
  const shiftId = employee && employeeShiftForDate(employee, date, shifts);
  const rules = setup.periods.filter(rule => rule.enabled && (includeDefaults || rule.fixed) && rule.code === type?.code
    && overtimeWindowDuration(rule.start ?? '', rule.end ?? ''));
  return rules.find(rule => rule.value === shiftId) ?? rules.find(rule => !rule.value);
}

export function overtimeDatePeriodContains(rule: OvertimeSetupRule, date: string) {
  return rule.enabled && !!rule.periodStart && !!rule.periodEnd && rule.periodStart <= date && date <= rule.periodEnd;
}

export function prepareOvertimePlanBatch(
  drafts: readonly OvertimePlanDraft[], employees: readonly Employee[], plans: readonly OvertimePlan[],
  setup: OvertimeSetup, shifts: readonly AttendanceShift[],
): OvertimePlan[] | string {
  if (!drafts.length || drafts.length > 1000) return 'Submit between 1 and 1,000 overtime plans.';
  const directory = new Map(employees.map(person => [person.id, person]));
  const newPlans: OvertimePlan[] = [];
  const month = overtimePlanMonth(drafts[0].date);
  for (const draft of drafts) {
    const { employeeId, approverId, overtimeTypeId, date, start, end } = draft;
    const errorAt = (message: string) => drafts.length === 1 ? message : `Plan ${newPlans.length + 1}. ${message}`;
    const employee = directory.get(employeeId);
    if (employeeId === approverId || !employee || !directory.has(approverId)) {
      return errorAt('Choose the employee and another visible staff member as approver.');
    }
    const type = setup.types.find(item => item.id === overtimeTypeId && item.enabled);
    if (!type) return errorAt('Select an active overtime type.');
    if (!isCalendarDate(date)) return errorAt('Choose an overtime date.');
    if (overtimePlanMonth(date) !== month) return errorAt('Use dates within one calendar month per plan batch.');
    if (date < employee.joined || (employee.employmentEndedOn && date > employee.employmentEndedOn)) {
      return errorAt('This employee is outside their employment dates.');
    }
    const reason = draft.reason.trim();
    if (!reason || reason.length > 1000) return errorAt('Enter a reason of up to 1,000 characters.');
    const hours = overtimeWindowDuration(start, end);
    if (!hours) return errorAt('Enter different valid start and end times.');
    const window = overtimeRuleWindow(setup, overtimeTypeId, employee, date, shifts);
    if (window && (start !== window.start || end !== window.end)) {
      return errorAt(`Use the configured ${window.start} to ${window.end} overtime window.`);
    }
    if (findOvertimePlan(plans, employeeId, date) || findOvertimePlan(newPlans, employeeId, date)) {
      return errorAt('This employee already has an active overtime plan for this date.');
    }
    newPlans.push({ ...draft, reason, hours, overtimeTypeName: type.name, id: `OTP-${crypto.randomUUID().slice(0, 8)}`, status: 'Pending' });
  }
  return newPlans;
}
