import { expect, test, type Locator } from '@playwright/test';

async function choose(form: Locator, label: string, search: string, option: RegExp) {
  await form.getByRole('combobox', { name: label, exact: true }).fill(search);
  await form.getByRole('option', { name: option }).click();
}

async function expectRecordDates(row: Locator, created: string, updated: string) {
  const headings = await row.locator('xpath=ancestor::table').getByRole('columnheader').allTextContents();
  const cells = row.getByRole('cell');
  expect(headings).toEqual(expect.arrayContaining(['Created date', 'Updated date']));
  await expect(cells.nth(headings.indexOf('Created date'))).toHaveText(created);
  await expect(cells.nth(headings.indexOf('Updated date'))).toHaveText(updated);
}

test('Employee profile Work Experience previews scoped draft edits until the final Save', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T02:30:00Z'));
  await page.goto('/#/employees/work-experience');
  await expect(page.getByRole('table', { name: 'Employees', exact: true })).toBeVisible();
  const navigation = page.getByRole('navigation', { name: 'Workspace modules' });
  for (const label of ['Employees', 'Staff Information']) {
    const group = navigation.getByRole('button', { name: label, exact: true });
    if (await group.getAttribute('aria-expanded') !== 'true') await group.click();
  }
  await expect(navigation.getByRole('link', { name: 'Staff basic info', exact: true })).toBeVisible();
  await expect(navigation.getByRole('link', { name: 'Work Experience', exact: true })).toHaveCount(0);
  await navigation.getByRole('link', { name: 'Staff basic info', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });

  const workspaceKey = 'people-hr-dashboard-v1';
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), workspaceKey);
  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    delete data.workExperienceSamplesAdded;
    data.staffOperations = [
      { id: 'saved-experience', register: 'work-experience', employeeId: 'EMP-0248',
        details: { company: 'Saved demo company', position: 'Associate', from: '2020-01-01' },
        createdAt: '2021-06-15T11:30:45+06:30', updatedAt: '2021-07-01T09:30:00+06:30' },
      { id: 'other-employee-experience', register: 'work-experience', employeeId: 'EMP-0102',
        details: { company: 'Other profile employer', position: 'Specialist', from: '2018-02-01' } },
    ];
    localStorage.setItem(key, JSON.stringify(data));
  }, workspaceKey);
  await page.reload();
  await page.getByRole('textbox', { name: 'Search employees', exact: true }).fill('Alex Morgan');
  await page.getByRole('link', { name: 'Alex Morgan', exact: true }).click();
  const tab = page.getByRole('tab', { name: 'Work Experience', exact: true });
  const personal = page.getByRole('tab', { name: 'Personal details', exact: true });
  const saveChanges = page.getByRole('button', { name: 'Save changes', exact: true });
  const table = page.getByRole('table', { name: 'Work Experience records', exact: true });
  const saved = table.getByRole('row', { name: /Saved demo company/ });
  const added = table.getByRole('row', { name: /New demo company/ });
  const savedProfile = () => page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    const employee = data.employees.find((item: { id: string }) => item.id === 'EMP-0248');
    const records: { id: string; employeeId: string; register: string; details: Record<string, string> }[] = data.staffOperations;
    const experience = records.filter(record => record.employeeId === 'EMP-0248' && record.register === 'work-experience');
    return {
      email: employee.email,
      companies: experience.map(record => record.details.company).sort(),
      notes: experience.find(record => record.id === 'saved-experience')?.details.notes ?? '',
    };
  }, workspaceKey);
  const baseline = await savedProfile();
  await tab.click();
  await expect(table.locator('tbody tr')).toHaveCount(1);
  expect(await table.getByRole('columnheader').allTextContents()).toEqual([
    'Company', 'Previous position', 'Start date', 'End date', 'Created Date', 'Updated Date', 'Details',
  ]);
  await expect(saved).toContainText('15/06/2021 11:30:45 AM');
  await expect(saved).toContainText('01/07/2021 09:30:00 AM');
  await saved.getByRole('button', { name: 'View work experience for Alex Morgan', exact: true }).click();
  const details = page.getByRole('dialog', { name: 'Work Experience details', exact: true });
  await details.getByRole('button', { name: 'Edit', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit work experience', exact: true });
  await edit.getByRole('textbox', { name: 'Notes', exact: true }).fill('Demo note');
  await edit.getByRole('button', { name: 'Apply to draft', exact: true }).click();
  await expect(edit).toBeHidden();

  await page.getByRole('button', { name: 'Add work experience', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add work experience', exact: true });
  await expect(add.getByRole('combobox', { name: 'Employee', exact: true })).toHaveCount(0);
  await add.getByRole('textbox', { name: 'Company', exact: true }).fill('New demo company');
  await add.getByRole('textbox', { name: 'Previous position', exact: true }).fill('Analyst');
  await add.getByLabel('Start date', { exact: true }).fill('2022-10-01');
  await add.getByRole('button', { name: 'Add to draft', exact: true }).click();
  await expect(add).toBeHidden();
  await expect(added).toBeVisible();
  expect(await savedProfile()).toEqual(baseline);

  await personal.click();
  const draftEmail = 'alex.work-history@studio.demo';
  const email = page.getByRole('tabpanel', { name: 'Personal details', exact: true })
    .getByRole('textbox', { name: 'အလုပ်အီးမေးလ်', exact: true });
  await email.fill('invalid-address');
  await tab.click();
  await expect(added).toBeVisible();
  expect(await savedProfile()).toEqual(baseline);
  await saveChanges.click();
  await expect(personal).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('group', { name: 'Profile draft actions' }).getByRole('alert')).toBeVisible();
  expect(await savedProfile()).toEqual(baseline);
  await email.fill(draftEmail);
  await tab.click();
  await expect(added).toBeVisible();
  await saveChanges.click();
  await expect.poll(savedProfile).toEqual({ email: draftEmail, companies: ['New demo company', 'Saved demo company'], notes: 'Demo note' });

  await page.reload();
  await tab.click();
  const search = page.getByRole('searchbox', { name: 'Search work experience', exact: true });
  await search.fill('Saved demo company');
  await expect(added).toHaveCount(0);
  await expect(saved).toContainText('15/06/2021 11:30:45 AM');
  await expect(saved).toContainText('01/12/2026 09:00:00 AM');
  await saved.getByRole('button', { name: 'View work experience for Alex Morgan', exact: true }).click();
  await expect(details).toContainText('Demo note');
  const removeFromDraft = async () => {
    await details.getByRole('button', { name: 'Remove', exact: true }).click();
    await page.getByRole('dialog', { name: 'Remove work experience', exact: true })
      .getByRole('button', { name: 'Remove from draft', exact: true }).click();
  };
  await removeFromDraft();
  await expect(saved).toHaveCount(0);
  expect((await savedProfile()).companies).toContain('Saved demo company');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await tab.click();
  await expect(saved).toBeVisible();
  await saved.getByRole('button', { name: 'View work experience for Alex Morgan', exact: true }).click();
  await removeFromDraft();
  await saveChanges.click();
  await expect.poll(async () => (await savedProfile()).companies).toEqual(['New demo company']);
  await page.reload();
  await tab.click();
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await expect(added).toBeVisible();
  await expect(saved).toHaveCount(0);
  await expect.poll(() => page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    return data.staffOperations.filter((record: { employeeId: string | null }) =>
      record.employeeId?.startsWith('work-experience-staff:')).length;
  }, workspaceKey)).toBe(10);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.goto('/#/employees/profile/EMP-0102');
  await tab.click();
  await expect(table.getByRole('row', { name: /Other profile employer/ })).toBeVisible();
  await expect(added).toHaveCount(0);
});

