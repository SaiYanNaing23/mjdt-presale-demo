import { expect, test, type Locator } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';
import writeWorkbook from 'write-excel-file/node';
import { createPasswordCredential, WORKSPACE_ADMIN_ID } from '../src/accessControl';

async function choose(scope: Locator, name: string, text: string) {
  const input = scope.getByRole('combobox', { name, exact: true });
  await input.fill(text);
  await scope.getByRole('option', { name: new RegExp(text, 'i') }).first().click();
}

test('department heads submit one monthly overtime batch and Excel plans retain their report source', async ({ page }) => {
  test.slow();
  const storage = 'people-hr-dashboard-v1';
  const head = 'EMP-0102';
  const credential = await createPasswordCredential('Payroll-demo-head-test-2026!');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/overtime/plans');
  await page.waitForFunction(key => !!localStorage.getItem(key), storage);
  await page.evaluate(({ storage, head, credential }) => {
    const workspace = JSON.parse(localStorage.getItem(storage)!);
    const directory = new Map<string, { isHod?: boolean; staffNo?: string }>(
      workspace.employees.map((employee: { id: string }) => [employee.id, employee]),
    );
    Object.assign(directory.get(head)!, { isHod: true, staffNo: '100' });
    Object.assign(directory.get('EMP-0248')!, { staffNo: '2' });
    workspace.accessRoles.push({ id: 'plan-head', name: 'Department Head', administrator: false, modules: ['overtime'],
      programPermissions: { 'overtime/plans': { view: true, add: true, update: false, delete: false } } });
    workspace.userAccountOverrides[head] = {
      credential, roleIds: ['plan-head'], scopeAssigned: true,
      scope: { mode: 'all', departments: [], teams: [], positions: [], employeeIds: [] },
    };
    workspace.approverGroups = workspace.approverGroups.filter((group: { workflow: string; departments: string[] }) =>
      group.workflow !== 'Overtime' || !group.departments.includes('HR Team'));
    workspace.approverGroups.push({ id: 'head-test-review', code: 'HR-OT', name: 'HR overtime review', departments: ['HR Team'],
      workflow: 'Overtime', classType: 'Class A', approverIds: ['EMP-0115', 'EMP-0183'], sequential: true });
    localStorage.setItem(storage, JSON.stringify(workspace));
    sessionStorage.setItem('people-hr-demo-session', head);
  }, { storage, head, credential });
  await page.reload();

  await page.getByRole('button', { name: 'New plan', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'New overtime plan' });
  const first = dialog.getByRole('group', { name: 'Plan 1', exact: true });
  const second = dialog.getByRole('group', { name: 'Plan 2', exact: true });
  await first.getByRole('button', { name: 'Show employee options' }).click();
  await expect(dialog.getByRole('option').first()).toHaveText('2 · Alex Morgan');
  await expect(dialog.getByRole('option', { name: /Daniel Lee/ })).toHaveCount(0);
  await dialog.getByRole('option', { name: /Alex Morgan/ }).click();
  await choose(first, 'Overtime type', 'Regular overtime');
  await first.getByLabel('Date', { exact: true }).fill('2026-11-23');
  await first.getByRole('textbox', { name: 'Reason' }).fill('Monthly head staffing');
  await expect(first.getByText('Daniel Lee', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Add plan entry', exact: true }).click();
  await second.getByLabel('Date', { exact: true }).fill('2026-12-01');
  await dialog.getByRole('button', { name: 'Submit plans', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Use dates within one calendar month');
  expect(await page.evaluate(storage => JSON.parse(localStorage.getItem(storage)!).overtimePlans
    .filter((plan: { reason: string }) => plan.reason === 'Monthly head staffing').length, storage)).toBe(0);
  await second.getByLabel('Date', { exact: true }).fill('2026-11-24');
  await dialog.getByRole('button', { name: 'Submit plans', exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Upload Excel', exact: true }).click();
  const upload = page.getByRole('dialog', { name: 'Upload overtime plans' });
  const input = upload.getByLabel('Excel file', { exact: true });
  const firstRow = ['2', '25/11/2026', 'REG', '18:00', '20:00', 'EMP-0115', 'Workbook head staffing'];
  async function uploadRows(rows: string[][]) {
    const buffer = await writeWorkbook([
      ['Staff No', 'Date', 'Overtime Type', 'Overtime In', 'Overtime Out', 'Approver Staff No', 'Reason'], ...rows,
    ]).toBuffer();
    await input.setInputFiles({ name: 'head-plan.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer });
  }
  await uploadRows([firstRow, ['EMP-0115', '26/11/2026', 'REG', '18:00', '20:00', '100', 'Outside department']]);
  await expect(upload.getByRole('alert')).toContainText('outside your overtime planning scope');
  const submitUpload = upload.getByRole('button', { name: 'Submit plans', exact: true });
  await expect(submitUpload).toBeDisabled();
  await uploadRows([firstRow, ['2', '01/12/2026', 'REG', '18:00', '20:00', 'EMP-0115', 'Outside month']]);
  await expect(upload.getByRole('alert')).toContainText('one calendar month per workbook');
  await expect(submitUpload).toBeDisabled();
  await uploadRows([firstRow]);
  await expect(submitUpload).toBeEnabled();
  await submitUpload.click();
  await expect(upload).toBeHidden();
  const records = await page.evaluate(storage => JSON.parse(localStorage.getItem(storage)!).overtimePlans
    .filter((plan: { reason: string }) => /head staffing/.test(plan.reason)), storage);
  expect(records).toHaveLength(3);
  expect(records.map((record: { source: string }) => record.source)).toEqual(['excel', 'manual', 'manual']);
  expect(records[1].batchId).toBe(records[2].batchId);
  expect(records[1].batchId).toMatch(/^OTB-/);
  expect(records[0].approval.approverIds).toEqual(['EMP-0115', 'EMP-0183']);

  await page.evaluate(id => sessionStorage.setItem('people-hr-demo-session', id), WORKSPACE_ADMIN_ID);
  await page.reload();
  await page.goto('/#/overtime/plan-approvals');
  const search = page.getByRole('textbox', { name: 'Search overtime plans' });
  await search.fill(records[0].id);
  const row = page.getByRole('row', { name: new RegExp(records[0].id) });
  for (let level = 0; level < 2; level++) {
    await row.getByRole('button', { name: 'Review', exact: true }).click();
    const review = page.getByRole('dialog', { name: 'Overtime plan details' });
    await review.getByRole('button', { name: 'Save decision', exact: true }).click();
    await expect(review).toBeHidden();
  }
  await page.goto('/#/overtime/reports?report=overtime-plan');
  const reportForm = page.getByRole('form', { name: 'Overtime Plan Report filters' });
  await reportForm.getByLabel('From Date', { exact: true }).fill('2026-11-23');
  await reportForm.getByLabel('To Date', { exact: true }).fill('2026-11-25');
  await choose(reportForm, 'Plan Source', 'Excel upload');
  await choose(reportForm, 'Status', 'Approved');
  await reportForm.getByRole('button', { name: 'Preview', exact: true }).click();
  const report = page.getByRole('region', { name: 'Overtime Plan Report preview' });
  await expect(report.locator('tbody tr')).toHaveCount(1);
  await expect(report.locator('tbody')).toContainText('Workbook head staffing');
  const exported = page.waitForEvent('download');
  await report.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Excel', exact: true }).click();
  const sheets = Object.entries(unzipSync(await readFile((await (await exported).path())!)))
    .filter(([name]) => /(?:sharedStrings|sheet1)\.xml$/.test(name)).map(([, contents]) => strFromU8(contents)).join('');
  expect(sheets).toContain('Workbook head staffing');
  expect(sheets).not.toContain('Monthly head staffing');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('overtime period setup validates multiple weeks against the selected payroll cutoffs', async ({ page }) => {
  const storage = 'people-hr-dashboard-v1';
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/overtime/setup');
  await page.waitForFunction(key => !!localStorage.getItem(key), storage);
  await page.evaluate(key => {
    const workspace = JSON.parse(localStorage.getItem(key)!);
    workspace.payrollPeriodWindow = { startDate: '2026-04-21', endDate: '2027-04-20' };
    workspace.overtime.push({ id: 'OT-REST-DECEMBER', employeeId: 'EMP-0248', date: '2026-11-22',
      planned: 2, actual: 1.5, reason: 'Rest day coverage', status: 'Approved', overtimeTypeId: 'T2' });
    localStorage.setItem(key, JSON.stringify(workspace));
  }, storage);
  await page.reload();
  const periods = page.getByRole('button', { name: 'Periods', exact: true });
  await periods.click();
  const listing = page.getByRole('table', { name: 'Overtime period listing' });
  await expect(listing.getByRole('columnheader')).toHaveText(['Month', 'Start Date', 'End Date', 'Created Date', 'Updated Date', 'Actions']);
  await expect(listing.getByRole('row', { name: /November 2026/ })).toBeVisible();
  await page.getByRole('button', { name: 'Add month', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Add overtime month', exact: true });
  await choose(editor, 'Month', 'December 2026');
  await expect(editor.getByLabel('Start Date', { exact: true })).toHaveValue('2026-11-21');
  await expect(editor.getByLabel('End Date', { exact: true })).toHaveValue('2026-12-20');
  const first = editor.getByRole('group', { name: 'Week row 1', exact: true });
  const second = editor.getByRole('group', { name: 'Week row 2', exact: true });
  const save = editor.getByRole('button', { name: 'Save month', exact: true });
  await first.getByLabel('From Date', { exact: true }).fill('2026-11-20');
  await first.getByLabel('To Date', { exact: true }).fill('2026-11-25');
  await save.click();
  await expect(editor.getByRole('alert')).toHaveText('Week 1 must fall within the payroll month.');
  await first.getByLabel('From Date', { exact: true }).fill('2026-11-21');
  await first.getByLabel('To Date', { exact: true }).fill('2026-11-28');
  await expect(first.getByLabel('Total Day(s)', { exact: true })).toHaveValue('8');
  await save.click();
  await expect(editor.getByRole('alert')).toHaveText('Week 1 must span one to seven days.');
  await first.getByLabel('To Date', { exact: true }).fill('2026-11-27');
  await editor.getByRole('button', { name: 'Add week', exact: true }).click();
  await choose(second, 'Week', '1');
  await second.getByLabel('From Date', { exact: true }).fill('2026-11-27');
  await second.getByLabel('To Date', { exact: true }).fill('2026-12-03');
  await save.click();
  await expect(editor.getByRole('alert')).toHaveText('Week 1 occurs more than once.');
  await choose(second, 'Week', '2');
  await save.click();
  await expect(editor.getByRole('alert')).toHaveText('Week 2 overlaps week 1.');
  await second.getByLabel('From Date', { exact: true }).fill('2026-11-28');
  await second.getByLabel('To Date', { exact: true }).fill('2026-12-04');
  await save.click();
  await expect(editor).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.reload();
  await periods.click();
  await expect(listing.getByRole('row', { name: /December 2026/ })).toContainText('21/11/2026');
  await page.getByRole('button', { name: 'Edit December 2026', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Edit overtime month' })
    .getByRole('group', { name: 'Week row 2', exact: true }).getByLabel('Total Day(s)', { exact: true })).toHaveValue('7');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.goto('/#/overtime/weekly-process');
  const process = page.getByRole('form', { name: 'OT Weekly Process filters' });
  await choose(process, 'Department', 'HR Team');
  await choose(process, 'Overtime Period Month', 'December 2026');
  await choose(process, 'Overtime Period Week', 'Week 1');
  await expect(process.getByLabel('From Date', { exact: true })).toHaveValue('2026-11-21');
  await expect(process.getByLabel('To Date', { exact: true })).toHaveValue('2026-11-27');
  await process.getByRole('button', { name: 'Process', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Weekly overtime results', exact: true })
    .getByRole('row', { name: /Alex Morgan/ }).getByRole('cell').last()).toHaveText('1.5');
});

test('weekly overtime restores the sample for legacy workspaces and guides users when periods are empty', async ({ page }) => {
  const storage = 'people-hr-dashboard-v1';
  await page.goto('/#/overtime/weekly-process');
  await page.waitForFunction(key => !!localStorage.getItem(key), storage);
  const keepRequestWindows = (legacy: boolean) => page.evaluate(({ key, legacy }) => {
    const workspace = JSON.parse(localStorage.getItem(key)!);
    workspace.overtimeSetup.periods = workspace.overtimeSetup.periods.filter((rule: { periodStart?: string }) => !rule.periodStart);
    if (legacy) delete workspace.overtimeWeekRuns;
    localStorage.setItem(key, JSON.stringify(workspace));
  }, { key: storage, legacy });
  await keepRequestWindows(true);
  await page.reload();

  const filters = page.getByRole('form', { name: 'OT Weekly Process filters' });
  const month = filters.getByRole('combobox', { name: 'Overtime Period Month', exact: true });
  const week = filters.getByRole('combobox', { name: 'Overtime Period Week', exact: true });
  await expect(week).toBeDisabled();
  await choose(filters, 'Overtime Period Month', 'November 2026');
  await choose(filters, 'Overtime Period Week', 'November week 3');
  await expect(filters.getByLabel('From Date', { exact: true })).toHaveValue('2026-11-16');

  await keepRequestWindows(false);
  await page.reload();
  await expect(month).toBeDisabled();
  await expect(week).toBeDisabled();
  await expect(filters.getByRole('button', { name: 'Process', exact: true })).toBeDisabled();
  await page.getByRole('link', { name: 'Open Overtime Period Setup' }).click();
  await expect(page.getByRole('heading', { name: 'Overtime Period Setup' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add month', exact: true })).toBeEnabled();
});

test('class rate schedules feed a saved OT Weekly Process after organization, month and week selection', async ({ page }) => {
  const storage = 'people-hr-dashboard-v1';
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/overtime/class-rates');
  await page.waitForFunction(key => !!localStorage.getItem(key), storage);
  await page.evaluate(key => {
    const workspace = JSON.parse(localStorage.getItem(key)!);
    const dates = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20'];
    workspace.attendanceDayEndRecords = dates.map(date => ({
      id: `EMP-0248:${date}`, date, employeeId: 'EMP-0248', department: 'HR Team', shiftId: 'Day', shift: 'Day',
      checkIn: '09:00', checkOut: '18:00', hours: 9, status: 'Approved', attendanceStatus: 'Present', source: 'Recorded attendance',
    }));
    workspace.leaves = [];
    workspace.attendanceHolidays = [];
    workspace.overtimeSetup.periods.push({
      id: 'OT-DEC-SPILL', name: 'December opening week', code: 'REG', value: '', enabled: true,
      periodStart: '2026-11-23', periodEnd: '2026-11-29', periodMonth: '2026-12',
    });
    workspace.overtime = [{
      id: 'OT-APPROVED', employeeId: 'EMP-0248', date: dates[0], planned: 1, actual: 1.25, reason: 'Approved fixture',
      status: 'Approved', overtimeTypeId: 'T1',
    }, {
      id: 'OT-PENDING', employeeId: 'EMP-0248', date: dates[1], planned: 8, actual: 8, reason: 'Pending fixture',
      status: 'Pending', overtimeTypeId: 'T1',
    }];
    localStorage.setItem(key, JSON.stringify(workspace));
  }, storage);
  await page.reload();

  const listing = page.getByRole('table', { name: 'Overtime rate schedules' });
  await expect(listing.getByRole('columnheader')).toHaveText(['Class Code', 'Class Name', 'Created Date', 'Updated Date', 'Actions']);
  await page.getByRole('button', { name: 'Edit Class A schedule', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Edit overtime rate schedule' });
  await expect(editor.getByRole('textbox', { name: 'Class Type Name', exact: true })).toHaveValue('Class A');
  await editor.getByRole('spinbutton', { name: 'Total Minutes', exact: true }).fill('2550');
  await expect(editor.getByRole('textbox', { name: 'Total Hour(s)', exact: true })).toHaveValue('42:30');
  await editor.getByRole('button', { name: 'Add day', exact: true }).click();
  await editor.getByRole('combobox', { name: 'Day', exact: true }).last().fill('5');
  await editor.getByRole('option', { name: '5', exact: true }).click();
  await editor.getByRole('spinbutton', { name: 'Total Minutes', exact: true }).last().fill('1500');
  await editor.getByRole('button', { name: 'Save schedule', exact: true }).click();
  await expect(editor.getByRole('alert')).toHaveText('Enter each day only once.');
  await editor.getByRole('combobox', { name: 'Day', exact: true }).last().fill('3');
  await editor.getByRole('option', { name: '3', exact: true }).click();
  await editor.getByRole('button', { name: 'Save schedule', exact: true }).click();
  await expect(editor).toBeHidden();
  await page.reload();
  await page.getByRole('button', { name: 'Edit Class A schedule', exact: true }).click();
  await expect(editor.getByRole('textbox', { name: 'Total Hour(s)', exact: true }).first()).toHaveValue('25:00');
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.goto('/#/overtime/weekly-process');
  const filters = page.getByRole('form', { name: 'OT Weekly Process filters' });
  const process = filters.getByRole('button', { name: 'Process', exact: true });
  const results = page.getByRole('region', { name: 'OT Weekly Process results', exact: true });
  await expect(results).toBeHidden();
  await process.click();
  await expect(filters.getByRole('alert')).toContainText('Choose an overtime period month and week.');
  await choose(filters, 'Department', 'HR Team');
  await choose(filters, 'Overtime Period Month', 'November 2026');
  await filters.getByRole('button', { name: 'Show overtime period week options', exact: true }).click();
  await expect(filters.getByRole('option', { name: 'December opening week' })).toHaveCount(0);
  await filters.getByRole('option', { name: 'November week 3', exact: true }).click();
  await expect(filters.getByLabel('From Date', { exact: true })).toHaveValue('2026-11-16');
  await expect(filters.getByLabel('To Date', { exact: true })).toHaveValue('2026-11-22');
  await process.click();
  await expect(filters.getByRole('status')).toHaveText('Overtime processed for 2 employees.');
  const alex = results.getByRole('row', { name: /Alex Morgan/ });
  await expect(alex.getByRole('cell').nth(5)).toHaveText('45');
  await expect(alex.getByRole('cell').nth(7)).toHaveText('42.5');
  await expect(alex.getByRole('cell').nth(8)).toHaveText('2.5');
  await expect(alex.getByRole('cell').nth(10)).toHaveText('1.25');
  await expect(results.getByRole('row', { name: /Daniel Lee/ })).toHaveCount(0);
  await process.click();
  await expect(filters.getByRole('status')).toBeVisible();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).overtimeWeekRuns.length, storage)).toBe(1);
  await page.reload();
  await choose(filters, 'Department', 'HR Team');
  await choose(filters, 'Overtime Period Month', 'November 2026');
  await choose(filters, 'Overtime Period Week', 'November week 3');
  await expect(alex.getByRole('cell').nth(7)).toHaveText('42.5');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('overtime imports a monthly plan, derives actual punches, then requires plan approval before payroll review', async ({ page }) => {
  const date = '2026-11-12';
  await page.goto('/#/overtime/plans');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(date => {
    const key = 'people-hr-dashboard-v1';
    const workspace = JSON.parse(localStorage.getItem(key)!);
    workspace.attendanceDayEndRecords.push({
      id: `EMP-0248:${date}`, date, employeeId: 'EMP-0248', department: 'HR Team', shiftId: 'Day', shift: 'Day',
      checkIn: '08:50', checkOut: '19:00', hours: 10 + 1 / 6, status: 'Approved', attendanceStatus: 'Present', source: 'Recorded attendance',
    });
    localStorage.setItem(key, JSON.stringify(workspace));
  }, date);
  await page.reload();
  const buffer = await writeWorkbook([
    ['Staff No', 'Date', 'Overtime Type', 'Overtime In', 'Overtime Out', 'Approver Staff No', 'Reason'],
    ['EMP-0248', '12/11/2026', 'REG', '18:00', '20:00', 'EMP-0102', 'Checklist automation'],
  ]).toBuffer();
  await page.getByRole('button', { name: 'Upload Excel', exact: true }).click();
  const upload = page.getByRole('dialog', { name: 'Upload overtime plans', exact: true });
  await upload.getByLabel('Excel file', { exact: true }).setInputFiles({
    name: 'monthly-overtime.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer,
  });
  await expect(upload.getByRole('row', { name: /Alex Morgan/ })).toContainText('18:00');
  await upload.getByRole('button', { name: 'Submit plans', exact: true }).click();
  await expect(upload).toBeHidden();
  await page.getByRole('textbox', { name: 'Search overtime plans', exact: true }).fill('Checklist automation');
  const plan = page.getByRole('row', { name: /Alex Morgan/ });
  await expect(plan).toContainText('Pending');

  await page.goto('/#/overtime');
  await page.getByRole('button', { name: 'New overtime request', exact: true }).click();
  const request = page.getByRole('dialog', { name: 'New overtime request', exact: true });
  await choose(request, 'Employee', 'Alex Morgan');
  await request.getByLabel('Overtime date', { exact: true }).fill(date);
  await expect(request.getByRole('status')).toHaveText('1h actual overtime from recorded attendance.');
  await request.getByLabel('Reason for overtime', { exact: true }).fill('Checklist automation actual');
  await request.getByRole('button', { name: 'Submit request', exact: true }).click();
  await expect(request).toBeHidden();
  await page.getByRole('textbox', { name: 'Search overtime requests', exact: true }).fill('Checklist automation actual');
  await page.getByRole('row', { name: /Checklist automation actual/ }).getByRole('button', { name: /^Review overtime request/ }).click();
  const review = page.getByRole('dialog', { name: 'Review overtime request', exact: true });
  await review.getByRole('button', { name: 'Approve request', exact: true }).click();
  await expect(review.getByRole('alert')).toContainText('approve the overtime plan');
  await review.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.goto('/#/overtime/plan-approvals');
  await page.getByRole('textbox', { name: 'Search overtime plans', exact: true }).fill('Checklist automation');
  await plan.getByRole('button', { name: 'Review', exact: true }).click();
  const planReview = page.getByRole('dialog', { name: 'Overtime plan details', exact: true });
  await planReview.getByRole('button', { name: 'Save decision', exact: true }).click();
  await expect(planReview).toBeHidden();

  await page.goto('/#/overtime/pending');
  await page.getByRole('textbox', { name: 'Search overtime requests', exact: true }).fill('Checklist automation actual');
  await page.getByRole('row', { name: /Checklist automation actual/ }).getByRole('button', { name: /^Review overtime request/ }).click();
  await review.getByLabel('Approved actual hours', { exact: true }).fill('0.75');
  await review.getByLabel('Review note (optional)', { exact: true }).fill('Exclude the handover break.');
  await review.getByRole('button', { name: 'Approve request', exact: true }).click();
  await expect(review).toBeHidden();
  await page.reload();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('people-hr-dashboard-v1')!).overtime
    .find((record: { reason: string }) => record.reason === 'Checklist automation actual'));
  expect(saved).toMatchObject({ status: 'Approved', actual: 0.75, originalActual: 1, source: 'attendance', start: '18:00', end: '20:00' });
});

test('Class B overtime comes from approved-plan punches and emergency overtime creates a pending plan', async ({ page }) => {
  const date = '2026-11-12';
  await page.goto('/#/overtime/plans');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(date => {
    const key = 'people-hr-dashboard-v1';
    const workspace = JSON.parse(localStorage.getItem(key)!);
    workspace.overtimePlans.push({ id: 'OTP-CLASS-B', employeeId: 'EMP-0301', date, start: '16:00', end: '18:00', hours: 2,
      approverId: 'EMP-0102', reason: 'Water treatment support', status: 'Approved', overtimeTypeId: 'T1', overtimeTypeName: 'Regular overtime' });
    workspace.attendanceDayEndRecords.push({ id: `EMP-0301:${date}`, employeeId: 'EMP-0301', department: 'Water Section',
      date, shiftId: 'Early', shift: 'Early', checkIn: '06:50', checkOut: '17:30', hours: 10 + 2 / 3,
      status: 'Approved', attendanceStatus: 'Present', source: 'Recorded attendance' });
    localStorage.setItem(key, JSON.stringify(workspace));
  }, date);
  await page.reload();
  await page.getByRole('textbox', { name: 'Search overtime plans', exact: true }).fill('OTP-CLASS-B');
  await page.getByRole('row', { name: /OTP-CLASS-B/ }).getByRole('button', { name: 'View', exact: true }).click();
  const plan = page.getByRole('dialog', { name: 'Overtime plan details', exact: true });
  await expect(plan.getByText('1.5 hours within the approved plan window.', { exact: true })).toBeVisible();
  await plan.getByRole('button', { name: 'Submit actual attendance hours', exact: true }).click();

  await page.goto('/#/overtime');
  await page.getByRole('button', { name: 'New overtime request', exact: true }).click();
  const request = page.getByRole('dialog', { name: 'New overtime request', exact: true });
  await request.getByRole('combobox', { name: 'Employee', exact: true }).fill('Liam Brooks');
  await expect(request.getByRole('option', { name: /Liam Brooks/ })).toHaveCount(0);
  await choose(request, 'Employee', 'Alex Morgan');
  await request.getByLabel('Overtime date', { exact: true }).fill('2026-11-23');
  await choose(request, 'Emergency overtime type', 'Regular overtime');
  await expect(request.getByText('18:00', { exact: true })).toBeVisible();
  await expect(request.getByText('21:00', { exact: true })).toBeVisible();
  await request.getByLabel('Actual hours', { exact: true }).fill('1.5');
  await request.getByLabel('Reason for overtime', { exact: true }).fill('Emergency system handover');
  await request.getByRole('button', { name: 'Submit request', exact: true }).click();
  await expect(request).toBeHidden();

  const saved = await page.evaluate(() => {
    const workspace = JSON.parse(localStorage.getItem('people-hr-dashboard-v1')!);
    const classB = workspace.overtime.find((record: { planId: string }) => record.planId === 'OTP-CLASS-B');
    const emergency = workspace.overtime.find((record: { reason: string }) => record.reason === 'Emergency system handover');
    return { classB, emergency, plan: workspace.overtimePlans.find((record: { id: string }) => record.id === emergency.planId) };
  });
  expect(saved.classB).toMatchObject({ actual: 1.5, source: 'attendance', status: 'Pending' });
  expect(saved.emergency).toMatchObject({ actual: 1.5, status: 'Pending' });
  expect(saved.plan).toMatchObject({ emergency: true, status: 'Pending', approverId: 'EMP-0102', start: '18:00', end: '21:00' });

  await page.goto('/#/overtime/plan-approvals');
  await page.getByRole('textbox', { name: 'Search overtime plans', exact: true }).fill('Emergency system handover');
  await page.getByRole('row', { name: /Alex Morgan/ }).getByRole('button', { name: 'Review', exact: true }).click();
  const planReview = page.getByRole('dialog', { name: 'Overtime plan details', exact: true });
  await choose(planReview, 'Decision', 'Return for revision');
  await planReview.getByRole('textbox', { name: 'Reason', exact: true }).fill('Confirm the handover timing.');
  await planReview.getByRole('button', { name: 'Save decision', exact: true }).click();
  await expect(planReview).toBeHidden();

  await page.goto('/#/overtime');
  await page.getByRole('textbox', { name: 'Search overtime requests', exact: true }).fill('Emergency system handover');
  const returned = page.getByRole('row', { name: /Emergency system handover/ });
  await expect(returned).toContainText('Returned');
  await returned.getByRole('button', { name: /^View overtime request/ }).click();
  const details = page.getByRole('dialog', { name: 'Overtime request details' });
  await expect(details).toContainText('Confirm the handover timing.');
  await details.getByRole('button', { name: 'Close details', exact: true }).click();
  await page.getByRole('button', { name: 'New overtime request', exact: true }).click();
  await choose(request, 'Employee', 'Alex Morgan');
  await request.getByLabel('Overtime date', { exact: true }).fill('2026-11-23');
  await choose(request, 'Emergency overtime type', 'Regular overtime');
  await request.getByLabel('Actual hours', { exact: true }).fill('1.5');
  await request.getByLabel('Reason for overtime', { exact: true }).fill('Revised system handover timing');
  await request.getByRole('button', { name: 'Submit request', exact: true }).click();
  await expect(request).toBeHidden();
  await page.getByRole('textbox', { name: 'Search overtime requests', exact: true }).fill('Revised system handover timing');
  await expect(page.getByRole('row', { name: /Revised system handover timing/ })).toContainText('Pending');
});
