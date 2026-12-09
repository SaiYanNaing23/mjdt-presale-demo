import type { Row, SheetData } from 'read-excel-file/browser';
import { isCalendarDate, type AttendanceHoliday } from '../data';

type HolidayWorkbook = {
  rows: Omit<AttendanceHoliday, 'id'>[];
  issues: { row: number; message: string }[];
};

const maxWorkbookBytes = 2 * 1024 * 1024;
const maxHolidayRows = 1000;

function hasValues(row: Row) {
  return row.some(value => value !== null && (typeof value !== 'string' || value.trim() !== ''));
}

function columnTitle(value: Row[number]) {
  return typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/gu, ' ') : '';
}

function holidayDate(value: Row[number]) {
  const date = value instanceof Date && Number.isFinite(value.getTime())
    ? value.toISOString().slice(0, 10)
    : typeof value === 'string' ? value.trim() : '';
  return isCalendarDate(date) ? date : '';
}

export async function readHolidayWorkbook(file: File): Promise<HolidayWorkbook> {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Choose an Excel workbook in .xlsx format.');
  if (!file.size) throw new Error('Choose an Excel workbook that contains holiday data.');
  if (file.size > maxWorkbookBytes) throw new Error('Choose an Excel workbook that is 2 MB or smaller.');

  let sheet: SheetData;
  try {
    const { readSheet } = await import('read-excel-file/browser');
    sheet = await readSheet(file);
  } catch {
    throw new Error('Could not read this file. Open it in Excel and save it as an .xlsx workbook.');
  }

  const headerIndex = sheet.findIndex(hasValues);
  if (headerIndex === -1) throw new Error('The first worksheet is empty.');

  const headers = sheet[headerIndex].map(columnTitle);
  const isNameHeader = (header: string) => header === 'holiday name' || header === 'name';
  const isDateHeader = (header: string) => header === 'date' || header === 'holiday date';
  const nameColumn = headers.findIndex(isNameHeader);
  const dateColumn = headers.findIndex(isDateHeader);
  if (nameColumn === -1 || dateColumn === -1) {
    throw new Error('Add Holiday name and Date column headers to the first worksheet.');
  }
  if (headers.filter(isNameHeader).length > 1 || headers.filter(isDateHeader).length > 1) {
    throw new Error('Use one Holiday name column and one Date column.');
  }

  const rows: HolidayWorkbook['rows'] = [];
  const issues: HolidayWorkbook['issues'] = [];
  for (let index = headerIndex + 1; index < sheet.length; index += 1) {
    const row = sheet[index];
    if (!hasValues(row)) continue;
    if (rows.length + issues.length >= maxHolidayRows) throw new Error('Import up to 1,000 holiday rows at a time.');

    const nameCell = row[nameColumn];
    const name = typeof nameCell === 'string' ? nameCell.normalize('NFC').trim() : '';
    const date = holidayDate(row[dateColumn]);
    const rowIssues: string[] = [];
    if (!name) rowIssues.push('Enter a holiday name.');
    else if (name.length > 100) rowIssues.push('Use 100 characters or fewer for the holiday name.');
    if (!date) rowIssues.push('Use a valid Excel date or YYYY-MM-DD.');

    if (rowIssues.length) issues.push({ row: index + 1, message: rowIssues.join(' ') });
    else rows.push({ name, date });
  }

  if (!rows.length && !issues.length) throw new Error('Add at least one holiday below the column headers.');
  return { rows, issues };
}