test('a staff transfer records the destination position and grade in one movement', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T02:30:00Z'));
  await page.goto('/#/employees/code-setup/grade');
  await page.getByRole('button', { name: 'Add grade', exact: true }).click();
  const grade = page.getByRole('dialog', { name: 'Add grade', exact: true });
  await grade.getByRole('textbox', { name: 'Grade code', exact: true }).fill('FIN-3');
  await grade.getByRole('textbox', { name: 'Grade description', exact: true }).fill('Finance grade 3');
  await grade.getByRole('button', { name: /^Save/ }).click();
  await expect(grade).toBeHidden();

  await page.goto('/#/employees/movement/transfer');
  await page.getByRole('button', { name: 'Record movement', exact: true }).click();
  const transfer = page.getByRole('dialog', { name: 'Record Transfer', exact: true });
  await choose(transfer, 'Employee', 'Alex Morgan', /^Alex Morgan/);
  await expect(transfer.getByText('HR Executive', { exact: true })).toBeVisible();
  await expect(transfer.getByRole('combobox', { name: 'Destination position', exact: true })).toHaveValue('Keep current position');
  await choose(transfer, 'Destination department', 'Finance & Account', /^Finance & Account Dept$/);
  await choose(transfer, 'Destination position', 'Accountant', /^Accountant ·/);
  await choose(transfer, 'Destination grade', 'FIN-3', /^Finance grade 3 ·/);
  await transfer.getByLabel('Effective date', { exact: true }).fill('2026-11-28');
  await transfer.getByRole('textbox', { name: 'Order No.', exact: true }).fill('TRANSFER-FIN-1');
  await transfer.getByRole('button', { name: 'Save movement', exact: true }).click();
  await expect(transfer).toBeHidden();
  await page.reload();
  const movement = page.getByRole('row', { name: /TRANSFER-FIN-1/ });
  await expect(movement).toHaveCount(1);
  await expect(movement).toContainText('HR Executive');
  await expect(movement).toContainText('Accountant');
  await expect(movement).toContainText('Finance grade 3');
  await expectRecordDates(movement, '1 Dec 2026, 09:00', 'Not yet updated');

  await page.goto('/#/employees/profile/EMP-0248');
  await page.getByRole('tab', { name: 'Job Information', exact: true }).click();
  const job = page.getByRole('tabpanel');
  await expect(job.getByRole('combobox', { name: 'Department', exact: true })).toHaveValue('Finance & Account Dept');
  await expect(job.getByRole('textbox', { name: 'Position', exact: true })).toHaveValue('Accountant');
  await expect(job.getByRole('combobox', { name: 'Grade', exact: true })).toHaveValue('Finance grade 3');
});

