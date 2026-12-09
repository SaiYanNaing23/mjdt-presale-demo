import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';
import { createPasswordCredential } from '../src/accessControl';

test('item 19 Staff Movement History previews an organization and exports only visible movement details', async ({ page }) => {
  const workspaceKey = 'people-hr-dashboard-v1';
  const sessionKey = 'people-hr-demo-session';
  const password = 'People-Movement-Report-2026';
  const credential = await createPasswordCredential(password);
  await page.goto('/#/employees/movement-report');
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), workspaceKey);
  await page.evaluate(({ key, credential }) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    const alex = data.employees.find((employee: { id: string }) => employee.id === 'EMP-0248');
    const sarah = data.employees.find((employee: { id: string }) => employee.id === 'EMP-0102');
    alex.staffNo = '2';
    sarah.staffNo = '10';
    data.userAccountOverrides[alex.id] = { credential,
      dataAccessPolicy: { showSalary: false, authorizedApprove: false, restrictedPayrollPositions: [] } };
    data.organizationGroups.push(
      { id: 'demo-movement-company', kind: 'company', name: 'STUDIO', description: 'Studio Operations', serialNumber: '2.00', profile: {} },
      { id: 'demo-movement-branch', kind: 'branch', name: 'HARBOR', description: 'Harbor Branch', parentId: 'demo-movement-company' },
    );
    data.organization.find((department: { name: string }) => department.name === 'Finance & Account Dept').parentId = 'demo-movement-branch';
    data.staffMovements = [
      { id: 'report-movement-sarah', kind: 'promotion', employeeId: sarah.id, order: 'MOV-1', date: '2026-11-01', notes: '',
        before: { department: 'HR Team', role: 'Team Lead', salary: 900000 },
        after: { department: 'HR Team', role: 'HR Manager', salary: 1000000 } },
      { id: 'report-movement-alex-10', kind: 'transfer', employeeId: alex.id, order: 'MOV-10', date: '2026-11-03', notes: '',
        before: { department: 'HR Team', role: 'HR Executive', salary: 7654321 },
        after: { department: 'Finance & Account Dept', role: 'Accountant', salary: 7654321 } },
      { id: 'report-movement-alex-2', kind: 'designation-change', employeeId: alex.id, order: 'MOV-2', date: '2026-11-02', notes: '',
        before: { department: 'HR Team', role: 'HR Associate', salary: 7654321 },
        after: { department: 'HR Team', role: 'HR Executive', salary: 7654321 } },
      { id: 'report-movement-finance', kind: 'salary-change', employeeId: 'EMP-0115', order: 'MOV-FIN', date: '2026-11-08', notes: '',
        before: { department: 'Finance & Account Dept', role: 'Finance Manager', salary: 700000 },
        after: { department: 'Finance & Account Dept', role: 'Finance Manager', salary: 800000 } },
    ];
    localStorage.setItem(key, JSON.stringify(data));
  }, { key: workspaceKey, credential });
  await page.reload();
  const filters = page.getByRole('form', { name: 'Staff Movement History filters' });
  const preview = page.getByRole('region', { name: 'Staff Movement History preview', exact: true });
  const table = preview.getByRole('table');
  const organization = filters.getByRole('combobox', { name: 'Organization', exact: true });
  const previewButton = filters.getByRole('button', { name: 'Preview', exact: true });
  const exportButton = preview.getByRole('button', { name: 'Export', exact: true });
  async function chooseOrganization(name: string) {
    await organization.fill(name);
    await page.getByRole('option', { name, exact: true }).click();
  }
  async function exportReport(format: 'Excel' | 'PDF' | 'Word') {
    const pending = page.waitForEvent('download');
    await exportButton.click();
    await page.getByRole('menuitem', { name: format, exact: true }).click();
    return pending;
  }

  await expect(preview).toHaveCount(0);
  await previewButton.click();
  await expect(filters.getByRole('alert')).toHaveText('Choose an organization.');
  await chooseOrganization('HR Team');
  await previewButton.click();
  await expect(preview.getByRole('img', { name: 'Company logo' })).toBeVisible();
  await expect(table.getByRole('columnheader')).toHaveText(['Staff No', 'Staff Name', 'Order No', 'Old Position',
    'New Position', 'Old Department', 'New Department', 'Old Basic Pay', 'New Basic Pay', 'Title', 'Effective Date']);
  await expect(table.locator('tbody tr td:nth-child(3)')).toHaveText(['MOV-2', 'MOV-10', 'MOV-1']);
  const transfer = table.getByRole('row', { name: /MOV-10/ });
  await expect(transfer).toContainText('HR Executive');
  await expect(transfer).toContainText('Accountant');
  await expect(transfer).toContainText('7,654,321');
  await expect(transfer).toContainText('3 Nov 2026');
  expect((await exportReport('Excel')).suggestedFilename()).toBe('staff-movement-history.xlsx');
  expect((await exportReport('PDF')).suggestedFilename()).toBe('staff-movement-history.pdf');
  const word = await exportReport('Word');
  const doc = strFromU8(unzipSync(await readFile((await word.path())!))['word/document.xml']);
  expect(doc).toContain('MOV-10');
  expect(doc).toContain('>MOV-1<');
  expect(doc).not.toContain('MOV-FIN');

  await chooseOrganization('Finance & Account Dept');
  await expect(preview).toHaveCount(0);
  await previewButton.click();
  await expect(table.locator('tbody tr td:nth-child(3)')).toHaveText(['MOV-10', 'MOV-FIN']);
  await chooseOrganization('Harbor Branch · Branch');
  await previewButton.click();
  await expect(preview.getByText('Studio Operations', { exact: true })).toBeVisible();
  await expect(table.locator('tbody tr td:nth-child(3)')).toHaveText(['MOV-10', 'MOV-FIN']);
  await chooseOrganization('Studio Operations · Company');
  await previewButton.click();
  await expect(table.locator('tbody tr td:nth-child(3)')).toHaveText(['MOV-10', 'MOV-FIN']);
  await filters.getByRole('button', { name: 'Clear filters' }).click();
  await expect(preview).toHaveCount(0);

  await page.evaluate(key => sessionStorage.setItem(key, ''), sessionKey);
  await page.reload();
  await page.getByLabel('Username', { exact: true }).fill('emp-0248');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await chooseOrganization('HR Team');
  await previewButton.click();
  await expect(table.locator('tbody tr td:nth-child(3)')).toHaveText(['MOV-2', 'MOV-10']);
  await expect(table.getByRole('columnheader', { name: /Basic Pay/ })).toHaveCount(0);
  const scopedWord = await exportReport('Word');
  const scopedDoc = strFromU8(unzipSync(await readFile((await scopedWord.path())!))['word/document.xml']);
  expect(scopedDoc).toContain('MOV-10');
  expect(scopedDoc).not.toMatch(/Basic Pay|7654321|Sarah Chen/);
});

