import { expect, test, type Locator, type Page } from '@playwright/test';

const admin = '/#/settings/system-admin';

async function choose(container: Locator, name: string, search: string, option: string | RegExp = search) {
  const field = container.getByRole('combobox', { name, exact: true });
  await field.click();
  await field.fill(search);
  await container.getByRole('option', { name: option, exact: typeof option === 'string' }).click();
}

async function createProgramRole(page: Page, name: string, path: string, program: string) {
  await page.getByRole('button', { name: 'Add role', exact: true }).click();
  const role = page.getByRole('dialog', { name: 'Add role', exact: true });
  await role.getByLabel('Role name', { exact: true }).fill(name);
  await role.getByRole('button', { name: 'Save role', exact: true }).click();
  await expect(role).toBeHidden();
  await page.getByRole('button', { name: `Manage permission: ${name}`, exact: true }).click();
  const permissions = page.getByRole('dialog', { name: 'Manage Permission', exact: true });
  await permissions.getByRole('searchbox', { name: 'Search programs', exact: true }).fill(path);
  await permissions.getByRole('checkbox', { name: `View ${program}`, exact: true }).check();
  await permissions.getByRole('button', { name: 'Save permissions', exact: true }).click();
  await expect(permissions).toBeHidden();
}

async function openDataAccess(page: Page, name: string) {
  await page.getByRole('searchbox', { name: 'Search users', exact: true }).fill(name);
  await page.getByRole('button', { name: `Actions for ${name}`, exact: true }).click();
  await page.getByRole('menuitem', { name: 'Data access', exact: true }).click();
  return page.getByRole('dialog', { name: 'Manage data access level', exact: true });
}

