import { isCalendarDate } from './data';

export type PayrollTaxAdjustment = {
  employeeId: string;
  from: string;
  to: string;
  amount: number;
  remark: string;
};

export type PayrollTaxAdjustmentChange = {
  employeeId: string;
  amount: number | null;
  remark: string;
};

export const payrollTaxAdjustmentMinimum = -2_147_483_648;
export const payrollTaxAdjustmentMaximum = 2_147_483_647;
export const payrollTaxAdjustmentRemarkLimit = 500;

export function isPayrollTaxAdjustmentAmount(amount: unknown): amount is number {
  return typeof amount === 'number' && Number.isFinite(amount)
    && amount >= payrollTaxAdjustmentMinimum && amount <= payrollTaxAdjustmentMaximum;
}

export function payrollTaxAdjustmentForPeriod(
  records: readonly PayrollTaxAdjustment[], employeeId: string, from: string, to: string,
) {
  return records.find(record => record.employeeId === employeeId && record.from === from && record.to === to);
}

export function restorePayrollTaxAdjustments(value: unknown): PayrollTaxAdjustment[] {
  if (!Array.isArray(value)) return [];
  const keys = new Set<string>();
  const records: PayrollTaxAdjustment[] = [];
  for (const record of value) {
    if (!record || typeof record.employeeId !== 'string' || !record.employeeId
      || !isCalendarDate(record.from) || !isCalendarDate(record.to) || record.to < record.from
      || !isPayrollTaxAdjustmentAmount(record.amount)) continue;
    const key = JSON.stringify([record.employeeId, record.from, record.to]);
    if (keys.has(key)) continue;
    keys.add(key);
    const remark = typeof record.remark === 'string' ? record.remark.trim().slice(0, payrollTaxAdjustmentRemarkLimit) : '';
    records.push({ employeeId: record.employeeId, from: record.from, to: record.to, amount: record.amount, remark });
  }
  return records;
}