for (const { path, title, heading } of [
  { path: 'employees/staff-report/detail', title: 'Staff Detail Information', heading: 'Contact address' },
  { path: 'employees/staff-report/property', title: 'Property Listing', heading: 'Returned date' },
  { path: 'employees/staff-report/award', title: 'Award Listing', heading: 'Award amount (MMK)' },
  { path: 'employees/staff-report/disciplinary', title: 'Disciplinary Listing', heading: 'Order No.' },
  { path: 'employees/staff-report/work-experience', title: 'Working Experience Listing', heading: 'Previous basic pay (MMK)' },
  { path: 'employees/staff-report/travel', title: 'Staff Travel', heading: 'Travel amount (MMK)' },
  { path: 'employees/training-report/year', title: 'Training Report By Year', heading: 'Training hours' },
]) {
  test(`${title} uses the workbook preview and export workflow`, async ({ page }) => {
    await page.goto('/#/' + path);
    const preview = page.getByRole('region', { name: `${title} preview`, exact: true });
    await expect(preview).toHaveCount(0);
    if (title === 'Property Listing') await page.getByRole('button', { name: 'Use sample filters', exact: true }).click();
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await expect(preview.getByRole('columnheader', { name: heading, exact: true })).toBeVisible();
    await expect(preview.locator('tbody tr').first()).toBeVisible();
    await preview.getByRole('button', { name: 'Export', exact: true }).click();
    await expect(page.getByRole('menuitem')).toHaveText(['Excel', 'PDF', 'Word']);
  });
}