test('User Management registers an account and combines its role permissions with independent staff access', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(`${admin}/roles`);
  await createProgramRole(page, 'Attendance Register Reader', 'attendance/records', 'Attendance records');
  await createProgramRole(page, 'Leave Register Reader', 'Leave Request', 'Leave Request');

  await page.goto(`${admin}/users`);
  await page.getByRole('button', { name: 'Add user', exact: true }).click();
  const user = page.getByRole('dialog', { name: 'Add user', exact: true });
  const name = 'Demo Register Reader';
  const password = 'Demo-Register-Reader-2026';
  const values = { Username: 'demo-register-reader', 'Full name': name, Email: 'register-reader@example.test',
    Phone: '555-0108', 'NRC number': 'DEMO-USER-008', Designation: 'Records reviewer', Password: password, 'Confirm password': password };
  for (const [field, value] of Object.entries(values)) await user.getByLabel(field, { exact: true }).fill(value);
  await user.getByRole('button', { name: 'Save & View List', exact: true }).click();
  await expect(user).toBeHidden();
  await page.getByRole('searchbox', { name: 'Search users', exact: true }).fill(name);

  const menu = page.getByRole('menu');
  await expect(menu).toBeHidden();
  await page.getByRole('button', { name: `Actions for ${name}`, exact: true }).hover();
  await expect(menu.getByRole('menuitem')).toHaveText(['Assign role', 'Data access', 'Edit']);
  await menu.getByRole('menuitem', { name: 'Assign role', exact: true }).click();
  const roles = page.getByRole('dialog', { name: 'Assign role', exact: true });
  for (const role of ['Attendance Register Reader', 'Leave Register Reader']) await roles.getByRole('checkbox', { name: role, exact: true }).check();
  await roles.getByRole('button', { name: 'Save roles', exact: true }).click();
  await expect(roles).toBeHidden();

  const scope = await openDataAccess(page, name);
  const organization = scope.getByRole('group', { name: 'Select organization level', exact: true });
  await organization.getByRole('button', { name: 'Expand Water Section', exact: true }).click();
  await organization.getByRole('button', { name: 'Expand Water Operations Team', exact: true }).click();
  await organization.getByRole('checkbox', { name: 'Engineering Section', exact: true }).check();
  await scope.getByRole('button', { name: 'Save data access', exact: true }).click();
  await expect(scope).toBeHidden();
  await page.reload();
  await page.getByRole('searchbox', { name: 'Search users', exact: true }).fill(name);
  const row = page.getByRole('row', { name: /Demo Register Reader/ });
  await expect(row).toContainText('Attendance Register Reader');
  await expect(row).toContainText('Leave Register Reader');
  await expect(row).toContainText('Selected staff');
  expect(await page.evaluate(() => localStorage.getItem('people-hr-dashboard-v1'))).not.toContain(password);

  await page.goto(`${admin}/user-detail`);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByLabel('Username', { exact: true }).fill(values.Username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Workspace modules' })).toBeVisible();
  await page.goto('/#/attendance/records');
  await expect(page.getByRole('heading', { name: 'Attendance records', exact: true, level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(page.getByRole('row', { name: /Emily Davis/ }).first()).toBeVisible();
  await expect(page.getByRole('row', { name: /Liam Brooks/ })).toHaveCount(0);
  await page.goto('/#/leave');
  await expect(page.getByRole('heading', { name: 'Leave requests', exact: true, level: 1 })).toBeVisible();
  await page.goto('/#/attendance');
  await expect(page.getByRole('heading', { name: 'Access restricted', exact: true })).toBeVisible();
});

test('company data access includes its branch staff and keeps other companies out of scope', async ({ page }) => {
  const name = 'Sarah Chen';
  const password = 'Demo-Company-Scope-2026';
  await page.goto(`${admin}/users`);
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.organizationGroups.push(
      { id: 'scope-company', kind: 'company', name: 'Demo Company', description: 'Demo Company', serialNumber: '2' },
      { id: 'scope-branch', kind: 'branch', name: 'Demo Branch', description: 'Demo Branch', parentId: 'scope-company' },
    );
    data.organization.find((department: { name: string }) => department.name === 'Water Section').parentId = 'scope-branch';
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();

  const dialog = await openDataAccess(page, name);
  const tree = dialog.getByRole('group', { name: 'Select organization level' });
  await tree.getByRole('checkbox', { name: 'Demo Company', exact: true }).check();
  await expect(tree.getByRole('checkbox', { name: 'Demo Branch', exact: true })).toBeChecked();
  await expect(tree.getByRole('checkbox', { name: 'ACE', exact: true })).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Save data access', exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: `Actions for ${name}`, exact: true }).click();
  await page.getByRole('menuitem', { name: 'Activate', exact: true }).click();
  const activate = page.getByRole('dialog', { name: 'Activate user', exact: true });
  await activate.getByLabel('New password', { exact: true }).fill(password);
  await activate.getByLabel('Confirm password', { exact: true }).fill(password);
  await activate.getByRole('button', { name: 'Activate user', exact: true }).click();
  await expect(activate).toBeHidden();
  await page.goto(`${admin}/user-detail`);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByLabel('Username', { exact: true }).fill('emp-0102');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Workspace modules' })).toBeVisible();
  await page.goto('/#/attendance/records');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(page.getByRole('row', { name: /Emily Davis/ }).first()).toBeVisible();
  await expect(page.getByRole('row', { name: /Daniel Lee/ })).toHaveCount(0);
});

test('Data access level saves organization selections, salary visibility, approval authority, and payroll exclusions', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${admin}/users`);
  const name = 'Sarah Chen';
  const password = 'Demo-Sarah-Review-2026';
  await page.getByRole('searchbox', { name: 'Search users', exact: true }).fill(name);
  await page.getByRole('button', { name: `Actions for ${name}`, exact: true }).click();
  await page.getByRole('menuitem', { name: 'Assign role', exact: true }).click();
  const roles = page.getByRole('dialog', { name: 'Assign role', exact: true });
  await roles.getByRole('checkbox', { name: 'Administrator', exact: true }).check();
  await roles.getByRole('button', { name: 'Save roles', exact: true }).click();
  await expect(roles).toBeHidden();

  const scope = await openDataAccess(page, name);
  const organization = scope.getByRole('group', { name: 'Select organization level', exact: true });
  const department = organization.getByRole('checkbox', { name: 'HR Team', exact: true });
  const team = organization.getByRole('checkbox', { name: 'People Operations Team', exact: true });
  const salary = scope.getByRole('checkbox', { name: 'Show salary information', exact: true });
  const approval = scope.getByRole('checkbox', { name: 'Authorized to approve', exact: true });
  const username = scope.getByRole('textbox', { name: 'Username', exact: true });
  await expect(username).toHaveValue('emp-0102');
  await expect(username).not.toBeEditable();
  await organization.getByRole('button', { name: 'HR Team', exact: true }).click();
  await expect(scope.getByRole('textbox', { name: 'Code', exact: true })).not.toBeEditable();
  await expect(scope.getByRole('textbox', { name: 'Description', exact: true })).not.toBeEditable();
  await expect(scope.getByRole('textbox', { name: 'Code', exact: true })).not.toHaveValue('');
  await department.check();
  const expandDepartment = organization.getByRole('button', { name: 'Expand HR Team', exact: true });
  if (await expandDepartment.count()) await expandDepartment.click();
  await expect(team).toBeChecked();
  await salary.uncheck();
  await approval.uncheck();

  const available = scope.getByRole('group', { name: 'Available positions', exact: true });
  const selected = scope.getByRole('group', { name: 'Selected positions', exact: true });
  const position = (list: Locator) => list.getByRole('checkbox', { name: 'HR Executive', exact: true });
  await scope.getByRole('button', { name: 'Add all positions', exact: true }).click();
  await expect(position(available)).toHaveCount(0);
  await expect(position(selected)).toBeVisible();
  await scope.getByRole('button', { name: 'Remove all positions', exact: true }).click();
  await expect(position(selected)).toHaveCount(0);
  await position(available).check();
  await scope.getByRole('button', { name: 'Add selected positions', exact: true }).click();
  await position(selected).check();
  await scope.getByRole('button', { name: 'Remove selected positions', exact: true }).click();
  await expect(position(available)).toBeVisible();
  await position(available).check();
  await scope.getByRole('button', { name: 'Add selected positions', exact: true }).click();
  await scope.getByRole('button', { name: 'Save data access', exact: true }).click();
  await expect(scope).toBeHidden();

  await page.reload();
  await openDataAccess(page, name);
  await expect(department).toBeChecked();
  await expect(salary).not.toBeChecked();
  await expect(approval).not.toBeChecked();
  await expect(position(selected)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await scope.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.getByRole('button', { name: `Actions for ${name}`, exact: true }).click();
  await page.getByRole('menuitem', { name: 'Activate', exact: true }).click();
  const activate = page.getByRole('dialog', { name: 'Activate user', exact: true });
  await activate.getByLabel('New password', { exact: true }).fill(password);
  await activate.getByLabel('Confirm password', { exact: true }).fill(password);
  await activate.getByRole('button', { name: 'Activate user', exact: true }).click();
  await expect(activate).toBeHidden();
  await page.goto(`${admin}/user-detail`);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByLabel('Username', { exact: true }).fill('emp-0102');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.goto('/#/employees/profile/EMP-0248');
  await page.getByRole('tab', { name: 'Job Information', exact: true }).click();
  const job = page.getByRole('tabpanel', { name: 'Job Information', exact: true });
  await expect(job).toContainText('HR Executive');
  await expect(job.getByRole('spinbutton', { name: 'Basic salary (MMK)', exact: true })).toHaveCount(0);
  await expect(page.getByText('MMK 850,000', { exact: true })).toHaveCount(0);
  await page.goto('/#/leave');
  await expect(page.getByRole('row', { name: /Alex Morgan/ })).toContainText('Pending');
  await expect(page.getByRole('button', { name: 'Approve LR-0101', exact: true })).toHaveCount(0);
  await page.goto('/#/overtime/plan-approvals');
  const plan = page.getByRole('row', { name: /Alex Morgan/ });
  await expect(plan.getByRole('button', { name: 'View', exact: true })).toBeVisible();
  await expect(plan.getByRole('button', { name: 'Review', exact: true })).toHaveCount(0);

  await page.goto('/#/payroll');
  await page.getByRole('button', { name: 'Create group', exact: true }).click();
  const group = page.getByRole('dialog', { name: 'Create payroll group', exact: true });
  await group.getByLabel('Payroll group name', { exact: true }).fill('Restricted HR payroll');
  await group.getByRole('group', { name: 'Departments covered', exact: true }).getByRole('checkbox', { name: 'HR Team', exact: true }).click();
  await choose(group, 'Approver', 'Alex Morgan', /Alex Morgan/);
  await group.getByRole('button', { name: 'Create group', exact: true }).click();
  await expect(group).toBeHidden();
  const payroll = page.getByRole('region', { name: 'Draft payroll table', exact: true });
  await expect(payroll.getByRole('row', { name: /Sarah Chen/ })).toBeVisible();
  await expect(payroll.getByRole('row', { name: /Alex Morgan/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Generate payroll', exact: true }).click();
  const generated = page.getByRole('region', { name: 'Generated payroll table', exact: true });
  await expect(generated.getByRole('row', { name: /Sarah Chen/ })).toBeVisible();
  await expect(generated.getByRole('row', { name: /Alex Morgan/ })).toHaveCount(0);
  await expect(generated.getByText('1,800,000', { exact: true })).toHaveCount(0);
});

test('User Management removes a sign-in record and shows the deletion in Event Viewer', async ({ page }) => {
  await page.goto(`${admin}/users`);
  const search = page.getByRole('searchbox', { name: 'Search users', exact: true });
  await search.fill('Olivia Tan');
  await page.getByRole('checkbox', { name: 'Select user: Olivia Tan', exact: true }).check();
  await page.getByRole('button', { name: /Delete selected users/ }).click();
  const confirm = page.getByRole('dialog', { name: 'Delete user accounts', exact: true });
  await confirm.getByRole('button', { name: 'Delete users', exact: true }).click();
  await expect(confirm).toBeHidden();
  await page.reload();
  await search.fill('Olivia Tan');
  await expect(page.getByRole('row', { name: /Olivia Tan/ })).toHaveCount(0);

  await page.goto('/#/employees/profile/EMP-0285');
  await expect(page.getByRole('heading', { name: 'Olivia Tan', exact: true, level: 1 })).toBeVisible();
  await page.goto(`${admin}/events`);
  const main = page.getByRole('main');
  await choose(main, 'Transaction type', 'Delete');
  await main.getByRole('button', { name: 'Show', exact: true }).click();
  await expect(main.getByRole('row', { name: /User removed/ })).toBeVisible();
});
