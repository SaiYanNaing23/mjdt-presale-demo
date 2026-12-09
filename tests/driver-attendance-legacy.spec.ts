import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { utils, write } from 'xlsx';
import { getAttendanceRecords } from '../src/attendanceRecords';
import { initialAttendanceShifts, initialEmployees, initialOvertimeSetup } from '../src/data';
import { legacyDriverAttendanceHeaders, readDriverAttendanceWorkbook } from '../src/lib/driver-attendance-workbook';
import { calculateWeeklyOvertime } from '../src/overtimeWeekly';
import { overtimeHoursFromAttendance } from '../src/overtimeWorkflow';
import { payrollAttendanceDays, payrollAttendanceForPeriod } from '../src/payrollAttendance';

test.use({ timezoneId: 'Asia/Yangon' });

const defaultDriverRow = ['DEMO-DRIVER-01', 14, 5, 22, 10, new Date(Date.UTC(2026, 10, 17)), 'Evening'];

function binaryDriverWorkbook(driverRows = [defaultDriverRow]) {
  const workbook = utils.book_new();
  const rows = [
    [...legacyDriverAttendanceHeaders],
    ...driverRows,
  ];
  const sheet = utils.aoa_to_sheet(rows, { dateNF: 'dd/mm/yyyy', UTC: true });
  utils.book_append_sheet(workbook, sheet, 'Sheet1');
  return Buffer.from(write(workbook, { bookType: 'biff8', type: 'array' }) as ArrayBuffer);
}

test('reads the binary driver workbook date, card number, split time and shift code', async () => {
  const workbook = binaryDriverWorkbook();
  expect([...workbook.subarray(0, 8)]).toEqual([208, 207, 17, 224, 161, 177, 26, 225]);
  const file = new File([new Uint8Array(workbook)], 'AttendanceUpload.xls');
  const parsed = await readDriverAttendanceWorkbook(file,
    [{ id: 'EMP-DEMO-DRIVER', attendanceCardNumber: 'DEMO-DRIVER-01' }], [{ id: 'Evening', name: 'Evening' }]);
  expect(parsed.issues).toEqual([]);
  expect(parsed.rows).toEqual([{ employeeId: 'EMP-DEMO-DRIVER', date: '2026-11-17', checkIn: '14:05', checkOut: '22:10', shiftId: 'Evening' }]);
});

test('driver upload downloads a fictional BIFF8 sample that previews both shifts after mapping the card', async ({ page }) => {
  await page.goto('/#/attendance/driver-imports');
  const receiving = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download sample (.xls)', exact: true }).click();
  const download = await receiving;
  expect(download.suggestedFilename()).toBe('AttendanceUpload.xls');
  const buffer = await readFile((await download.path())!);
  expect([...buffer.subarray(0, 8)]).toEqual([208, 207, 17, 224, 161, 177, 26, 225]);
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1'));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const person = data.employees.find((employee: { id: string }) => employee.id === 'EMP-0248');
    Object.assign(person, { role: 'Driver', attendanceCardNumber: 'DEMO-DRIVER-01' });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Upload Excel', exact: true }).click();
  await page.getByLabel('Excel file').setInputFiles({ name: download.suggestedFilename(), mimeType: 'application/vnd.ms-excel', buffer });
  const table = page.getByRole('table', { name: 'Driver attendance rows' });
  await expect(table.locator('tbody tr')).toHaveCount(2);
  await expect(table.locator('tbody tr').first().locator('td').last()).toHaveText('Early');
  await expect(table.locator('tbody tr').last().locator('td').last()).toHaveText('Evening');
  await expect(table.getByText('17 Nov 2026', { exact: true })).toHaveCount(2);
  await page.getByRole('button', { name: 'Save upload', exact: true }).click();
  await expect(page.getByRole('row', { name: /AttendanceUpload\.xls/ })).toBeVisible();
});