test('workbook training report filters Internal and External records before preview', async ({ page }) => {
  await page.goto('/#/employees/training-report/year');
  await page.getByRole('combobox', { name: 'Training type', exact: true }).fill('Internal');
  await page.getByRole('option', { name: 'Internal', exact: true }).click();
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const table = page.getByRole('table', { name: 'Training Report By Year records', exact: true });
  await expect(table.getByRole('cell', { name: 'Internal', exact: true }).first()).toBeVisible();
  await expect(table.getByRole('cell', { name: 'External', exact: true })).toHaveCount(0);
});

test('Staff Detail previews and exports only the selected employee’s permitted linked sections', async ({ page }) => {
  const workspaceKey = 'people-hr-dashboard-v1';
  const sessionKey = 'people-hr-demo-session';
  const password = 'People-Staff-Report-2026';
  const credential = await createPasswordCredential(password);
  await page.goto('/#/employees/staff-report/detail');
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), workspaceKey);
  await page.evaluate(({ key, credential }) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.userAccountOverrides['EMP-0248'] = { credential,
      dataAccessPolicy: { showSalary: false, authorizedApprove: false, restrictedPayrollPositions: [] } };
    data.staffOperations.unshift({ id: 'staff-report-travel-fixture', register: 'travel', employeeId: 'EMP-0248', details: {
      place: 'Domestic', destination: 'Fictional training centre', from: '2026-11-05', to: '2026-11-06', amount: '76543',
    } });
    localStorage.setItem(key, JSON.stringify(data));
  }, { key: workspaceKey, credential });
  await page.reload();

  const preview = page.getByRole('region', { name: 'Staff Detail Information preview', exact: true });
  async function previewSelectedStaff() {
    const staffNo = page.getByRole('combobox', { name: 'Staff No', exact: true });
    await staffNo.fill('Alex Morgan');
    await page.getByRole('option', { name: /Alex Morgan/ }).click();
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
  }
  await previewSelectedStaff();
  await expect(preview.getByRole('heading', { level: 3 })).toHaveText(['Family information', 'Service history',
    'Work experience', 'Education and qualifications', 'Awards', 'Disciplinary records', 'Training', 'Travel']);
  await expect(preview.getByRole('region', { name: 'Family information table' })).toContainText('Jamie Morgan');
  await expect(preview.getByRole('region', { name: 'Education and qualifications table' })).toContainText('Human resources');
  await expect(preview.getByRole('region', { name: 'Training table' })).toContainText('Workplace induction');
  await expect(preview.getByRole('region', { name: 'Travel table' })).toContainText('76,543');
  await expect(preview).not.toContainText('Olivia Tan');

  const download = page.waitForEvent('download');
  await preview.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Word' }).click();
  const file = await download;
  const doc = strFromU8(unzipSync(await readFile((await file.path())!))['word/document.xml']);
  expect(doc).toContain('Jamie Morgan');
  expect(doc).toContain('Fictional training centre');
  expect(doc).not.toContain('Olivia Tan');

  await page.evaluate(key => sessionStorage.setItem(key, ''), sessionKey);
  await page.reload();
  await page.getByLabel('Username', { exact: true }).fill('emp-0248');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await previewSelectedStaff();
  await expect(preview.getByRole('region', { name: 'Travel table' })).toContainText('Fictional training centre');
  await expect(preview.getByRole('columnheader', { name: /Basic pay|amount \(MMK\)/i })).toHaveCount(0);
  await expect(preview).not.toContainText('76,543');
});

