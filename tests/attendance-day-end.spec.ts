import { expect, test, type Page } from '@playwright/test';
import { attendancePunchWindow, scheduledShiftMinutes } from '../src/data';
import { overtimeHoursFromAttendance } from '../src/overtimeWorkflow';

const attendanceDate = '2026-11-18';
const dayEndUrl = '/#/attendance/day-end';
const approvalsUrl = '/#/attendance/attendance-approvals';

async function chooseOption(page: Page, field: string, option: string) {
  await page.getByRole('combobox', { name: field, exact: true }).fill(option);
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function chooseDepartment(page: Page, department: string) {
  await chooseOption(page, 'Department', department);
}

async function dayEndRecords(page: Page) {
  return page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('people-hr-dashboard-v1') ?? '{}');
    return (data.attendanceDayEndRecords ?? []) as {
      id: string;
      employeeId: string;
      date: string;
      department: string;
      checkIn: string;
      checkOut: string;
      status: string;
      note?: string;
    }[];
  });
}

test('24-hour shift uses a next-day clock window only for explicitly paired punches', () => {
  const shift = { id: 'Day cover', name: 'Day cover', startTime: '08:00', endTime: '08:00', fullDay: true, workingDays: ['Wednesday'] as const };
  expect(scheduledShiftMinutes(shift)).toBe(1440);
  expect(attendancePunchWindow('08:00', '08:00', shift)).toEqual({ start: 480, end: 1920 });
  expect(attendancePunchWindow('08:00', '08:00', { ...shift, fullDay: undefined })).toEqual({ start: 480, end: 480 });
  expect(attendancePunchWindow('08:00', '', shift)).toBeNull();
  expect(attendancePunchWindow('22:00', '06:00', { startTime: '22:00', endTime: '06:00' })).toEqual({ start: 1320, end: 1800 });
  const record = { employeeId: 'EMP-0248', date: attendanceDate, checkIn: '08:00', checkOut: '08:00', shiftId: shift.id };
  expect(overtimeHoursFromAttendance([record], { employeeId: 'EMP-0248', date: attendanceDate, start: '05:00', end: '07:00' },
    undefined, [{ ...shift, workingDays: [...shift.workingDays] }])).toBe(2);
});

