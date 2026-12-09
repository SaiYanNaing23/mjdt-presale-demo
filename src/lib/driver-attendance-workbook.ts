import type { Row } from 'read-excel-file/browser';
import { driverAttendanceRowKey, driverAttendanceRowLimit, validDriverAttendanceRow, type DriverAttendanceRow } from '../attendanceSetup';
import { DEMO_DATE, type AttendanceShift, type Employee } from '../data';
import { downloadBlob } from './utils';

export const driverAttendanceHeaders = ['Employee ID', 'Date', 'Check-in', 'Check-out'] as const;
export const legacyDriverAttendanceHeaders = ['CardNoOrFingerPrintID', 'ArrivalTimeHour', 'ArrivalTimeMin',
  'DepartureTimeHour', 'DepartureMin', 'EntryDate', 'ShiftCode'] as const;
type Driver = Pick<Employee, 'id' | 'staffNo' | 'fingerprintId' | 'attendanceCardNumber'>;
type Shift = Pick<AttendanceShift, 'id' | 'name'>;
type DriverWorkbook = { rows: DriverAttendanceRow[]; issues: { row: number; message: string }[] };
const combinedHeaders = [['employeeid', 'staffno'], ['date', 'attendancedate'], ['checkin', 'timein'], ['checkout', 'timeout']];

export async function downloadLegacyDriverAttendanceSample() {
  const { utils, write } = await import('xlsx');
  const workbook = utils.book_new();
  const date = new Date(Date.parse(DEMO_DATE) - 86_400_000);
  const sheet = utils.aoa_to_sheet([
    [...legacyDriverAttendanceHeaders],
    ['DEMO-DRIVER-01', 7, 0, 14, 0, date, 'Early'],
    ['DEMO-DRIVER-01', 14, 0, 22, 0, date, 'Evening'],
  ], { dateNF: 'dd/mm/yyyy', UTC: true });
  utils.book_append_sheet(workbook, sheet, 'Sheet1');
  const bytes = write(workbook, { bookType: 'biff8', type: 'array' }) as ArrayBuffer;
  downloadBlob('AttendanceUpload.xls', new Blob([bytes], { type: 'application/vnd.ms-excel' }));
}

function cellText(value: Row[number] | undefined) {
  return typeof value === 'string' ? value.trim() : '';
}

function staffKey(value: Row[number] | undefined) {
  const text = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : cellText(value);
  return text.toUpperCase().replace(/^0+(?=\d+$)/, '');
}

function shiftKey(value: Row[number] | undefined) {
  return (typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : cellText(value)).toUpperCase();
}

function attendanceDate(value: Row[number] | undefined) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString().slice(0, 10);
  const text = cellText(value);
  const legacy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (!legacy) return text;
  const [, day, month, year] = legacy;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function clockTime(value: Row[number] | undefined) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString().slice(11, 16);
  if (typeof value === 'number' && value >= 0 && value < 1) {
    const minutes = Math.min(1439, Math.round(value * 1440));
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  }
  return cellText(value).replace(/^(\d):/, '0$1:');
}