test('item 18 previews scoped contract alerts by expiry and downloads branded Excel, PDF and Word', async ({ page }) => {
  const path = '/#/employees/staff-report/contract-alerts';
  const workspaceKey = 'people-hr-dashboard-v1';
  const sessionKey = 'people-hr-demo-session';
  const password = 'People-Contract-Report-2026';
  const credential = await createPasswordCredential(password);
  await page.clock.setFixedTime(new Date('2026-12-01T02:30:00Z'));
  await page.goto(path);
  const filters = page.getByRole('form', { name: 'Contract Alert Report filters', exact: true });
  const preview = page.getByRole('region', { name: 'Contract Alert Report preview', exact: true });
  await expect(preview).toHaveCount(0);
  await filters.getByLabel('Expiry from', { exact: true }).fill('2026-11-25');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(filters.getByRole('alert')).toContainText('Choose a valid contract expiry date range.');
  await expect(preview).toHaveCount(0);
  await page.getByRole('button', { name: 'Use sample filters', exact: true }).click();
  await expect(filters.getByLabel('Expiry from', { exact: true })).toHaveValue('2026-11-25');
  await expect(filters.getByLabel('Expiry to', { exact: true })).toHaveValue('2026-11-25');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.getByRole('img', { name: 'Company logo' })).toBeVisible();
  const rows = preview.locator('tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Alex Morgan');
  await expect(rows.first()).toContainText('18 Nov 2026');
  await expect(rows.first()).toContainText('Alert active');

  for (const [label, extension] of [['Excel', 'xlsx'], ['PDF', 'pdf'], ['Word', 'docx']]) {
    const downloading = page.waitForEvent('download');
    await preview.getByRole('button', { name: 'Export', exact: true }).click();
    await page.getByRole('menuitem', { name: label, exact: true }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe(`contract-alert-report.${extension}`);
    const file = await readFile((await download.path())!);
    if (extension === 'pdf') {
      expect(file.subarray(0, 5).toString()).toBe('%PDF-');
    } else {
      const entries = unzipSync(file);
      const contents = Object.entries(entries).filter(([name]) => /(?:sharedStrings|sheet1|document)\.xml$/.test(name))
        .map(([, xml]) => strFromU8(xml)).join('');
      expect(contents).toContain('Alex Morgan');
      expect(contents).not.toContain('Sarah Chen');
      expect(Object.keys(entries).some(name => name.includes('/media/'))).toBe(true);
    }
  }

  await page.evaluate(({ workspaceKey, sessionKey, credential }) => {
    const data = JSON.parse(localStorage.getItem(workspaceKey)!);
    data.userAccountOverrides['EMP-0248'] = { credential };
    localStorage.setItem(workspaceKey, JSON.stringify(data));
    sessionStorage.setItem(sessionKey, '');
  }, { workspaceKey, sessionKey, credential });
  await page.reload();
  await page.getByLabel('Username', { exact: true }).fill('emp-0248');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Alex Morgan');
  await expect(preview).not.toContainText('Sarah Chen');
});