test('24-hour shift saves, publishes 24 paired attendance hours and reports weekly hours', async ({ page }) => {
  await page.goto('/#/settings/attendance?tab=shifts');
  await page.getByRole('button', { name: 'Add shift', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Add shift', exact: true });
  await form.getByRole('textbox', { name: 'Shift name', exact: true }).fill('Day cover');
  await form.getByLabel('Start time', { exact: true }).fill('08:00');
  await form.getByLabel('End time', { exact: true }).fill('08:00');
  await form.getByRole('button', { name: 'Save shift', exact: true }).click();
  await expect(form.getByRole('alert')).toContainText('select 24-hour shift');
  await form.getByRole('checkbox', { name: '24-hour shift', exact: true }).check();
  for (const day of ['Monday', 'Tuesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']) {
    const checkbox = form.getByRole('checkbox', { name: day, exact: true });
    if (await checkbox.isChecked()) await checkbox.uncheck();
  }
  await form.getByRole('button', { name: 'Save shift', exact: true }).click();
  await expect(form).toBeHidden();
  await page.reload();
  const shifts = page.getByRole('list', { name: 'Shift definitions', exact: true });
  await expect(shifts).toContainText('24 hours, next day');
  await page.evaluate(date => {
    const key = 'people-hr-dashboard-v1';
    const state = JSON.parse(localStorage.getItem(key)!);
    const shift = state.attendanceShifts.find((item: { name: string }) => item.name === 'Day cover');
    const staff = state.employees.find((employee: { id: string }) => employee.id === 'EMP-0248');
    Object.assign(staff, { shift: shift.id, shiftSchedule: null, joined: date, checkIn: '08:00', checkOut: '08:00' });
    localStorage.setItem(key, JSON.stringify(state));
  }, attendanceDate);

  await page.goto(dayEndUrl);
  await page.reload();
  await chooseDepartment(page, 'HR Team');
  await page.getByRole('button', { name: 'Process Day End', exact: true }).click();
  const entry = page.getByRole('row', { name: /Alex Morgan/ });
  await expect(entry).toContainText('Day cover');
  await expect(entry).toContainText('24.00 h');

  await page.goto('/#/attendance/checking');
  await page.getByRole('combobox', { name: 'Staff No', exact: true }).fill('Alex Morgan');
  await page.getByRole('option', { name: /Alex Morgan/ }).click();
  await page.getByRole('combobox', { name: 'For Month', exact: true }).fill('November 2026');
  await page.getByRole('option', { name: /November 2026/ }).first().click();
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Daily attendance', exact: true })
    .getByRole('row', { name: /18 Nov 2026/ }).getByRole('cell', { name: '24:00', exact: true })).toBeVisible();

  await page.goto('/#/overtime/weekly');
  await page.getByRole('textbox', { name: 'Search weekly hours', exact: true }).fill('Alex Morgan');
  const weekly = page.getByRole('row', { name: /Alex Morgan/ }).getByRole('cell');
  await expect(weekly.nth(2)).toHaveText('24h');
  await expect(weekly.nth(5)).toHaveText('24h');
});

test('Day End defaults to a date range and validates before processing', async ({ page }) => {
  await page.goto(dayEndUrl);
  await chooseDepartment(page, 'HR Team');
  const form = page.getByRole('form', { name: 'Attendance Day End filters' });
  const from = form.getByLabel('From Date', { exact: true });
  const to = form.getByLabel('To Date', { exact: true });
  const process = form.getByRole('button', { name: 'Process Day End', exact: true });
  const cancel = form.getByRole('button', { name: 'Cancel', exact: true });
  const result = page.getByRole('table', { name: 'Attendance entries', exact: true });
  await expect(from).toHaveAttribute('type', 'date');
  await expect(to).toHaveAttribute('type', 'date');
  await cancel.click();
  await expect(from).toHaveValue('');
  await expect(to).toHaveValue('');
  await expect(form.getByRole('combobox', { name: 'Department', exact: true })).toHaveValue('HR Team');
  const previous = await dayEndRecords(page);
  await process.click();
  await expect(form.getByRole('alert')).toHaveText('Choose a From Date.');
  await from.fill(attendanceDate);
  await process.click();
  await expect(form.getByRole('alert')).toHaveText('Choose a To Date.');
  await to.fill('2026-11-17');
  await process.click();
  await expect(form.getByRole('alert')).toHaveText('To Date must be on or after From Date.');
  await expect(result).toHaveCount(0);
  expect(await dayEndRecords(page)).toEqual(previous);
  await to.fill(attendanceDate);
  await process.click();
  await expect(form.getByRole('status')).toContainText('Attendance Day End Process Successful.');
  await expect(result.getByRole('row', { name: /Alex Morgan/ })).toBeVisible();
  const processed = await dayEndRecords(page);
  await cancel.click();
  await expect(form.getByRole('status')).toHaveCount(0);
  await expect(result).toHaveCount(0);
  await expect(from).toHaveValue('');
  await expect(to).toHaveValue('');
  await expect(form.getByRole('combobox', { name: 'Department', exact: true })).toHaveValue('HR Team');
  expect(await dayEndRecords(page)).toEqual(processed);
});

test('day-end directly publishes a corrected punch and preserves the result when rerun', async ({ page }) => {
  await page.goto(dayEndUrl);
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1'));
  await page.evaluate(date => {
    const key = 'people-hr-dashboard-v1';
    const workspace = JSON.parse(localStorage.getItem(key)!);
    workspace.attendanceRequests.unshift({
      id: 'DAY-END-TEST-OUT', employeeId: 'EMP-0248', approverId: 'EMP-0102', action: 'Check-out',
      status: 'Approved', date, time: '18:02', shift: 'Day', location: 'ACE Demo',
    });
    localStorage.setItem(key, JSON.stringify(workspace));
  }, attendanceDate);
  await page.reload();
  await expect(page.getByRole('table', { name: 'Attendance entries', exact: true })).toHaveCount(0);
  await chooseDepartment(page, 'HR Team');
  await page.getByRole('radio', { name: 'Date', exact: true }).check();
  await page.getByLabel('Attendance Date', { exact: true }).fill(attendanceDate);
  const previousEntries = await dayEndRecords(page);
  await page.getByRole('button', { name: 'Process Day End', exact: true }).click();

  const entry = page.getByRole('row', { name: /Alex Morgan/ });
  await expect(entry).toContainText('08:52');
  await expect(entry).toContainText('18:02');
  await expect(entry).toContainText('Approved');
  await expect(page.getByRole('row', { name: /Liam Brooks/ })).toHaveCount(0);
  const prepared = await dayEndRecords(page);
  const newEntries = prepared.filter(record => !previousEntries.some(previous => previous.id === record.id));
  expect(newEntries.length).toBeGreaterThan(0);
  expect(newEntries.every(record => record.date === attendanceDate && record.department === 'HR Team')).toBe(true);
  expect(prepared).toEqual(expect.arrayContaining(previousEntries));

  const approved = prepared.find(record => record.employeeId === 'EMP-0248');
  expect(approved).toMatchObject({ date: attendanceDate, checkIn: '08:52', checkOut: '18:02', status: 'Approved' });

  await page.goto('/#/attendance/records');
  await page.getByRole('searchbox', { name: 'Search attendance records', exact: true }).fill('EMP-0248');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(page.getByRole('row', { name: /18 Nov 2026.*Alex Morgan/ })).toContainText('18:02');

  await page.goto(dayEndUrl);
  await chooseDepartment(page, 'HR Team');
  await page.getByRole('radio', { name: 'Date', exact: true }).check();
  await page.getByLabel('Attendance Date', { exact: true }).fill(attendanceDate);
  await page.getByRole('button', { name: 'Process Day End', exact: true }).click();
  await expect(entry).toContainText('Approved');
  await expect(entry).toContainText('18:02');
  const reprocessed = await dayEndRecords(page);
  expect(reprocessed.map(record => record.id).sort()).toEqual(prepared.map(record => record.id).sort());
  expect(reprocessed.find(record => record.id === approved?.id)).toEqual(approved);
});

test('day-end range uses approved punch evidence and preserves a returned entry', async ({ page }) => {
  const firstDate = '2026-11-17';
  await page.goto(dayEndUrl);
  await chooseDepartment(page, 'Water Section');
  await page.getByRole('radio', { name: 'Date range', exact: true }).check();
  await page.getByLabel('From Date', { exact: true }).fill(firstDate);
  await page.getByLabel('To Date', { exact: true }).fill(attendanceDate);
  const process = page.getByRole('button', { name: 'Process Day End', exact: true });
  await process.click();
  const corrected = page.getByRole('row', { name: /Liam Brooks.*17 Nov 2026/ });
  await expect(corrected).toContainText('06:53');
  await expect(page.getByRole('row', { name: /Liam Brooks.*18 Nov 2026/ })).toBeVisible();
  await corrected.getByRole('button', { name: 'View attendance entry for Liam Brooks', exact: true }).click();
  const details = page.getByRole('dialog');
  await expect(details.getByText('Approved correction', { exact: true })).toBeVisible();
  await details.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('link', { name: 'Attendance Board', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Department', exact: true })).toHaveValue('Water Section');
  await expect(page.getByLabel('From Date', { exact: true })).toHaveValue(firstDate);
  await expect(page.getByLabel('To Date', { exact: true })).toHaveValue(attendanceDate);

  // Old workspaces can still contain a Pending entry from the previous approval flow.
  await page.evaluate(date => {
    const key = 'people-hr-dashboard-v1';
    const workspace = JSON.parse(localStorage.getItem(key)!);
    const record = workspace.attendanceDayEndRecords.find((item: { employeeId: string; date: string }) =>
      item.employeeId === 'EMP-0301' && item.date === date);
    record.status = 'Pending';
    delete record.postedByDayEnd;
    localStorage.setItem(key, JSON.stringify(workspace));
  }, firstDate);
  await page.goto(approvalsUrl);
  await page.reload();
  await chooseDepartment(page, 'Water Section');
  await page.getByLabel('From Date', { exact: true }).fill(firstDate);
  await page.getByLabel('To Date', { exact: true }).fill(firstDate);
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await corrected.getByRole('button', { name: 'Review attendance entry for Liam Brooks', exact: true }).click();
  await details.getByRole('combobox', { name: 'Decision', exact: true }).fill('Return for correction');
  await page.getByRole('option', { name: 'Return for correction', exact: true }).click();
  const note = details.getByRole('textbox', { name: 'Reason for return', exact: true });
  await note.fill('   ');
  const save = details.getByRole('button', { name: 'Save decision', exact: true });
  await save.click();
  await expect(details.getByRole('alert')).toHaveText('Enter a reason for returning this entry.');
  await note.fill('Verify the original shift log.');
  await save.click();
  await expect(corrected).toContainText('Returned');

  await page.goto(dayEndUrl);
  await chooseDepartment(page, 'Water Section');
  await page.getByRole('radio', { name: 'Date', exact: true }).check();
  await page.getByLabel('Attendance Date', { exact: true }).fill(firstDate);
  await process.click();
  await expect(corrected).toContainText('Returned');
  const returned = (await dayEndRecords(page)).filter(record => record.employeeId === 'EMP-0301' && record.date === firstDate);
  expect(returned).toEqual([expect.objectContaining({ status: 'Returned', note: 'Verify the original shift log.', checkIn: '06:53' })]);
});

test('Attendance scopes department choices, Day End, and reports to the selected company', async ({ page }) => {
  await page.goto(dayEndUrl);
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1'));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.organizationGroups.push(
      { id: 'peer-company', kind: 'company', name: 'Peer', description: 'Peer Manufacturing', serialNumber: '2', profile: {} },
      { id: 'peer-branch', kind: 'branch', parentId: 'peer-company', name: 'Peer Branch', description: 'Peer Branch' },
    );
    data.organization.find((unit: { name: string }) => unit.name === 'HR Team').parentId = 'peer-branch';
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  const company = page.getByRole('combobox', { name: 'Company', exact: true });
  const department = page.getByRole('combobox', { name: 'Department', exact: true });
  await expect(company).toHaveValue('ACE');
  await chooseDepartment(page, 'Water Section');
  await chooseOption(page, 'Company', 'Peer Manufacturing');
  await expect(department).toHaveValue('');
  await department.fill('Water Section');
  await expect(page.getByRole('option', { name: 'Water Section', exact: true })).toHaveCount(0);
  await chooseDepartment(page, 'All departments');
  const previousEntries = await dayEndRecords(page);
  await page.getByRole('button', { name: 'Process Day End', exact: true }).click();
  const alex = page.getByRole('row', { name: /Alex Morgan/ });
  await expect(alex).toContainText('Approved');
  const prepared = await dayEndRecords(page);
  const newEntries = prepared.filter(record => !previousEntries.some(previous => previous.id === record.id));
  expect(newEntries.length).toBeGreaterThan(0);
  expect(newEntries.every(record => record.department === 'HR Team')).toBe(true);
  expect(prepared).toEqual(expect.arrayContaining(previousEntries));

  await page.getByRole('link', { name: 'Attendance Board', exact: true }).click();
  await expect(company).toHaveValue('Peer Manufacturing');
  await expect(department).toHaveValue('All departments');
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const report = page.getByRole('region', { name: 'Attendance report preview', exact: true });
  await expect(report.getByText('Peer Manufacturing', { exact: true })).toBeVisible();
  await expect(alex).toBeVisible();
  await expect(page.getByRole('row', { name: /Liam Brooks/ })).toHaveCount(0);
  await chooseOption(page, 'Company', 'ACE');
  await expect(report).toHaveCount(0);
  await expect(department).toHaveValue('');

  await page.goto(approvalsUrl);
  await chooseDepartment(page, 'All departments');
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await expect(alex).toHaveCount(0);
  await chooseOption(page, 'Company', 'Peer Manufacturing');
  await chooseDepartment(page, 'HR Team');
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await expect(alex).toContainText('Approved');

  await page.goto('/#/attendance');
  await chooseOption(page, 'Company', 'Peer Manufacturing');
  await chooseOption(page, 'Filter attendance by department', 'HR Team');
  await expect(alex).toHaveCount(0);
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(alex).toBeVisible();
  await chooseOption(page, 'Company', 'ACE');
  await expect(page.getByRole('combobox', { name: 'Filter attendance by department', exact: true })).toHaveValue('All departments');
  await expect(alex).toHaveCount(0);
});
