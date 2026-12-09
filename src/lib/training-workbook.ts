import type { Row } from 'read-excel-file/browser';
import { trainingStatuses, type Employee } from '../data';
import { employeeCodeKey, type EmployeeCodeRecord } from '../employeeCodeSetup';
import { trainingImportLimit, validateTrainingRecord, type TrainingDraft } from '../trainingRecords';

export const trainingWorkbookHeaders = ['Staff No', 'Course', 'Training Type', 'Status', 'Training Date', 'Training Hours'] as const;
const aliases = [['staffno', 'staffnumber', 'employeeid'], ['course', 'coursename'], ['trainingtype', 'type'],
  ['status'], ['trainingdate', 'date'], ['traininghours', 'hours', 'traininghr']] as const;

function cellText(value: Row[number] | undefined) {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

const staffKey = (value: Row[number] | undefined) => cellText(value).toUpperCase().replace(/^0+(?=\d+$)/, '');
const normalizeHeader = (value: Row[number]) => cellText(value).toLowerCase().replace(/[^a-z0-9]/g, '');
const hasValues = (row: Row) => row.some(cell => cell !== null && (typeof cell !== 'string' || cell.trim()));

function recordDate(value: Row[number] | undefined) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString().slice(0, 10);
  const text = cellText(value);
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  return parts ? `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}` : text;
}

export async function readTrainingWorkbook(file: File, employees: readonly Pick<Employee, 'id' | 'staffNo'>[],
  trainingTypes: readonly Pick<EmployeeCodeRecord, 'code' | 'name'>[]) {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Choose an .xlsx workbook.');
  if (!file.size || file.size > 2 * 1024 * 1024) throw new Error('Choose a workbook with training records up to 2 MB.');
  const { readSheet } = await import('read-excel-file/browser');
  const sheet = await readSheet(file).catch(() => { throw new Error('Could not read this workbook.'); });
  const headerIndex = sheet.findIndex(hasValues);
  if (headerIndex < 0) throw new Error('The first worksheet is empty.');
  const headers = sheet[headerIndex].map(normalizeHeader);
  const columns = aliases.map((names: readonly string[]) => headers.flatMap((header, index) => names.includes(header) ? [index] : []));
  if (columns.some((positions, index) => positions.length > 1 || (index < 3 && positions.length !== 1))) {
    throw new Error('Use one Staff No, Course, and Training Type column. Status, Training Date, and Training Hours are optional.');
  }
  const [[staffColumn], [courseColumn], [typeColumn], [statusColumn], [dateColumn], [hoursColumn]] = columns;
  const ids = new Map(employees.map(person => [staffKey(person.id), person.id]));
  const typeNames = new Map(trainingTypes.flatMap(({ code, name }) => [
    [employeeCodeKey(code), name] as const, [employeeCodeKey(name), name] as const,
  ]));
  const staffNumbers = new Map<string, string | null>();
  for (const person of employees) {
    const key = staffKey(person.staffNo);
    if (key) staffNumbers.set(key, staffNumbers.has(key) ? null : person.id);
  }
  const rows: TrainingDraft[] = [];
  const issues: { row: number; message: string }[] = [];
  for (let index = headerIndex + 1; index < sheet.length; index++) {
    const row = sheet[index];
    if (!hasValues(row)) continue;
    if (rows.length + issues.length >= trainingImportLimit) throw new Error('Import up to 1,000 rows at a time.');
    const staff = staffKey(row[staffColumn]);
    const employeeId = ids.get(staff) ?? staffNumbers.get(staff);
    const course = cellText(row[courseColumn]);
    const type = employeeCodeKey(cellText(row[typeColumn]));
    const state = cellText(row[statusColumn]).toLowerCase();
    const trainingType = typeNames.get(type);
    const status = trainingStatuses.find(value => value.toLowerCase() === (state || 'enrolled'));
    if (!employeeId || !trainingType || !status) {
      issues.push({ row: index + 1, message: !employeeId ? 'Use an employee ID or a unique staff number.'
        : !trainingType ? 'Use a training type code or description from Code Setup.' : 'Choose Enrolled, In Progress, or Completed.' });
      continue;
    }
    const hours = cellText(row[hoursColumn]);
    const record = { employeeId, course, trainingType, status, date: recordDate(row[dateColumn]) || undefined,
      hours: hours ? Number(hours) : undefined };
    const error = validateTrainingRecord(record, trainingTypes);
    if (error) issues.push({ row: index + 1, message: error });
    else rows.push(record);
  }
  if (!rows.length && !issues.length) throw new Error('Add at least one training record below the headers.');
  return { rows, issues };
}
