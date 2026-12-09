import { expect, test, type Locator } from '@playwright/test';

async function choose(scope: Locator, label: string, search: string, option: string | RegExp = search) {
  const field = scope.getByRole('combobox', { name: label, exact: true });
  await field.fill(search);
  await scope.getByRole('option', { name: option, exact: typeof option === 'string' }).click();
}

test('staff entry saves a unique staff number, coded appointment and full organization assignment', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/employees');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const workspace = JSON.parse(localStorage.getItem(key)!);
    workspace.employeeCodeRecords.position.push({ id: 'test-people-assistant', code: 'HR-PA', name: 'People Assistant', basicPay: 725000.3 });
    workspace.employees.find((employee: { id: string }) => employee.id === 'EMP-0248').employmentEndedOn = '2026-11-15';
    localStorage.setItem(key, JSON.stringify(workspace));
  });
  await page.reload();
  const main = page.getByRole('main');
  await page.getByRole('button', { name: 'Add employee', exact: true }).click();
  const entry = page.getByRole('dialog', { name: 'Add employee', exact: true });
  const staffNo = entry.getByLabel('Staff no.', { exact: true });
  await staffNo.fill(' emp-0248 ');
  await entry.getByLabel('Full name', { exact: true }).fill('Presale People Assistant');
  await entry.getByLabel('Email address', { exact: true }).fill('presale-assistant@example.test');
  await choose(entry, 'Position code', 'HR-PA', /People Assistant.*HR-PA/);
  await expect(entry.getByLabel('Position', { exact: true })).toHaveValue('People Assistant');
  await expect(entry.getByLabel('Basic salary (MMK)', { exact: true })).toHaveValue('725000');
  await choose(entry, 'Department', 'HR Team');
  await choose(entry, 'Team', 'People Operations Team');
  await choose(entry, 'Section', 'HR Services Section');
  await choose(entry, 'Employment status', 'Probation');
  const save = entry.getByRole('button', { name: 'Add employee', exact: true });
  await save.click();
  await expect(entry.getByRole('alert')).toContainText('This staff number is already in use.');
  await staffNo.fill('MJTD-PA-17');
  await save.click();
  await expect(entry).toBeHidden();
  await page.reload();

  const search = main.getByRole('textbox', { name: 'Search employees', exact: true });
  await search.fill('mjtd-pa-17');
  const row = main.getByRole('row', { name: /Presale People Assistant/ });
  await expect(row).toContainText('MJTD-PA-17');
  await row.getByRole('link', { name: 'Presale People Assistant', exact: true }).click();
  await expect(page).toHaveURL(/#\/employees\/profile\/EMP-\d+$/);
  await main.getByRole('tab', { name: 'Job Information', exact: true }).click();
  const job = main.getByRole('tabpanel', { name: 'Job Information', exact: true });
  await expect(job.getByRole('combobox', { name: 'Department', exact: true })).toHaveValue('HR Team');
  await expect(job.getByRole('combobox', { name: 'Employment status', exact: true })).toHaveValue('Probation');
  await expect(job.getByRole('spinbutton', { name: 'Basic salary (MMK)', exact: true })).toHaveValue('725000');
  await expect(job).toContainText('People Operations Team');
  await expect(job).toContainText('HR Services Section');

  await main.getByRole('link', { name: 'Back to employees', exact: true }).click();
  await search.fill('Alex Morgan');
  await main.getByRole('button', { name: /^Filters/ }).click();
  await choose(main, 'Staff status', 'Active');
  await expect(main.getByRole('row', { name: /Alex Morgan/ })).toHaveCount(0);
  await choose(main, 'Staff status', 'Ended employment');
  await expect(main.getByRole('row', { name: /Alex Morgan/ })).toContainText('Ended employment');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('workspace admin adds staff from a department card', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/organization/departments/');
  const search = page.getByRole('textbox', { name: 'Search departments', exact: true });
  const department = page.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'HR Team', exact: true }),
  });
  await search.fill('HR Team');
  await expect(department).toContainText('2 team members');
  await department.getByRole('button', { name: 'Add employee', exact: true }).click();
  const entry = page.getByRole('dialog', { name: 'Add employee', exact: true });
  await expect(entry.getByRole('textbox', { name: 'Department', exact: true })).toHaveValue('HR Team');
  await expect(entry.getByRole('textbox', { name: 'Department', exact: true })).not.toBeEditable();
  await entry.getByLabel('Full name', { exact: true }).fill('Jamie Rivera');
  await entry.getByLabel('Email address', { exact: true }).fill('jamie.rivera@example.test');
  await entry.getByLabel('Position', { exact: true }).fill('HR Coordinator');
  await entry.getByLabel('Basic salary (MMK)', { exact: true }).fill('720000');
  await entry.getByRole('button', { name: 'Add employee', exact: true }).click();
  await expect(entry).toBeHidden();
  await expect(department).toContainText('3 team members');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.reload();
  await search.fill('HR Team');
  await expect(department).toContainText('3 team members');
  await page.goto('/#/employees');
  await page.getByRole('textbox', { name: 'Search employees', exact: true }).fill('jamie.rivera@example.test');
  const added = page.getByRole('row', { name: /Jamie Rivera/ });
  await expect(added).toContainText('HR Team');
  await expect(added).toContainText('HR Coordinator');
});

test('workspace admin assigns an existing employee from a department card', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/organization/departments/');
  const search = page.getByRole('textbox', { name: 'Search departments', exact: true });
  const card = (name: string) => page.getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) });
  await search.fill('Finance & Account Dept');
  await expect(card('Finance & Account Dept')).toContainText('2 team members');

  await search.fill('HR Team');
  const destination = card('HR Team');
  await expect(destination).toContainText('2 team members');
  await destination.getByRole('button', { name: 'Add existing employee', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add existing employee', exact: true });
  const picker = dialog.getByRole('combobox', { name: 'Employee', exact: true });
  const assign = dialog.getByRole('button', { name: 'Assign employee', exact: true });
  await expect(dialog).toContainText('Transfer an existing employee to HR Team.');
  await expect(assign).toBeDisabled();
  await picker.fill('Alex Morgan');
  await expect(dialog.getByText('No matching options.')).toBeVisible();
  await picker.fill('Daniel Lee');
  await dialog.getByRole('option', { name: /^Daniel Lee · / }).click();
  await expect(dialog).toContainText('Finance & Account Dept');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await assign.click();
  await expect(dialog).toBeHidden();
  await expect(destination).toContainText('3 team members');

  await search.fill('Finance & Account Dept');
  await expect(card('Finance & Account Dept')).toContainText('1 person');
  await page.reload();
  await search.fill('HR Team');
  await expect(destination).toContainText('3 team members');
  await page.goto('/#/employees');
  await page.getByRole('textbox', { name: 'Search employees', exact: true }).fill('Daniel Lee');
  const employee = page.getByRole('row', { name: /Daniel Lee/ });
  await expect(employee).toHaveCount(1);
  await expect(employee).toContainText('HR Team');
  await expect(employee.getByRole('link', { name: 'Daniel Lee', exact: true })).toHaveAttribute('href', '#/employees/profile/EMP-0115');
  const transfer = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('people-hr-dashboard-v1')!);
    return data.staffMovements.find((item: { employeeId: string; kind: string }) => item.employeeId === 'EMP-0115' && item.kind === 'transfer');
  });
  expect(transfer).toMatchObject({ before: { department: 'Finance & Account Dept' }, after: { department: 'HR Team' } });
});