test('item 19 previews and exports the inclusive Staff No range for legacy staff operation reports', async ({ page }) => {
  const workspaceKey = 'people-hr-dashboard-v1';
  await page.goto('/#/employees/staff-report/award');
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), workspaceKey);
  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    const awardType = data.employeeCodeRecords['award-type'][0].id;
    data.staffOperations = data.staffOperations.filter((record: { register: string }) => record.register !== 'award');
    for (const [employeeId, staffNo, description] of [
      ['EMP-0248', '2', 'Range award for staff two'], ['EMP-0102', '10', 'Range award for staff ten'],
      ['EMP-0115', '100', 'Range award for staff one hundred'],
    ]) {
      const employee = data.employees.find((item: { id: string }) => item.id === employeeId);
      employee.staffNo = staffNo;
      data.staffOperations.push({ id: `report-award-${staffNo}`, employeeId, register: 'award',
        details: { type: awardType, date: '2026-11-04', description, amount: '25000' } });
    }
    localStorage.setItem(key, JSON.stringify(data));
  }, workspaceKey);
  await page.reload();
  const form = page.getByRole('form', { name: 'Award Listing filters' });
  const preview = page.getByRole('region', { name: 'Award Listing preview' });
  const run = form.getByRole('button', { name: 'Preview', exact: true });
  async function chooseStaff(label: string, search: string, name: string) {
    const field = form.getByRole('combobox', { name: label, exact: true });
    await field.click();
    await field.fill(search);
    await page.getByRole('option', { name, exact: true }).click();
  }
  await expect(preview).toHaveCount(0);
  await chooseStaff('From Staff No', '100', 'Daniel Lee · 100');
  await run.click();
  await expect(form.getByRole('alert')).toContainText('Choose both From Staff No and To Staff No.');
  await expect(preview).toHaveCount(0);
  await chooseStaff('To Staff No', '10', 'Sarah Chen · 10');
  await run.click();
  await expect(form.getByRole('alert')).toContainText('To Staff No must be on or after From Staff No.');
  await expect(preview).toHaveCount(0);
  await chooseStaff('From Staff No', '2', 'Alex Morgan · 2');
  await run.click();
  await expect(preview.locator('tbody tr')).toHaveCount(2);
  await expect(preview).toContainText('Range award for staff two');
  await expect(preview).toContainText('Range award for staff ten');
  await expect(preview).not.toContainText('Range award for staff one hundred');

  const downloading = page.waitForEvent('download');
  await preview.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Excel', exact: true }).click();
  const download = await downloading;
  const entries = unzipSync(await readFile((await download.path())!));
  const document = Object.entries(entries).filter(([name]) => /(?:sharedStrings|sheet1)\.xml$/.test(name))
    .map(([, xml]) => strFromU8(xml)).join('');
  expect(document).toContain('From Staff No: 2');
  expect(document).toContain('To Staff No: 10');
  expect(document).toContain('Range award for staff ten');
  expect(document).not.toContain('Range award for staff one hundred');
  await form.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await expect(preview).toHaveCount(0);
  await run.click();
  await expect(preview.locator('tbody tr')).toHaveCount(3);

  for (const report of ['disciplinary', 'work-experience']) {
    await page.goto(`/#/employees/staff-report/${report}`);
    await expect(page.getByRole('combobox', { name: 'From Staff No', exact: true })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'To Staff No', exact: true })).toBeVisible();
  }
});

test('item 19 Property Listing requires both Staff No boundaries and exports assets inside the selected range', async ({ page }) => {
  const workspaceKey = 'people-hr-dashboard-v1';
  await page.goto('/#/employees/staff-report/property');
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), workspaceKey);
  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    for (const [employeeId, staffNo, tag, returned] of [
      ['EMP-0248', '2', 'PROP-RANGE-02', ''], ['EMP-0102', '10', 'PROP-RANGE-10', '2026-11-21'],
      ['EMP-0115', '100', 'PROP-RANGE-100', ''],
    ]) {
      const employee = data.employees.find((item: { id: string }) => item.id === employeeId);
      employee.staffNo = staffNo;
      employee.assets = [{ id: tag, asset: 'Demo laptop', assetTag: tag, issued: '2026-11-10', returned: returned || undefined }];
    }
    localStorage.setItem(key, JSON.stringify(data));
  }, workspaceKey);
  await page.reload();
  const form = page.getByRole('form', { name: 'Property Listing filters' });
  const preview = page.getByRole('region', { name: 'Property Listing preview' });
  const run = form.getByRole('button', { name: 'Preview', exact: true });
  async function choose(label: string, option: string) {
    const field = form.getByRole('combobox', { name: label, exact: true });
    await field.click();
    await field.fill(option);
    await page.getByRole('option', { name: option, exact: true }).click();
  }
  await run.click();
  await expect(form.getByRole('alert')).toContainText('Choose both From Staff No and To Staff No.');
  await expect(preview).toHaveCount(0);
  await choose('From Staff No', '2 · Alex Morgan');
  await choose('To Staff No', '10 · Sarah Chen');
  await run.click();
  await expect(preview.locator('tbody tr')).toHaveCount(2);
  await expect(preview.getByRole('row', { name: /PROP-RANGE-02/ })).toContainText('Still issued');
  await expect(preview.getByRole('row', { name: /PROP-RANGE-10/ })).toContainText('21 Nov 2026');
  await expect(preview).not.toContainText('PROP-RANGE-100');

  const downloading = page.waitForEvent('download');
  await preview.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Word', exact: true }).click();
  const download = await downloading;
  const packageXml = strFromU8(unzipSync(await readFile((await download.path())!))['word/document.xml']);
  expect(packageXml).toContain('From Staff No: 2');
  expect(packageXml).toContain('To Staff No: 10');
  expect(packageXml).toContain('PROP-RANGE-10');
  expect(packageXml).not.toContain('PROP-RANGE-100');

  await choose('Department', 'Finance & Account Dept');
  await expect(preview).toHaveCount(0);
  await expect(form.getByRole('combobox', { name: 'From Staff No', exact: true })).toHaveValue('');
  await expect(form.getByRole('combobox', { name: 'To Staff No', exact: true })).toHaveValue('');
});

