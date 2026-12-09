import type { AttendanceRecord } from './attendanceRecords';
import { coveredAttendanceMinutes } from './attendanceIntervals';
import { attendanceDayKey } from './attendanceSetup';
import {
  attendancePunchWindow, employeeShiftForDate, isCalendarDate, scheduledShiftMinutes,
  type AttendanceHoliday, type AttendanceShift, type Employee, type EmployeeClassType,
  type FinancialYear, type LeaveRequest, type OvertimePlan, type OvertimeRequest, type OvertimeSetup, type OvertimeSetupRule,
} from './data';
import { leaveDaysInRange } from './leavePolicy';
import { payrollPeriods } from './payrollProcess';

export type OvertimeRateDay = { day: number; minutes: number };
export type WeeklyOvertimeRow = {
  employeeId: string;
  scheduled: number;
  planned: number;
  actual: number;
  standard?: number;
  leaveHours?: number;
  worked?: number;
  overStandard?: number;
};
export type WeeklyOvertimePeriod = OvertimeSetupRule & { periodStart: string; periodEnd: string };
export type OvertimeWeekDraft = { id?: string; weekNumber: number; from: string; to: string };
export type OvertimeMonthSchedule = { month: string; from: string; to: string; weeks: WeeklyOvertimePeriod[] };
export type WeeklyOvertimeRun = {
  id: string;
  ownerId: string;
  companyId: string;
  department: string;
  periodId: string;
  month: string;
  from: string;
  to: string;
  processedAt: string;
  rows: WeeklyOvertimeRow[];
};

export function restoreWeeklyOvertimeRuns(value: unknown): WeeklyOvertimeRun[] {
  if (!Array.isArray(value)) return [];
  return value.filter((run): run is WeeklyOvertimeRun => Boolean(run && typeof run.id === 'string'
    && typeof run.ownerId === 'string' && typeof run.companyId === 'string' && typeof run.department === 'string'
    && typeof run.periodId === 'string' && typeof run.month === 'string' && isCalendarDate(run.from) && isCalendarDate(run.to)
    && run.from <= run.to && typeof run.processedAt === 'string' && Number.isFinite(Date.parse(run.processedAt))
    && Array.isArray(run.rows))).map(run => ({ ...run, rows: run.rows.filter(row => row && typeof row.employeeId === 'string'
      && [row.scheduled, row.planned, row.actual, row.worked, row.standard, row.leaveHours, row.overStandard]
        .every(amount => typeof amount === 'number' && Number.isFinite(amount) && amount >= 0)) }));
}

export function regularOvertimeCode(setup: OvertimeSetup) {
  return setup.types.find(rule => rule.id === 'T1')?.code ?? 'REG';
}

export function classScheduleRates(setup: OvertimeSetup, classType: string) {
  const regular = regularOvertimeCode(setup);
  return setup.rates.filter(rule => rule.classType === classType && (rule.code === '' || rule.code === regular));
}

export function overtimeRateDays(rates: readonly OvertimeSetupRule[]) {
  const standards = new Map<number, OvertimeRateDay>();
  for (const rule of rates) {
    const day = rule.workDays;
    if (day === undefined || !rule.enabled || (rule.code && standards.has(day))) continue;
    standards.set(day, { day, minutes: Number(rule.value) });
  }
  return [...standards.values()].sort((left, right) => left.day - right.day);
}

export function weeklyOvertimePeriods(setup: OvertimeSetup, includeInactive = false) {
  return setup.periods.filter((rule): rule is WeeklyOvertimePeriod => Boolean((includeInactive || rule.enabled)
    && isCalendarDate(rule.periodStart) && isCalendarDate(rule.periodEnd) && rule.periodStart <= rule.periodEnd))
    .sort((left, right) => left.periodStart.localeCompare(right.periodStart) || left.name.localeCompare(right.name));
}

export function weeklyOvertimeMonth(period: WeeklyOvertimePeriod) {
  return period.periodMonth && isCalendarDate(`${period.periodMonth}-01`) ? period.periodMonth : period.periodEnd.slice(0, 7);
}

const oneDay = 86_400_000;

export function overtimePeriodDays(from: string, to: string) {
  return isCalendarDate(from) && isCalendarDate(to) && from <= to ? 1 + (Date.parse(to) - Date.parse(from)) / oneDay : 0;
}

