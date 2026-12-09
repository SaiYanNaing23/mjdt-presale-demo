export const payrollFormulaOptions = [
  { key: 'allowance', label: 'Allowance', operator: '+' },
  { key: 'bonus', label: 'Bonus', operator: '+' },
  { key: 'overtime', label: 'Overtime', operator: '+' },
  { key: 'deduction', label: 'Deduction', operator: '−' },
  { key: 'insurance', label: 'Insurance', operator: '−' },
  { key: 'attendanceDeduction', label: 'Attendance Deduction', operator: '−' },
  { key: 'leaveDeduction', label: 'Leave Deduction', operator: '−' },
  { key: 'ssb', label: 'SSB', operator: '−' },
  { key: 'tax', label: 'Tax', operator: '−' },
] as const;

export type PayrollFormula = Record<typeof payrollFormulaOptions[number]['key'], boolean>;

export const defaultPayrollFormula: PayrollFormula = {
  allowance: true,
  bonus: true,
  overtime: true,
  deduction: true,
  insurance: true,
  attendanceDeduction: true,
  leaveDeduction: true,
  ssb: true,
  tax: true,
};

export function restorePayrollFormulas(value: unknown): Record<string, PayrollFormula> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([id, record]) => {
    if (!id || !record || typeof record !== 'object' || Array.isArray(record)) return [];
    const formula = { ...defaultPayrollFormula };
    for (const { key } of payrollFormulaOptions) {
      if (typeof record[key] === 'boolean') formula[key] = record[key];
    }
    return [[id, formula]];
  }));
}