test('item 19 General Rule applies Department, Post, Race and explicit age date to the branded preview and export', async ({ page }) => {
  const workspaceKey = 'people-hr-dashboard-v1';
  await page.goto('/#/employees/reports');
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), workspaceKey);
  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    const employees = new Map(data.employees.map((person: { id: string; role: string; race: string; dateOfBirth: string }) => [person.id, person]));
    const race = (name: string) => data.employeeRaces.find((item: { name: string }) => item.name === name).id;
    Object.assign(employees.get('EMP-0248')!, { role: 'HR Executive', race: race('Bamar'), dateOfBirth: '1990-06-15' });
    Object.assign(employees.get('EMP-0102')!, { role: 'HR Manager', race: race('Kayin'), dateOfBirth: '1990-06-10' });
    Object.assign(employees.get('EMP-0115')!, { role: 'HR Executive', race: race('Bamar'), dateOfBirth: '1990-06-15' });
    localStorage.setItem(key, JSON.stringify(data));
  }, workspaceKey);
  await page.reload();
  const title = 'Staff Information Listing By General Rule';
  const form = page.getByRole('form', { name: `${title} filters` });
  const preview = page.getByRole('region', { name: `${title} preview` });
  const run = form.getByRole('button', { name: 'Preview', exact: true });
  async function choose(label: string, option: string) {
    const field = form.getByRole('combobox', { name: label, exact: true });
    await field.click();
    await field.fill(option);
    await page.getByRole('option', { name: option, exact: true }).click();
  }
  await expect(preview).toHaveCount(0);
  await choose('Department', 'HR Team');
  await choose('Post', 'HR Executive');
  await choose('Race', 'Bamar');
  await form.getByRole('spinbutton', { name: 'Age in years' }).fill('35');
  await form.getByLabel('Age as of', { exact: true }).fill('2026-06-14');
  await run.click();
  await expect(preview.getByRole('img', { name: 'Company logo' })).toBeVisible();
  await expect(preview.locator('tbody tr')).toHaveCount(1);
  await expect(preview.getByRole('cell', { name: 'Alex Morgan', exact: true })).toBeVisible();
  await expect(preview.getByRole('cell', { name: '15 Jun 1990', exact: true })).toBeVisible();
  await expect(preview.getByRole('cell', { name: 'Daniel Lee', exact: true })).toHaveCount(0);

  await form.getByLabel('Age as of', { exact: true }).fill('2026-06-15');
  await expect(preview).toHaveCount(0);
  await run.click();
  await expect(preview.getByText('No matching records.', { exact: true })).toBeVisible();

  await choose('Post rule', 'Not equal');
  await choose('Race rule', 'Not equal');
  await choose('Age rule', 'Greater than or equal to');
  await run.click();
  await expect(preview.locator('tbody tr')).toHaveCount(1);
  await expect(preview.getByRole('cell', { name: 'Sarah Chen', exact: true })).toBeVisible();
  await expect(preview.getByRole('cell', { name: 'Alex Morgan', exact: true })).toHaveCount(0);

  const downloading = page.waitForEvent('download');
  await preview.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Word', exact: true }).click();
  const download = await downloading;
  const reportXml = strFromU8(unzipSync(await readFile((await download.path())!))['word/document.xml']);
  expect(reportXml).toContain('Sarah Chen');
  expect(reportXml).not.toContain('Alex Morgan');
  expect(reportXml).toContain('Age as of:');
});
