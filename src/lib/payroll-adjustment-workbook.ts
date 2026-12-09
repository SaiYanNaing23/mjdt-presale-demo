import type { Row } from 'read-excel-file/browser';
import { payrollAdjustmentUploadLimit, type Employee, type PayrollAdjustmentUploadRow } from '../data';

export const payrollAdjustmentHeaders = ['No', 'Staff No', 'Staff Name', 'Position', 'Amount'] as const;

type WorkbookIssue = { row: number; message: string };
type AdjustmentWorkbook = { rows: PayrollAdjustmentUploadRow[]; issues: WorkbookIssue[] };
type StaffIdentity = Pick<Employee, 'id' | 'staffNo'>;

function hasValues(row: Row) {
  return row.some(value => typeof value === 'string' ? Boolean(value.trim()) : value !== null);
}

function staffKey(value: unknown) {
  return typeof value === 'string' ? value.normalize('NFC').trim().toUpperCase()
    : typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : '';
}

function amountValue(value: unknown) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return NaN;
  const text = value.trim();
  return /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.0+)?$/.test(text) ? Number(text.replaceAll(',', '')) : NaN;
}

export function parsePayrollAdjustmentSheet(sheet: readonly Row[], staff: readonly StaffIdentity[]): AdjustmentWorkbook {
  const headerIndex = sheet.findIndex(hasValues);
  if (headerIndex < 0) throw new Error('The first worksheet is empty.');
  const headers = sheet[headerIndex].map(value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').toLowerCase() : '');
  const columns = payrollAdjustmentHeaders.map(header => headers.flatMap((value, index) => value === header.toLowerCase() ? [index] : []));
  if (columns.some(matches => matches.length !== 1)) {
    throw new Error('Use the sample columns No, Staff No, Staff Name, Position, and Amount in the first worksheet.');
  }
  const [, [staffColumn], , , [amountColumn]] = columns;
  const employeeIds = new Map<string, Set<string>>();
  for (const employee of staff) {
    for (const key of new Set([staffKey(employee.staffNo), staffKey(employee.id)])) {
      if (!key) continue;
      const matches = employeeIds.get(key) ?? new Set<string>();
      matches.add(employee.id);
      employeeIds.set(key, matches);
    }
  }

  const seen = new Set<string>();
  const rows: PayrollAdjustmentUploadRow[] = [];
  const issues: WorkbookIssue[] = [];
  for (let index = headerIndex + 1; index < sheet.length; index++) {
    const row = sheet[index];
    if (!hasValues(row)) continue;
    if (rows.length + issues.length >= payrollAdjustmentUploadLimit) throw new Error('Upload up to 1,000 staff rows at a time.');
    const candidates = employeeIds.get(staffKey(row[staffColumn]));
    const employeeId = candidates?.size === 1 ? [...candidates][0] : undefined;
    const amount = amountValue(row[amountColumn]);
    const issue = !employeeId ? 'Enter a unique Staff No or employee ID in the selected department.'
      : !Number.isSafeInteger(amount) || amount < 0 || amount > 1_000_000_000 ? 'Enter a whole MMK amount from 0 to 1,000,000,000.'
      : seen.has(employeeId) ? 'Use one row per staff member.' : '';
    if (issue) issues.push({ row: index + 1, message: issue });
    else if (employeeId) {
      seen.add(employeeId);
      rows.push({ employeeId, amount });
    }
  }
  if (!rows.length && !issues.length) throw new Error('Add at least one staff row below the headers.');
  return { rows, issues };
}

export async function readPayrollAdjustmentWorkbook(file: File, staff: readonly StaffIdentity[]): Promise<AdjustmentWorkbook> {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Choose an Excel workbook in .xlsx format.');
  if (!file.size || file.size > 2 * 1024 * 1024) throw new Error('Choose an Excel workbook up to 2 MB.');
  const { readSheet } = await import('read-excel-file/browser');
  const sheet = await readSheet(file).catch(() => { throw new Error('Could not read this workbook. Save it as an .xlsx file in Excel.'); });
  return parsePayrollAdjustmentSheet(sheet, staff);
}