test('driver upload replaces only the same shift on a day and attendance totals count the evidence once', async ({ page }) => {
  const date = '2026-11-17';
  const staffId = 'EMP-0248';
  const oldDayId = `${staffId}:${date}`;
  const key = 'people-hr-dashboard-v1';
  await page.goto('/#/attendance/driver-imports');
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), key);
  await page.evaluate(({ key, staffId, date, oldDayId }) => {
    const workspace = JSON.parse(localStorage.getItem(key)!);
    const driver = workspace.employees.find((employee: { id: string }) => employee.id === staffId);
    Object.assign(driver, { role: 'Driver', attendanceCardNumber: 'DEMO-DRIVER-01' });
    workspace.attendanceDayEndRecords.push({ id: oldDayId, employeeId: staffId, date, department: 'HR Team', shiftId: 'Early', shift: 'Early',
      checkIn: '07:00', checkOut: '15:00', hours: 8, status: 'Approved', postedByDayEnd: true, attendanceStatus: 'Present', source: 'Driver Excel' });
    localStorage.setItem(key, JSON.stringify(workspace));
  }, { key, staffId, date, oldDayId });
  await page.reload();

  const upload = async (name: string, rows: (string | number | Date)[][]) => {
    await page.getByRole('button', { name: 'Upload Excel', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Upload driver attendance' });
    await dialog.getByLabel('Excel file', { exact: true }).setInputFiles({ name, mimeType: 'application/vnd.ms-excel', buffer: binaryDriverWorkbook(rows) });
    await expect(dialog.getByRole('row', { name: /Alex Morgan/ })).toHaveCount(rows.length);
    await dialog.getByRole('button', { name: 'Save upload' }).click();
    await expect(dialog).toBeHidden();
  };
  const dayEnd = async () => {
    await page.goto('/#/attendance/day-end');
    await page.getByRole('combobox', { name: 'Department', exact: true }).fill('HR Team');
    await page.getByRole('option', { name: 'HR Team', exact: true }).click();
    await page.getByLabel('From Date', { exact: true }).fill(date);
    await page.getByLabel('To Date', { exact: true }).fill(date);
    await page.getByRole('button', { name: 'Process Day End', exact: true }).click();
    await expect(page.getByRole('table', { name: 'Attendance entries', exact: true }).getByRole('row', { name: /Alex Morgan/ })).toHaveCount(2);
    return page.evaluate(({ key, staffId, date }) => (JSON.parse(localStorage.getItem(key)!).attendanceDayEndRecords as
      Parameters<typeof getAttendanceRecords>[3])?.filter(record => record.employeeId === staffId && record.date === date) ?? [], { key, staffId, date });
  };
  const input = (shift: string, arrivalHour: number, arrivalMinute: number, departureHour: number, departureMinute: number) =>
    ['DEMO-DRIVER-01', arrivalHour, arrivalMinute, departureHour, departureMinute, '17/11/2026', shift];
  await upload('two-shifts.xls', [input('Early', 7, 20, 16, 5), input('Evening', 14, 10, 22, 0)]);
  const first = await dayEnd();
  expect(first).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: oldDayId, shiftId: 'Early', checkIn: '07:20', checkOut: '16:05' }),
    expect.objectContaining({ shiftId: 'Evening', checkIn: '14:10', checkOut: '22:00' }),
  ]));
  await page.goto('/#/attendance/driver-imports');
  await upload('early-replacement.xls', [input('Early', 7, 30, 15, 55)]);
  await page.reload();
  const revised = await dayEnd();
  expect(revised.find(row => row.shiftId === 'Early')).toMatchObject({ id: oldDayId, checkIn: '07:30', checkOut: '15:55' });
  expect(revised.find(row => row.shiftId === 'Evening')).toEqual(first.find(row => row.shiftId === 'Evening'));

  const staff = { ...initialEmployees.find(employee => employee.id === staffId)!, role: 'Driver' };
  const attendance = getAttendanceRecords([staff], initialAttendanceShifts, [], revised)
    .filter(record => record.employeeId === staffId && record.date === date);
  expect(attendance).toHaveLength(2);
  expect(payrollAttendanceDays(attendance)).toBe(1);
  expect(payrollAttendanceForPeriod({ employee: staff, attendance, leave: [], shifts: initialAttendanceShifts,
    holidays: new Set(), from: date, to: date })).toMatchObject({ lateArrivals: 1, lateMinutes: 30 });
  expect(calculateWeeklyOvertime({ employees: [staff], employeeClassTypes: [], attendanceShifts: initialAttendanceShifts,
    attendanceHolidays: [], attendance, leaves: [], overtime: [], overtimePlans: [], overtimeSetup: initialOvertimeSetup, from: date, to: date })[0].worked).toBe(14.5);
  expect(overtimeHoursFromAttendance(attendance, { employeeId: staffId, date, start: '13:00', end: '17:00' }, staff, initialAttendanceShifts)).toBe(4);

  await page.goto('/#/attendance/records');
  await page.getByRole('searchbox', { name: 'Search attendance records', exact: true }).fill(staffId);
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(page.getByRole('row', { name: /17 Nov 2026.*Alex Morgan/ })).toHaveCount(2);
});

test('browser import previews and saves an Excel 97–2003 driver upload', async ({ page }) => {
  await page.goto('/#/attendance/driver-imports');
  const key = 'people-hr-dashboard-v1';
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), key);
  await page.evaluate(key => {
    const workspace = JSON.parse(localStorage.getItem(key)!);
    const driver = workspace.employees.find((employee: { id: string }) => employee.id === 'EMP-0248');
    Object.assign(driver, { role: 'Driver', attendanceCardNumber: 'DEMO-DRIVER-01' });
    localStorage.setItem(key, JSON.stringify(workspace));
  }, key);
  await page.reload();
  await page.getByRole('button', { name: 'Upload Excel', exact: true }).click();
  const upload = page.getByRole('dialog', { name: 'Upload driver attendance' });
  await upload.getByLabel('Excel file').setInputFiles({
    name: 'AttendanceUpload.xls', mimeType: 'application/vnd.ms-excel', buffer: binaryDriverWorkbook(),
  });
  const preview = upload.getByRole('table', { name: 'Driver attendance rows' });
  await expect(preview.getByRole('row', { name: /Alex Morgan/ })).toContainText('22:10');
  await expect(preview.getByRole('cell', { name: 'Evening', exact: true })).toBeVisible();
  await upload.getByRole('button', { name: 'Save upload', exact: true }).click();
  await expect(upload).toBeHidden();
  await page.reload();
  await page.getByRole('row', { name: /AttendanceUpload\.xls/ }).getByRole('button', { name: 'View rows' }).click();
  const saved = page.getByRole('dialog', { name: 'Driver attendance upload' });
  await expect(saved.getByRole('row', { name: /Alex Morgan/ })).toContainText('17 Nov 2026');
  await expect(saved.getByRole('cell', { name: 'Evening', exact: true })).toBeVisible();
});
