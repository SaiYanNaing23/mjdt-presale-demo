import { isCalendarDate, type PayrollInsuranceType } from './data';
import { readEmployeeRecordDate, type EmployeeRecordDates } from './lib/employee-record-date';

export const insurancePayMethods = ['Constant Amount', 'Multiply With Basic Pay', 'Percentage Of Basic Pay'] as const;
export const insuredPeople = ['Employee', 'Spouse'] as const;
type InsurancePayMethod = typeof insurancePayMethods[number];
export type PayrollInsuranceDeductionDraft = {
  employeeId: string;
  typeId: string;
  month: string;
  insuredPerson: typeof insuredPeople[number];
  payMethod: InsurancePayMethod;
  amount: number;
  additionalAmount: number;
};
export type PayrollInsuranceDeduction = PayrollInsuranceDeductionDraft & EmployeeRecordDates & { id: string };
export type PayrollInsuranceItem = Pick<PayrollInsuranceDeduction, 'typeId' | 'insuredPerson'> & {
  entryId: string;
  typeCode: string;
  typeName: string;
  amount: number;
};

export function isPayrollInsuranceDeduction(draft: PayrollInsuranceDeductionDraft) {
  return typeof draft.employeeId === 'string' && draft.employeeId !== ''
    && typeof draft.typeId === 'string' && draft.typeId !== ''
    && /^\d{4}-\d{2}$/.test(draft.month) && isCalendarDate(`${draft.month}-01`)
    && insuredPeople.includes(draft.insuredPerson) && insurancePayMethods.includes(draft.payMethod) && Number.isFinite(draft.amount)
    && draft.amount >= 0 && draft.amount <= (draft.payMethod === 'Percentage Of Basic Pay' ? 100 : 1_000_000_000)
    && Number.isInteger(draft.additionalAmount) && draft.additionalAmount >= 0 && draft.additionalAmount <= 1_000_000_000;
}

export function insuranceAmount(draft: PayrollInsuranceDeductionDraft, basicPay: number) {
  const amount = draft.payMethod === 'Multiply With Basic Pay' ? basicPay * draft.amount
    : draft.payMethod === 'Percentage Of Basic Pay' ? basicPay * draft.amount / 100 : draft.amount;
  return Math.round(amount + draft.additionalAmount);
}

export function calculatePayrollInsurance(
  entries: readonly PayrollInsuranceDeduction[], types: readonly PayrollInsuranceType[], basicPay: number,
) {
  const insuranceItems: PayrollInsuranceItem[] = entries.map(entry => {
    const type = types.find(item => item.id === entry.typeId);
    return { entryId: entry.id, typeId: entry.typeId, typeCode: type?.code ?? '', typeName: type?.name ?? '',
      insuredPerson: entry.insuredPerson, amount: insuranceAmount(entry, basicPay) };
  });
  const insurance = insuranceItems.reduce((total, item) => total + item.amount, 0);
  const insuranceRelief = insuranceItems.reduce((total, item) => /\blife[\s-]*insurance\b/i.test(`${item.typeCode} ${item.typeName}`)
    ? total + item.amount : total, 0);
  return { insuranceItems, insurance, insuranceRelief };
}

export function restorePayrollInsuranceDeductions(value: unknown): PayrollInsuranceDeduction[] {
  if (!Array.isArray(value)) return [];
  const entries: PayrollInsuranceDeduction[] = [];
  for (const raw of value as PayrollInsuranceDeduction[]) {
    if (!raw) continue;
    const item: PayrollInsuranceDeduction = { ...raw, insuredPerson: raw.insuredPerson ?? 'Employee' };
    if (!item || typeof item.id !== 'string' || !item.id || !isPayrollInsuranceDeduction(item)
      || entries.some(entry => entry.id === item.id || (item.employeeId === entry.employeeId
        && item.typeId === entry.typeId && item.month === entry.month && item.insuredPerson === entry.insuredPerson))) continue;
    entries.push({ ...item, createdAt: readEmployeeRecordDate(item.createdAt), updatedAt: readEmployeeRecordDate(item.updatedAt) });
  }
  return entries;
}
