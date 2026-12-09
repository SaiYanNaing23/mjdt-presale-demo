import { attendanceMonthWindows } from './attendanceSetup';
import {
  DEMO_DATE, employeeShiftForDate, isPayrollGroupEmployeeEligible, type AttendanceShift, type Employee,
  type FinancialYear, type PayrollGeneratedRow, type PayrollHistoryRowPatch,
} from './data';

export type PayrollPayType = {
  id: string;
  code: string;
  name: string;
  builtIn?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export const defaultPayrollPayType: PayrollPayType = {
  id: 'permanent', code: 'PERMANENT', name: 'Permanent Staff', builtIn: true,
  createdAt: '2026-04-01T10:00:00+06:30', updatedAt: '2026-04-06T10:00:00+06:30',
};

export type PayrollProcessDraft = { period: string; payTypeId: string; departments: string[] };
const payrollAmountFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
export const formatPayrollAmount = (amount: number) => payrollAmountFormat.format(amount);

const demoYear = Number(DEMO_DATE.slice(0, 4)) - Number(DEMO_DATE.slice(5, 7) < '04');
export const demoPayrollWindow: FinancialYear = {
  startDate: `${demoYear}-04-01`, endDate: `${demoYear + 1}-03-31`,
};

export function payrollPeriods(window: FinancialYear) {
  return attendanceMonthWindows(window).map(({ startDate, endDate }) => ({
    period: endDate.slice(0, 7), from: startDate, to: endDate,
  }));
}

export function restorePayrollPayTypes(value: unknown) {
  const result = [defaultPayrollPayType];
  if (!Array.isArray(value)) return result;
  for (const record of value) {
    if (!record || typeof record.id !== 'string' || !record.id || typeof record.code !== 'string'
      || typeof record.name !== 'string') continue;
    const code = record.code.trim();
    const name = record.name.trim();
    if (!code || code.length > 35 || !name || name.length > 100
      || result.some(item => item.id === record.id || item.code.toLowerCase() === code.toLowerCase())) continue;
    result.push({
      id: record.id, code, name,
      createdAt: typeof record.createdAt === 'string' ? record.createdAt : undefined,
      updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : undefined,
    });
  }
  return result;
}

export function isPayrollProcessEmployeeEligible(
  employee: Employee, range: { from: string; to: string }, departments: readonly string[], payTypeId: string,
) {
  return isPayrollGroupEmployeeEligible(employee, range.to, departments)
    && (!employee.employmentEndedOn || employee.employmentEndedOn >= range.from)
    && (employee.payTypeId ?? defaultPayrollPayType.id) === payTypeId;
}

export function payrollWorkingDays(employee: Employee, shifts: readonly AttendanceShift[], holidays: ReadonlySet<string>, from: string, to: string) {
  const start = employee.joined > from ? employee.joined : from;
  const end = employee.employmentEndedOn && employee.employmentEndedOn < to ? employee.employmentEndedOn : to;
  let count = 0;
  for (let time = Date.parse(start); time <= Date.parse(end); time += 86_400_000) {
    const date = new Date(time).toISOString().slice(0, 10);
    if (!holidays.has(date) && employeeShiftForDate(employee, date, shifts)) count++;
  }
  return count;
}

/** Demo salary proration uses the scheduled, non-holiday workdays inside the employment dates. */
export function payrollEmploymentFraction(employee: Employee, shifts: readonly AttendanceShift[], holidays: ReadonlySet<string>, from: string, to: string) {
  if ((!employee.joined || employee.joined <= from) && (!employee.employmentEndedOn || employee.employmentEndedOn >= to)) {
    return 1;
  }
  const periodDays = payrollWorkingDays({ ...employee, joined: from, employmentEndedOn: undefined }, shifts, holidays, from, to);
  return periodDays ? payrollWorkingDays(employee, shifts, holidays, from, to) / periodDays : 0;
}

export function applyPayrollHistoryPatch(row: PayrollGeneratedRow, patch: PayrollHistoryRowPatch): PayrollGeneratedRow {
  const previousOrdinaryDeduction = row.deduction - (row.lateDeduction ?? 0) - (row.unpaidLeaveDeduction ?? 0) - (row.loan ?? 0);
  const ordinaryDeduction = patch.deduction ?? previousOrdinaryDeduction;
  const lateDeduction = patch.lateDeduction === undefined ? row.lateDeduction : patch.lateDeduction;
  const unpaidLeaveDeduction = patch.unpaidLeaveDeduction === undefined ? row.unpaidLeaveDeduction : patch.unpaidLeaveDeduction;
  const loan = patch.loan ?? row.loan;
  const deduction = ordinaryDeduction + (lateDeduction ?? 0) + (unpaidLeaveDeduction ?? 0) + (loan ?? 0);
  const allowance = patch.allowance ?? row.allowance;
  const bonus = patch.bonus ?? row.bonus;
  const overtimePay = patch.overtimePay === undefined ? row.overtimePay : patch.overtimePay;
  const legacyGross = patch.grossPay !== undefined ? patch.grossPay : row.grossPay === null || overtimePay === null ? null
    : row.grossPay + allowance - row.allowance + (bonus ?? 0) - (row.bonus ?? 0)
      + (overtimePay ?? 0) - (row.overtimePay ?? 0) - deduction;
  const incomeTax = patch.incomeTax === undefined ? row.incomeTax : patch.incomeTax;
  const saving = patch.saving ?? row.saving;
  const adjustItems = (items: PayrollGeneratedRow['allowanceItems'], previous: number, next: number, label: string) =>
    previous === next ? items : [...(items ?? [{ name: label, amount: previous }]), { name: 'Payroll history adjustment', amount: next - previous }];
  return {
    ...row, ...patch, allowance, bonus, overtimePay, loan, deduction, lateDeduction, unpaidLeaveDeduction, incomeTax, saving,
    allowanceItems: adjustItems(row.allowanceItems, row.allowance, allowance, 'Allowance'),
    deductionItems: adjustItems(row.deductionItems, previousOrdinaryDeduction, ordinaryDeduction, 'Deduction'),
    grossPay: legacyGross === null ? null : legacyGross + deduction,
    netPay: legacyGross === null || incomeTax === null ? null : legacyGross - incomeTax - (row.ssbEmployee ?? 0) - (row.insurance ?? 0) - (saving ?? 0),
  };
}
