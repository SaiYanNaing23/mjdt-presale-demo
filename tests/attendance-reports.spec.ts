import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { readSheet } from 'read-excel-file/node';
import writeWorkbook from 'write-excel-file/node';
import { legacyDriverAttendanceHeaders, parseDriverAttendanceRows } from '../src/lib/driver-attendance-workbook';

test('Attendance reports preview the selected department and date before exporting', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/attendance/reports?report=attendance');
  const filters = page.getByRole('form', { name: 'Attendance report filters', exact: true });
  const report = page.getByRole('region', { name: 'Attendance report preview', exact: true });
  await expect(report).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toHaveCount(0);
  await filters.getByRole('combobox', { name: 'Department', exact: true }).fill('HR Team');
  await page.getByRole('option', { name: 'HR Team', exact: true }).click();
  await expect(filters.getByLabel('Date', { exact: true })).toHaveValue('2026-11-18');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(report.getByRole('img', { name: 'Company logo', exact: true })).toHaveAttribute('src', '/ace-app-logo.png');
  await expect(report.getByRole('columnheader')).toHaveText(['Staff No', 'Staff Name', 'Department', 'Position', 'Arrival Time', 'Departure Time']);
  await expect(report.getByRole('row').filter({ hasText: 'Alex Morgan' })).toBeVisible();
  await expect(report.getByRole('row').filter({ hasText: 'Olivia Tan' })).toHaveCount(0);
  for (const [format, extension] of [['Excel', 'xlsx'], ['PDF', 'pdf'], ['Word', 'docx']]) {
    await report.getByRole('button', { name: 'Export', exact: true }).click();
    const nextDownload = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: format, exact: true }).click();
    const file = await nextDownload;
    expect(file.suggestedFilename()).toBe(`attendance-2026-11-18.${extension}`);
    const path = (await file.path())!;
    const bytes = await readFile(path);
    if (format === 'Excel') {
      const cells = (await readSheet(path)).flat();
      expect(cells).toEqual(expect.arrayContaining(['ACE', 'Date: 18 Nov 2026', 'Alex Morgan']));
      expect(cells).not.toContain('Olivia Tan');
      expect(bytes.includes('xl/media/')).toBe(true);
    } else if (format === 'Word') {
      const entries = unzipSync(bytes);
      expect(entries['word/media/company-logo.png']).toBeDefined();
      const document = strFromU8(entries['word/document.xml']);
      expect(document).toContain('ACE');
      expect(document).toContain('Alex Morgan');
      expect(document).not.toContain('Olivia Tan');
    } else {
      const document = bytes.toString('latin1');
      expect(document.startsWith('%PDF-')).toBe(true);
      expect(document).toMatch(/\/Subtype\s*\/Image/);
    }
  }

  await filters.getByLabel('Date', { exact: true }).fill('2026-11-17');
  await expect(report).toHaveCount(0);
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(report.getByText('17 Nov 2026', { exact: true })).toBeVisible();
  await expect(report.getByRole('row').filter({ hasText: 'Alex Morgan' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('Attendance Checking previews only the chosen staff member and month', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/attendance/checking');
  const preview = page.getByRole('button', { name: 'Preview', exact: true });
  const table = page.getByRole('table', { name: 'Daily attendance', exact: true });
  const summary = page.getByRole('table', { name: 'Attendance Summary', exact: true });
  const staff = page.getByRole('table', { name: 'Selected staff', exact: true });
  await expect(preview).toBeDisabled();
  await expect(table).toHaveCount(0);
  await expect(summary).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Staff No', exact: true }).fill('Alex Morgan');
  await page.getByRole('option', { name: /Alex Morgan/ }).click();
  await expect(preview).toBeDisabled();
  await expect(staff.getByRole('columnheader')).toHaveText(['Staff No', 'Staff Name', 'Department', 'Position']);
  await expect(staff.locator('tbody td')).toHaveText(['EMP-0248', 'Alex Morgan', 'HR Team', 'HR Executive']);
  await expect(table).toHaveCount(0);
  const month = page.getByRole('combobox', { name: 'For Month', exact: true });
  await month.fill('November 2026');
  await page.getByRole('option', { name: 'November 2026', exact: true }).click();
  await preview.click();
  const dailyHeaders = ['Date', 'Arrival Time', 'Departure Time', 'Daily Working Hour', 'LateInMin', 'EarlyOutMin', 'ShiftCode', 'LeaveStatus'];
  await expect(table.getByRole('columnheader')).toHaveText(dailyHeaders);
  await expect(summary.getByRole('columnheader')).toHaveText(['Current Month Working Days', 'Actual Working Days', 'Holiday', 'LateArrival', 'Leave',
    'Half Absent', 'Full Absent', 'Absent']);
  const nextDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Excel', exact: true }).click();
  const rows = await readSheet((await (await nextDownload).path())!);
  expect(rows.length).toBeGreaterThan(1);
  expect(rows[0]).toEqual(['Staff No', 'Staff Name', ...dailyHeaders]);
  for (const [staffNo, employee, date] of rows.slice(1)) {
    expect(String(date)).toMatch(/^2026-11-/);
    expect(staffNo).toBe('EMP-0248');
    expect(employee).toBe('Alex Morgan');
  }
  await month.fill('October 2026');
  await page.getByRole('option', { name: 'October 2026', exact: true }).click();
  await expect(table).toHaveCount(0);
  await expect(summary).toHaveCount(0);
  await expect(staff).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('Attendance Checking uses configured payroll cutoffs, shift rules and approved leave', async ({ page }) => {
  await page.goto('/#/attendance/checking');
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1'));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.attendanceSetup.periods = [{ id: 'configured-october', startDate: '2026-10-13', endDate: '2026-10-15', createdAt: '2026-10-09' }];
    data.leaves.push({ id: 'demo-checking-leave', employeeId: 'EMP-0301', type: 'Annual Leave', from: '2026-10-15', to: '2026-10-15',
      days: 0.5, period: 'Morning', handover: 'Emily Davis', reason: 'Fictional appointment', status: 'Approved' });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await page.getByRole('combobox', { name: 'Staff No', exact: true }).fill('Liam Brooks');
  await page.getByRole('option', { name: /Liam Brooks/ }).click();
  const month = page.getByRole('combobox', { name: 'For Month', exact: true });
  await month.fill('October 2026');
  await page.getByRole('option', { name: 'October 2026 · 13 Oct 2026 – 15 Oct 2026', exact: true }).click();
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const table = page.getByRole('table', { name: 'Daily attendance', exact: true });
  const summary = page.getByRole('table', { name: 'Attendance Summary', exact: true });
  await expect(table.locator('time')).toHaveText(['15 Oct 2026', '14 Oct 2026', '13 Oct 2026']);
  const early = table.getByRole('row').filter({ hasText: '14 Oct 2026' });
  await expect(early.getByRole('cell').nth(3)).toHaveText('8:36');
  await expect(early.getByRole('cell').nth(5)).toHaveText('25');
  await expect(early.getByRole('cell').nth(6)).toHaveText('Early');
  await expect(table.getByRole('row').filter({ hasText: '15 Oct 2026' }).getByRole('cell').last()).toHaveText('Annual Leave');
  await expect(summary.locator('tbody td').nth(0)).toHaveText('3');
  await expect(summary.locator('tbody td').nth(4)).toHaveText('0.5');
  await page.getByRole('combobox', { name: 'Attendance review', exact: true }).fill('Early departure');
  await page.getByRole('option', { name: 'Early departure', exact: true }).click();
  await expect(table.locator('time')).toHaveText(['14 Oct 2026']);
  await expect(summary.locator('tbody td').nth(0)).toHaveText('3');
});

test('attendance and leave request selectors order and find employees by Staff No', async ({ page }) => {
  await page.goto('/#/attendance/requests');
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1'));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.employees.find((employee: { id: string }) => employee.id === 'EMP-0248').staffNo = 'S2';
    data.employees.find((employee: { id: string }) => employee.id === 'EMP-0102').staffNo = 'S10';
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Add attendance request', exact: true }).click();
  await page.getByRole('button', { name: 'Show employee options', exact: true }).click();
  const options = page.getByRole('option').filter({ hasText: /Alex Morgan|Sarah Chen/ });
  await expect(options).toHaveText(['Alex Morgan · S2 · EMP-0248', 'Sarah Chen · S10 · EMP-0102']);
  const staff = page.getByRole('combobox', { name: 'Employee', exact: true });
  await staff.fill('S10');
  await expect(options).toHaveText(['Sarah Chen · S10 · EMP-0102']);

  await page.goto('/#/leave');
  await page.getByRole('button', { name: 'Request leave', exact: true }).click();
  await page.getByRole('button', { name: 'Show employee options', exact: true }).click();
  await expect(options).toHaveText(['Alex Morgan · S2', 'Sarah Chen · S10']);
  await staff.fill('Maya Wilson');
  await page.getByRole('option', { name: /Maya Wilson/ }).click();
  await page.getByRole('button', { name: 'Show handover person options', exact: true }).click();
  await expect(options).toHaveText(['Alex Morgan · S2', 'Sarah Chen · S10']);
  await page.getByRole('combobox', { name: 'Handover person', exact: true }).fill('S2');
  await expect(options).toHaveText(['Alex Morgan · S2']);
});

test('Staff Attendance Sheet previews a day-column grid for the filtered range', async ({ page }) => {
  await page.goto('/#/attendance/reports?report=staff-attendance');
  const report = page.getByRole('region', { name: 'Attendance report preview', exact: true });
  await expect(report).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Department', exact: true }).fill('HR Team');
  await page.getByRole('option', { name: 'HR Team', exact: true }).click();
  await page.getByLabel('From Date', { exact: true }).fill('2026-11-17');
  await page.getByLabel('To Date', { exact: true }).fill('2026-11-18');
  await expect(report).toHaveCount(0);
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const headers = report.getByRole('columnheader');
  await expect(headers.first()).toHaveText('NO.');
  expect((await headers.allTextContents()).slice(0, 6)).toEqual(['NO.', 'EMP NO', 'EMPLOYEE NAME', 'JOINED Date', '17', '18']);
  await expect(report.getByRole('row', { name: /Alex Morgan/ })).toHaveCount(1);
  await expect(report.getByRole('row', { name: /Olivia Tan/ })).toHaveCount(0);
});

test('Attendance Manual Upload previews and saves Excel rows with a legacy Staff No and date', async ({ page }) => {
  await page.goto('/#/attendance/driver-imports');
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1'));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const driver = data.employees.find((employee: { id: string }) => employee.id === 'EMP-0248');
    Object.assign(driver, { staffNo: '0074', role: 'Driver' });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  const buffer = await writeWorkbook([
    [{ value: 'Staff No.' }, { value: 'Date' }, { value: 'Time In' }, { value: 'Time Out' }],
    [{ value: 74 }, { value: '18/11/2026' }, { value: '08:10' }, { value: '17:20' }],
  ]).toBuffer();
  await page.getByRole('button', { name: 'Upload Excel', exact: true }).click();
  const upload = page.getByRole('dialog', { name: 'Upload driver attendance', exact: true });
  await upload.getByLabel('Excel file', { exact: true }).setInputFiles({
    name: 'driver-workbook.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer,
  });
  await expect(upload.getByRole('row').filter({ hasText: 'Alex Morgan' })).toContainText('18 Nov 2026');
  await upload.getByRole('button', { name: 'Save upload', exact: true }).click();
  await expect(upload).toBeHidden();
  await page.reload();
  await page.getByRole('row').filter({ hasText: 'driver-workbook.xlsx' }).getByRole('button', { name: 'View rows' }).click();
  const details = page.getByRole('dialog', { name: 'Driver attendance upload', exact: true });
  await expect(details.getByRole('row').filter({ hasText: 'Alex Morgan' })).toContainText('17:20');
});

test('legacy driver attendance columns resolve unique cards and reject invalid rows before saving', () => {
  const drivers = [
    { id: 'EMP-01', staffNo: '0010', attendanceCardNumber: '0020', fingerprintId: 'DUPLICATE' },
    { id: 'EMP-02', staffNo: '0011', attendanceCardNumber: 'DUPLICATE', fingerprintId: '0021' },
  ];
  const shifts = [{ id: 'Early', name: 'Early shift' }, { id: 'Evening', name: 'Evening shift' }];
  const result = parseDriverAttendanceRows([
    [],
    legacyDriverAttendanceHeaders,
    [20, '07', 3, 16, '04', '12/11/2026', 'Early shift'],
    ['0021', 7, 4, 16, 12, new Date('2026-11-12T00:00:00Z'), null],
    ['DUPLICATE', 7, 1, 16, 4, '13/11/2026', 'Early'],
    [20, 24, 0, 16, 4, '13/11/2026', 'Early'],
    [20, 7, 1, 16, 4, '13/11/2026', 'Missing'],
    [20, 7, 1, 16, 4, '12/11/2026', 'Early'],
  ], drivers, shifts);
  expect(result.rows).toEqual([
    { employeeId: 'EMP-01', date: '2026-11-12', checkIn: '07:03', checkOut: '16:04', shiftId: 'Early' },
    { employeeId: 'EMP-02', date: '2026-11-12', checkIn: '07:04', checkOut: '16:12' },
  ]);
  expect(result.issues).toEqual([
    { row: 5, message: expect.stringContaining('unique attendance card') },
    { row: 6, message: expect.stringContaining('valid date and check-in') },
    { row: 7, message: expect.stringContaining('saved Shift Code') },
    { row: 8, message: expect.stringContaining('already has a row for this shift and date') },
  ]);
});

test('Attendance Manual Upload uses the legacy split-time layout and carries Shift Code into Day End', async ({ page }) => {
  await page.goto('/#/attendance/driver-imports');
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1'));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const driver = data.employees.find((employee: { id: string }) => employee.id === 'EMP-0248');
    Object.assign(driver, { attendanceCardNumber: 'CARD-LEGACY-DEMO', role: 'Driver' });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  const buffer = await writeWorkbook([
    [...legacyDriverAttendanceHeaders],
    ['CARD-LEGACY-DEMO', 13, 45, 22, 20, '12/11/2026', 'Evening'],
  ]).toBuffer();
  await page.getByRole('button', { name: 'Upload Excel', exact: true }).click();
  const upload = page.getByRole('dialog', { name: 'Upload driver attendance', exact: true });
  await upload.getByLabel('Excel file', { exact: true }).setInputFiles({
    name: 'legacy-driver-layout.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer,
  });
  await expect(upload.getByRole('row', { name: /Alex Morgan/ })).toContainText('13:45');
  await upload.getByRole('button', { name: 'Save upload', exact: true }).click();
  await expect(upload).toBeHidden();

  await page.goto('/#/attendance/day-end');
  await page.getByRole('combobox', { name: 'Department', exact: true }).fill('HR Team');
  await page.getByRole('option', { name: 'HR Team', exact: true }).click();
  await page.getByLabel('From Date', { exact: true }).fill('2026-11-12');
  await page.getByLabel('To Date', { exact: true }).fill('2026-11-12');
  await page.getByRole('button', { name: 'Process Day End', exact: true }).click();
  const row = page.getByRole('row', { name: /Alex Morgan/ });
  await expect(row.getByRole('cell', { name: 'Evening', exact: true })).toBeVisible();
  await expect(row.getByRole('cell', { name: '22:20', exact: true })).toBeVisible();
});
