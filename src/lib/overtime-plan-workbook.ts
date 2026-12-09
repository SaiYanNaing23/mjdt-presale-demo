import type { Row } from 'read-excel-file/browser';
import { isCalendarDate, type Employee, type OvertimeApproval, type OvertimePlanDraft, type OvertimeSetupRule } from '../data';
import { overtimePlanMonth, overtimeWindowDuration } from '../overtimeWorkflow';

export const overtimeWorkbookHeaders = ['Staff No', 'Date', 'Overtime Type', 'Overtime In', 'Overtime Out', 'Approver Staff No', 'Reason'] as const;
type Workbook = { rows: OvertimePlanDraft[]; issues: { row: number; message: string }[] };

const cellText = (value: Row[number] | undefined) => typeof value === 'string' ? value.trim() : '';
const key = (value: Row[number] | undefined) => (typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : cellText(value))
  .toUpperCase().replace(/^0+(?=\d+$)/, '');
const rowHasData = (row: Row) => row.some(value => value !== null && (typeof value !== 'string' || value.trim()));

function calendarCell(value: Row[number]) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString().slice(0, 10);
  const input = cellText(value);
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(input);
  return parts ? `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}` : input;
}

function clockCell(value: Row[number]) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString().slice(11, 16);
  if (typeof value === 'number' && value >= 0 && value < 1) {
    const minutes = Math.min(1439, Math.round(value * 1440));
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  }
  return cellText(value).replace(/^(\d):/, '0$1:');
}

function readStaffLookup(staff: readonly Pick<Employee, 'id' | 'staffNo'>[]) {
  const matches = new Map<string, string | null>();
  for (const employee of staff) {
    for (const identifier of new Set([key(employee.id), key(employee.staffNo)])) {
      if (identifier) matches.set(identifier, matches.has(identifier) ? null : employee.id);
    }
  }
  return matches;
}

export async function readOvertimePlanWorkbook(file: File, staff: readonly Employee[], types: readonly OvertimeSetupRule[],
  approvalFor?: (employeeId: string) => OvertimeApproval | undefined, planningStaff?: ReadonlySet<string>): Promise<Workbook> {
  if (!/\.xlsx$/i.test(file.name) || !file.size || file.size > 2 * 1024 * 1024) throw new Error('Choose an Excel .xlsx workbook up to 2 MB.');
  const { readSheet } = await import('read-excel-file/browser');
  const sheet = await readSheet(file).catch(() => { throw new Error('Could not read this workbook. Save it as an .xlsx file in Excel.'); });
  const heading = sheet.findIndex(rowHasData);
  if (heading === -1) throw new Error('The first worksheet is empty.');
  const headers = sheet[heading].map(value => cellText(value).toLowerCase().replace(/[^a-z0-9]/g, ''));
  const columns = overtimeWorkbookHeaders.map(header => headers.flatMap((cell, index) =>
    cell === header.toLowerCase().replace(/[^a-z0-9]/g, '') ? [index] : []));
  if (columns.some(matches => matches.length !== 1)) throw new Error('Use the columns in the overtime plan template.');
  const staffByKey = readStaffLookup(staff);
  const seen = new Set<string>();
  const rows: OvertimePlanDraft[] = [];
  const issues: Workbook['issues'] = [];
  let month = '';
  for (let index = heading + 1; index < sheet.length; index++) {
    const row = sheet[index];
    if (!rowHasData(row)) continue;
    if (rows.length + issues.length >= 1000) throw new Error('Upload up to 1,000 overtime plans at a time.');
    const [person, dateCell, typeCell, startCell, endCell, approver, reasonCell] = columns.map(([column]) => row[column]);
    const employeeId = staffByKey.get(key(person));
    const approval = employeeId ? approvalFor?.(employeeId) : undefined;
    const approverId = approval ? approval.approverIds[0] : staffByKey.get(key(approver));
    const overtimeTypeId = types.find(type => type.enabled && [key(type.id), key(type.code), key(type.name)].includes(key(typeCell)))?.id;
    const date = calendarCell(dateCell);
    const start = clockCell(startCell);
    const end = clockCell(endCell);
    const reason = cellText(reasonCell);
    const unique = `${employeeId}:${date}`;
    const dateMonth = overtimePlanMonth(date);
    const issue = employeeId && planningStaff && !planningStaff.has(employeeId) ? 'This staff member is outside your overtime planning scope.'
      : approval && !approverId ? 'The configured overtime group needs an active reviewer other than this employee.'
      : !employeeId || !approverId || employeeId === approverId ? 'Enter a unique Staff No and a different approver Staff No.'
      : !overtimeTypeId ? 'Choose a valid overtime type.'
      : !isCalendarDate(date) || !overtimeWindowDuration(start, end) ? 'Enter a date and two different valid overtime times.'
      : month && month !== dateMonth ? 'Use dates within one calendar month per workbook.'
      : !reason || reason.length > 1000 ? 'Enter a reason up to 1,000 characters.'
      : seen.has(unique) ? 'Use one plan per employee and date.' : '';
    if (issue) issues.push({ row: index + 1, message: issue });
    else if (employeeId && approverId && overtimeTypeId) {
      rows.push({ employeeId, approverId, overtimeTypeId, date, start, end, reason });
      seen.add(unique);
      month ||= dateMonth;
    }
  }
  if (!rows.length && !issues.length) throw new Error('Add at least one plan below the headers.');
  return { rows, issues };
}