export function overtimeMonthSchedules(setup: OvertimeSetup, year: FinancialYear): OvertimeMonthSchedule[] {
  const months = new Map(payrollPeriods(year).map(({ period, from, to }) =>
    [period, { month: period, from, to, weeks: [] as WeeklyOvertimePeriod[] }]));
  for (const week of weeklyOvertimePeriods(setup, true)) {
    const key = weeklyOvertimeMonth(week);
    const existing = months.get(key);
    const savedWindow = isCalendarDate(week.periodMonthStart) && isCalendarDate(week.periodMonthEnd)
      && week.periodMonthStart <= week.periodMonthEnd
      ? { from: week.periodMonthStart, to: week.periodMonthEnd } : undefined;
    if (existing) {
      if (!existing.weeks.length && savedWindow) Object.assign(existing, savedWindow);
      existing.weeks.push(week);
    } else {
      const start = `${key}-01`;
      const end = new Date(`${start}T00:00:00Z`);
      end.setUTCMonth(end.getUTCMonth() + 1, 0);
      months.set(key, { month: key, from: start, to: end.toISOString().slice(0, 10), ...savedWindow, weeks: [week] });
    }
  }
  return [...months.values()].sort((left, right) => left.month.localeCompare(right.month));
}

export function editableOvertimeWeeks(weeks: readonly WeeklyOvertimePeriod[]): OvertimeWeekDraft[] {
  const numbered = weeks.map(week => {
    const number = week.weekNumber ?? Number(week.name.match(/(?:^|\bweek[ -]+)([1-6])$/i)?.[1]);
    return { id: week.id, weekNumber: number >= 1 && number <= 6 ? number : 0, from: week.periodStart, to: week.periodEnd };
  });
  const used = new Set(numbered.map(week => week.weekNumber));
  return numbered.map(week => {
    if (week.weekNumber) return week;
    const number = [1, 2, 3, 4, 5, 6].find(value => !used.has(value)) ?? 0;
    used.add(number);
    return { ...week, weekNumber: number };
  });
}

export function validateOvertimeMonthWeeks(schedule: OvertimeMonthSchedule, weeks: readonly OvertimeWeekDraft[]) {
  if (weeks.length < 1 || weeks.length > 6) return 'Add between one and six weeks.';
  const numbers = new Set<number>();
  const editedIds = new Set<string>();
  for (const { id, weekNumber, from, to } of weeks) {
    if (id && (editedIds.has(id) || !schedule.weeks.some(week => week.id === id))) return 'An edited week is unavailable.';
    if (id) editedIds.add(id);
    if (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 6) return 'Choose a week number from 1 to 6.';
    if (numbers.has(weekNumber)) return `Week ${weekNumber} occurs more than once.`;
    numbers.add(weekNumber);
    const days = overtimePeriodDays(from, to);
    if (!days || days > 7) return `Week ${weekNumber} must span one to seven days.`;
    if (from < schedule.from || to > schedule.to) return `Week ${weekNumber} must fall within the payroll month.`;
  }
  const sorted = [...weeks].sort((left, right) => left.from.localeCompare(right.from));
  const overlap = sorted.findIndex((week, index) => index > 0 && week.from <= sorted[index - 1].to);
  if (overlap !== -1) return `Week ${sorted[overlap].weekNumber} overlaps week ${sorted[overlap - 1].weekNumber}.`;
  return null;
}

type WeeklyOvertimeInput = {
  employees: readonly Employee[];
  employeeClassTypes: readonly EmployeeClassType[];
  attendanceShifts: readonly AttendanceShift[];
  attendanceHolidays: readonly AttendanceHoliday[];
  attendance: readonly AttendanceRecord[];
  leaves: readonly LeaveRequest[];
  overtime: readonly OvertimeRequest[];
  overtimePlans: readonly OvertimePlan[];
  overtimeSetup: OvertimeSetup;
  from: string;
  to: string;
  periodCode?: string;
};