test('staff travel validates the trip range and keeps earlier end-date-only records editable', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T02:30:00Z'));
  await page.goto('/#/employees/travel');
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1'));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.staffOperations.push({ id: 'earlier-travel', register: 'travel', employeeId: 'EMP-0248',
      details: { destination: 'Bago', place: 'Domestic', to: '2026-10-12' } });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  const earlier = page.getByRole('row', { name: /Bago/ });
  await earlier.getByRole('button', { name: /^View travel record/ }).click();
  await page.getByRole('dialog', { name: 'Travel details', exact: true }).getByRole('button', { name: 'Edit', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit travel record', exact: true });
  await expect(edit.getByLabel('From date', { exact: true })).toHaveValue('');
  await edit.getByLabel('Travel purpose', { exact: true }).fill('Staff workshop');
  await edit.getByRole('button', { name: 'Save travel record', exact: true }).click();
  await expect(edit).toBeHidden();
  await expect(earlier).toContainText('Staff workshop');
  await expectRecordDates(earlier, 'Not recorded', '1 Dec 2026, 09:00');

  await page.clock.setFixedTime(new Date('2026-12-01T03:45:00Z'));
  await page.getByRole('button', { name: 'Add travel record', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add travel record', exact: true });
  await choose(add, 'Employee', 'Alex Morgan', /^Alex Morgan/);
  await add.getByRole('textbox', { name: 'Travel place', exact: true }).fill('Domestic');
  await add.getByRole('textbox', { name: 'To location', exact: true }).fill('Mandalay');
  await add.getByLabel('From date', { exact: true }).fill('2026-11-08');
  await add.getByLabel('To date', { exact: true }).fill('2026-11-04');
  await add.getByLabel('Travel purpose', { exact: true }).fill('Site inspection');
  await add.getByRole('button', { name: 'Save travel record', exact: true }).click();
  await expect(add.getByRole('alert')).toContainText('The end date must be on or after the start date.');
  await add.getByLabel('To date', { exact: true }).fill('2026-11-12');
  await add.getByRole('button', { name: 'Save travel record', exact: true }).click();
  await expect(add).toBeHidden();
  await page.reload();
  const current = page.getByRole('row', { name: /Mandalay/ });
  await expect(current).toContainText('8 Nov 2026');
  await expect(current).toContainText('12 Nov 2026');
  await expect(current).toContainText('Site inspection');
  await expectRecordDates(current, '1 Dec 2026, 10:15', 'Not yet updated');
});

test('service history previews dated assignments and combines movements effective on the same day', async ({ page }) => {
  await page.goto('/#/employees/staff-report/service');
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1'));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const employee = data.employees.find((item: { id: string }) => item.id === 'EMP-0248');
    const original = { department: employee.department, role: employee.role, salary: employee.salary };
    const transfer = { ...original, department: 'Finance & Account Dept', role: 'Accountant' };
    const current = { ...transfer, salary: 970000 };
    Object.assign(employee, current, { staffNo: 'FIN-248', employmentEndedOn: '2026-09-01' });
    const actual = { date: '2026-08-02', employeeId: employee.id, order: '', notes: '' };
    data.staffMovements.push(
      { ...actual, id: 'same-day-pay', kind: 'salary-change', before: transfer, after: current },
      { ...actual, id: 'opening-transfer', kind: 'transfer', before: original, after: transfer },
    );
    data.employees.find((item: { id: string }) => item.id === 'EMP-0102').joined = '';
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  const filters = page.getByRole('form', { name: 'Service history filters' });
  const preview = page.getByRole('region', { name: 'Service history preview' });
  await choose(filters, 'Staff no.', 'FIN-248', /Alex Morgan · FIN-248/);
  await expect(preview).toHaveCount(0);
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.getByRole('img', { name: 'Company logo' })).toBeVisible();
  await expect(preview.getByRole('button', { name: 'Export', exact: true })).toBeVisible();
  const rows = preview.locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).getByRole('cell')).toHaveText(['12 Mar 2024', '2 Aug 2026', 'HR Team', 'HR Executive', '850,000']);
  await expect(rows.nth(1).getByRole('cell')).toHaveText(['2 Aug 2026', '1 Sept 2026', 'Finance & Account Dept', 'Accountant', '970,000']);

  await choose(filters, 'Staff no.', 'Sarah Chen', /^Sarah Chen/);
  await expect(preview).toHaveCount(0);
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first().getByRole('cell').first()).toHaveText('Start date pending');
});