function splitClockTime(hourCell: Row[number] | undefined, minuteCell: Row[number] | undefined) {
  const integer = (value: Row[number] | undefined) => typeof value === 'number' ? value
    : /^\d{1,2}$/.test(cellText(value)) ? Number(value) : NaN;
  const hour = integer(hourCell);
  const minute = integer(minuteCell);
  if (!Number.isInteger(hour) || hour < 0 || hour >= 24 || !Number.isInteger(minute) || minute < 0 || minute >= 60) return '';
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function normalizeHeader(value: Row[number]) {
  return cellText(value).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function hasValues(row: readonly Row[number][]) {
  return row.some(value => typeof value === 'string' ? Boolean(value.trim()) : value != null);
}

export async function readDriverAttendanceWorkbook(file: File, drivers: readonly Driver[], shifts?: readonly Shift[]): Promise<DriverWorkbook> {
  if (!/\.xlsx?$/i.test(file.name)) throw new Error('Choose an Excel .xls or .xlsx workbook.');
  if (!file.size || file.size > 2 * 1024 * 1024) throw new Error('Choose a workbook up to 2 MB with attendance data.');
  const sheet = await readFirstSheet(file).catch(() => {
    throw new Error('Could not read this workbook. Open it in Excel and save a new copy.');
  });
  return parseDriverAttendanceRows(sheet, drivers, shifts);
}

async function readFirstSheet(file: File): Promise<Row[]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import('read-excel-file/browser');
    return readSheet(file);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const oleHeader = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  if (!oleHeader.every((value, index) => bytes[index] === value)) throw new Error('Invalid Excel 97–2003 workbook');
  const { read, utils } = await import('xlsx');
  const workbook = read(bytes, { type: 'array', sheets: 0, cellDates: true, cellFormula: false, dense: true, UTC: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return [];
  return utils.sheet_to_json<Row>(sheet, { header: 1, raw: true, defval: null }).map(row => row.map(value => {
    // BIFF dates have no timezone. SheetJS returns the workbook's calendar fields in local time.
    return value instanceof Date ? new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate(),
      value.getHours(), value.getMinutes(), value.getSeconds(), value.getMilliseconds())) : value;
  }));
}

export function parseDriverAttendanceRows(sheet: readonly (readonly Row[number][])[], drivers: readonly Driver[], shifts: readonly Shift[] = []): DriverWorkbook {
  const headerIndex = sheet.findIndex(hasValues);
  if (headerIndex < 0) throw new Error('The first worksheet is empty.');
  const headers = sheet[headerIndex].map(normalizeHeader);
  const legacyHeaders = legacyDriverAttendanceHeaders.map(normalizeHeader);
  const usesSplitTimes = legacyHeaders.slice(0, -1).some(header => headers.includes(header));
  const acceptedHeaders = usesSplitTimes ? legacyHeaders.map(header => [header]) : combinedHeaders;
  const columns = acceptedHeaders.map(aliases => headers.flatMap((header, index) => aliases.includes(header) ? [index] : []));
  if (columns.some(indices => indices.length !== 1)) {
    throw new Error(usesSplitTimes ? `Use one of each legacy driver attendance column: ${legacyDriverAttendanceHeaders.join(', ')}.`
      : 'Use one Employee ID, Date, Check-in and Check-out column on the first worksheet.');
  }
  const [staffColumn, secondColumn, thirdColumn, fourthColumn, fifthColumn, sixthColumn, shiftColumn] = columns.map(([index]) => index);
  const driverIds = new Map(drivers.map(driver => [staffKey(driver.id), driver.id]));
  const identifiers = new Map<string, string | null>();
  for (const driver of drivers) {
    const keys = usesSplitTimes ? [driver.id, driver.staffNo, driver.attendanceCardNumber, driver.fingerprintId] : [driver.staffNo];
    for (const value of keys) {
      const key = staffKey(value);
      if (!key) continue;
      identifiers.set(key, !identifiers.has(key) || identifiers.get(key) === driver.id ? driver.id : null);
    }
  }
  const shiftIds = new Map(shifts.map(shift => [shiftKey(shift.id), shift.id]));
  const shiftNames = new Map<string, string | null>();
  for (const shift of shifts) {
    const name = shiftKey(shift.name);
    shiftNames.set(name, shiftNames.has(name) ? null : shift.id);
  }
  const seen = new Set<string>();
  const rows: DriverWorkbook['rows'] = [];
  const issues: DriverWorkbook['issues'] = [];
  for (let index = headerIndex + 1; index < sheet.length; index++) {
    const row = sheet[index];
    if (!hasValues(row)) continue;
    if (rows.length + issues.length >= driverAttendanceRowLimit) throw new Error('Upload up to 1,000 driver attendance rows at a time.');
    const staff = staffKey(row[staffColumn]);
    const shiftCode = usesSplitTimes ? shiftKey(row[shiftColumn]) : '';
    const shiftId = shiftCode ? shiftIds.get(shiftCode) ?? shiftNames.get(shiftCode) : undefined;
    const record = {
      employeeId: (usesSplitTimes ? identifiers.get(staff) : driverIds.get(staff) ?? identifiers.get(staff)) ?? '',
      date: attendanceDate(row[usesSplitTimes ? sixthColumn : secondColumn]),
      checkIn: usesSplitTimes ? splitClockTime(row[secondColumn], row[thirdColumn]) : clockTime(row[thirdColumn]),
      checkOut: usesSplitTimes ? splitClockTime(row[fourthColumn], row[fifthColumn]) : clockTime(row[fourthColumn]),
      ...(shiftId ? { shiftId } : {}),
    };
    const recordKey = driverAttendanceRowKey(record);
    const issue = !record.employeeId ? (usesSplitTimes ? 'Use a unique attendance card, fingerprint ID or staff number for a driver.'
      : 'Use an employee ID or a unique staff number for a driver.')
      : !validDriverAttendanceRow(record) ? 'Use a valid date and check-in and check-out times.'
      : shiftCode && !shiftId ? 'Use a saved Shift Code or leave it blank to use the assigned shift.'
      : seen.has(recordKey) ? 'This driver already has a row for this shift and date.' : '';
    if (issue) issues.push({ row: index + 1, message: issue });
    else {
      seen.add(recordKey);
      rows.push(record);
    }
  }
  if (!rows.length && !issues.length) throw new Error('Add at least one driver attendance row below the headers.');
  return { rows, issues };
}