export function calculateWeeklyOvertime(input: WeeklyOvertimeInput): WeeklyOvertimeRow[] {
  const { employees, employeeClassTypes, attendanceShifts, attendanceHolidays, attendance, leaves,
    overtime, overtimePlans, overtimeSetup, from, to, periodCode } = input;
  const days: string[] = [];
  for (const day = new Date(`${from}T00:00:00Z`); day <= new Date(`${to}T00:00:00Z`); day.setUTCDate(day.getUTCDate() + 1)) {
    days.push(day.toISOString().slice(0, 10));
  }
  const periods = new Set(days);
  const punches = new Map<string, AttendanceRecord[]>();
  for (const record of attendance) {
    if (!periods.has(record.date)) continue;
    const day = attendanceDayKey(record);
    const entries = punches.get(day) ?? [];
    entries.push(record);
    punches.set(day, entries);
  }
  const shifts = new Map(attendanceShifts.map(shift => [shift.id, shift]));
  const holidays = new Set(attendanceHolidays.map(holiday => holiday.date));
  const classNames = new Map(employeeClassTypes.map(type => [type.id, type.name.trim().toLowerCase()]));
  const approvedLeave = leaves.filter(request => request.status === 'Approved' && request.from <= to && request.to >= from);
  const periodType = overtimeSetup.types.find(item => item.code === periodCode)?.id;
  const regularCode = regularOvertimeCode(overtimeSetup);
  const rounded = (value: number) => Math.round(value * 100) / 100;
  const matches = (record: { employeeId: string; date: string; status: string; overtimeTypeId?: string }, employeeId: string) =>
    record.employeeId === employeeId && record.status === 'Approved' && periods.has(record.date)
    && (!periodType || record.overtimeTypeId === periodType);

  return employees.map(employee => {
    const staffLeave = approvedLeave.filter(request => request.employeeId === employee.id);
    let schedule = 0;
    let workDays = 0;
    let leaveHours = 0;
    let worked = 0;
    let classBDailyOvertime = 0;
    for (const date of days) {
      if (date < employee.joined || (employee.employmentEndedOn && date > employee.employmentEndedOn)) continue;
      const shift = shifts.get(employeeShiftForDate(employee, date, attendanceShifts));
      const scheduled = shift && !holidays.has(date) ? scheduledShiftMinutes(shift) / 60 : 0;
      const leave = scheduled * Math.min(1, staffLeave.reduce((sum, request) => sum + leaveDaysInRange(request, date, date), 0));
      if (scheduled) workDays += 1;
      schedule += scheduled;
      leaveHours += leave;
      const windows = (punches.get(attendanceDayKey({ employeeId: employee.id, date })) ?? []).flatMap(punch => {
        const recordedShift = (punch.shiftId && shifts.get(punch.shiftId)) || shift;
        const recorded = attendancePunchWindow(punch.checkIn, punch.checkOut, recordedShift);
        return recorded && (recordedShift || recorded.end < 1440) ? [recorded] : [];
      });
      const workedToday = coveredAttendanceMinutes(windows) / 60;
      worked += workedToday;
      classBDailyOvertime += Math.max(0, workedToday - Math.max(0, Math.min(8, scheduled) - leave));
    }
    const className = classNames.get(employee.classType) ?? employee.classType.trim().toLowerCase();
    const candidates = overtimeSetup.rates.filter(rate => rate.enabled && rate.classType === employee.classType && rate.workDays === workDays);
    const rule = candidates.find(rate => rate.code === (periodCode || regularCode))
      ?? candidates.find(rate => rate.code === '');
    const minutes = Number(rule?.value);
    const baseline = Number.isFinite(minutes) ? minutes / 60 : className === 'class a' ? 44 : className === 'class b' ? 48 : schedule;
    const standard = Math.max(0, baseline - leaveHours);
    const overStandard = Math.max(0, worked - standard);
    return {
      employeeId: employee.id, scheduled: rounded(schedule), worked: rounded(worked), standard: rounded(standard), leaveHours: rounded(leaveHours),
      overStandard: rounded(className === 'class b' ? Math.min(classBDailyOvertime, overStandard) : overStandard),
      planned: overtimePlans.filter(plan => matches(plan, employee.id)).reduce((sum, plan) => sum + plan.hours, 0),
      actual: overtime.filter(request => matches(request, employee.id)).reduce((sum, request) => sum + request.actual, 0),
    };
  });
}
