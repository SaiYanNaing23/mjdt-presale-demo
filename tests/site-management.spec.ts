import { expect, test, type Locator, type Page } from '@playwright/test';
import { createPasswordCredential } from '../src/accessControl';

const siteAdmin = '/#/settings/system-admin';
const applicationPath = `${siteAdmin}/application`;
const menuPath = `${siteAdmin}/menu`;
const groupingPath = `${siteAdmin}/menu-grouping`;
const payrollPath = '/#/payroll/bank';
const workspaceStorage = 'people-hr-dashboard-v1';

function workspaceNavigation(page: Page) {
  return page.getByRole('navigation', { name: 'Workspace modules', exact: true });
}

async function chooseOption(scope: Locator, name: string, query: string, option: string | RegExp) {
  const field = scope.getByRole('combobox', { name, exact: true });
  await field.click();
  await field.fill(query);
  await scope.getByRole('option', { name: option, exact: typeof option === 'string' }).click();
}

async function registerProgram(page: Page, name: string, route: { query: string; option: RegExp } | { custom: string }) {
  const main = page.getByRole('main');
  await page.goto(applicationPath);
  await expect(main.getByRole('heading', { name: 'Application Listing', exact: true })).toBeVisible();
  await main.getByRole('button', { name: 'Add application', exact: true }).click();
  await expect(main.getByRole('heading', { name: 'Programs Entry', exact: true })).toBeVisible();
  await main.getByRole('textbox', { name: 'Program name', exact: true }).fill(name);
  if ('custom' in route) {
    await expect(main.getByRole('combobox', { name: 'Program path', exact: true })).toHaveValue('Custom route or URL');
    await main.getByRole('textbox', { name: 'Custom path', exact: true }).fill(route.custom);
  } else {
    await chooseOption(main, 'Program path', route.query, route.option);
  }
  await main.getByRole('button', { name: 'Save & View List', exact: true }).click();
  await expect(main.getByRole('heading', { name: 'Application Listing', exact: true })).toBeVisible();
}

async function expandIfClosed(trigger: Locator) {
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
}

async function addMainMenu(page: Page, name: string, program?: string) {
  const main = page.getByRole('main');
  await page.goto(menuPath);
  await main.getByRole('button', { name: 'Add main menu', exact: true }).click();
  await main.getByRole('textbox', { name: 'Menu name', exact: true }).fill(name);
  if (program) await chooseOption(main, 'Application', program, new RegExp(program));
  await main.getByRole('button', { name: 'Save menu', exact: true }).click();
}

test('Site Management maps an application to a sidebar submenu and persists the menu across reloads', async ({ page }) => {
  test.setTimeout(60_000);
  const main = page.getByRole('main');
  const navigation = workspaceNavigation(page);
  const program = 'Demo bank program';
  const menu = 'Demo operations';
  const submenu = 'Staff tools';
  const item = 'Bank register shortcut';
  await registerProgram(page, program, { query: 'payroll/bank', option: /Bank information.*payroll\/bank/i });

  await addMainMenu(page, menu);
  const tree = main.getByRole('region', { name: 'Menu tree', exact: true });
  await expect(tree.getByRole('button', { name: menu, exact: true })).toBeVisible();

  await page.goto(groupingPath);
  await main.getByRole('button', { name: 'Add submenu', exact: true }).click();
  const groupForm = page.getByRole('dialog', { name: 'Add submenu', exact: true });
  await groupForm.getByRole('textbox', { name: 'Submenu name', exact: true }).fill(submenu);
  await chooseOption(groupForm, 'Main menu', menu, menu);
  await groupForm.getByRole('button', { name: 'Save submenu', exact: true }).click();
  await expect(groupForm).toBeHidden();
  await main.getByRole('searchbox', { name: 'Search submenus', exact: true }).fill(submenu);
  await expect(main.getByRole('row', { name: new RegExp(submenu) })).toBeVisible();
  await main.getByRole('button', { name: `Group applications: ${submenu}`, exact: true }).click();
  const groupApplications = page.getByRole('dialog', { name: 'Application In Menu Entry', exact: true });
  await groupApplications.getByRole('searchbox', { name: 'Search applications', exact: true }).fill('Dashboard');
  await groupApplications.getByRole('checkbox', { name: 'Select application: Dashboard', exact: true }).check();
  await groupApplications.getByRole('button', { name: 'Save applications', exact: true }).click();
  await expect(groupApplications).toBeHidden();

  await page.goto(menuPath);
  const open = tree.getByRole('button', { name: `Expand ${menu}`, exact: true });
  if (await open.isVisible()) await open.click();
  const secondItem = 'Bank register helper';
  for (const name of [item, secondItem]) {
    await tree.getByRole('button', { name: submenu, exact: true }).click();
    await main.getByRole('button', { name: 'Add child menu', exact: true }).click();
    await main.getByRole('textbox', { name: 'Menu name', exact: true }).fill(name);
    await chooseOption(main, 'Application', program, new RegExp(program));
    await main.getByRole('button', { name: 'Save menu', exact: true }).click();
  }
  await tree.getByRole('button', { name: secondItem, exact: true }).click();
  await tree.getByRole('button', { name: 'Up', exact: true }).click();

  await page.reload();
  const mainMenu = navigation.getByRole('button', { name: menu, exact: true });
  await expandIfClosed(mainMenu);
  await expandIfClosed(navigation.getByRole('button', { name: submenu, exact: true }));
  await expect(mainMenu.locator('..').getByRole('link', { name: 'Dashboard', exact: true })).toBeVisible();
  await expect(navigation.getByRole('link', { name: /^Bank register (helper|shortcut)$/ })).toHaveText([secondItem, item]);
  await navigation.getByRole('link', { name: item, exact: true }).click();
  await expect(page).toHaveURL(/#\/payroll\/bank(?:\?|$)/);
  await expect(main.getByRole('heading', { name: 'Bank Information', exact: true })).toBeVisible();

  const employee = await page.context().newPage();
  try {
    const credential = await createPasswordCredential('Demo-Employee-Access-2026');
    await employee.goto(payrollPath);
    await employee.getByRole('heading', { name: 'Bank Information', exact: true }).waitFor();
    await employee.evaluate(({ key, credential }) => {
      const stored = JSON.parse(localStorage.getItem(key)!);
      stored.userAccountOverrides['EMP-0248'] = { credential };
      localStorage.setItem(key, JSON.stringify(stored));
      sessionStorage.setItem('people-hr-demo-session', 'EMP-0248');
    }, { key: workspaceStorage, credential });
    await employee.reload();
    await expect(employee.getByRole('heading', { name: 'Access restricted', exact: true })).toBeVisible();
    await expect(workspaceNavigation(employee).getByRole('link', { name: item, exact: true, includeHidden: true })).toHaveCount(0);
    await expect(workspaceNavigation(employee).getByRole('button', { name: 'System Admin', exact: true, includeHidden: true })).toHaveCount(0);
  } finally {
    await employee.close();
  }

  await page.goto(menuPath);
  await main.getByRole('button', { name: 'Add main menu', exact: true }).waitFor();
  if (await open.isVisible()) await open.click();
  const expandSubmenu = tree.getByRole('button', { name: `Expand ${submenu}`, exact: true });
  if (await expandSubmenu.isVisible()) await expandSubmenu.click();
  await tree.getByRole('button', { name: item, exact: true }).click();
  await main.getByRole('checkbox', { name: 'No show', exact: true }).check();
  await main.getByRole('button', { name: 'Update menu', exact: true }).click();
  await page.reload();
  await expect(navigation.getByRole('link', { name: item, exact: true, includeHidden: true })).toHaveCount(0);
  await page.goto(payrollPath);
  await expect(main.getByRole('heading', { name: 'Bank Information', exact: true })).toBeVisible();
});

test('Site Management opens one demo placeholder for a registered route without a screen', async ({ page }) => {
  const main = page.getByRole('main');
  const program = 'Staff insights preview';
  const menu = 'Insights preview menu';
  await registerProgram(page, program, { custom: '/demo/staff-insights' });
  await addMainMenu(page, menu, program);

  const link = workspaceNavigation(page).getByRole('link', { name: menu, exact: true });
  await link.click();
  await expect(page).toHaveURL(/#\/demo\/staff-insights(?:\?|$)/);
  await expect(main.getByRole('heading', { name: new RegExp(`^${menu}$|^${program}$`) })).toBeVisible();
  await expect(main.getByText('This route is registered for the demo.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(main.getByText('This route is registered for the demo.', { exact: true })).toBeVisible();

  await page.goto(applicationPath);
  await main.getByRole('button', { name: 'Filter', exact: true }).click();
  await main.getByLabel('Search applications', { exact: true }).fill(program);
  await main.getByRole('button', { name: 'Search', exact: true }).click();
  await main.getByRole('button', { name: `Edit application: ${program}`, exact: true }).click();
  await chooseOption(main, 'Program path', 'payroll/bank', /Bank information.*payroll\/bank/i);
  await main.getByRole('button', { name: 'Update', exact: true }).click();
  await expect(main.getByRole('heading', { name: 'Application Listing', exact: true })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
  await link.click();
  await expect(main.getByRole('heading', { name: 'Bank Information', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('Site Management preserves saved menu overrides and groups for existing routes', async ({ page }) => {
  const main = page.getByRole('main');
  await page.goto(payrollPath);
  await expect(main.getByRole('heading', { name: 'Bank Information', exact: true })).toBeVisible();
  await page.waitForFunction(key => !!localStorage.getItem(key), workspaceStorage);
  await page.evaluate(key => {
    const stored = JSON.parse(localStorage.getItem(key)!);
    stored.systemAdminSite = {
      menuGroups: [
        { id: 'legacy-payroll-tools', module: 'Payroll', name: 'Saved payroll tools', description: 'Previously configured submenu', createdAt: '2026-11-25T10:00:00.000Z' },
        { id: 'legacy-localization-tools', module: 'Settings', name: 'Saved localization tools', description: 'Previously configured submenu', createdAt: '2026-11-25T10:00:00.000Z' },
      ],
      menuOverrides: {
        'Payroll:payroll/bank': { label: 'Saved bank register', groupId: 'legacy-payroll-tools', order: 1 },
        'Settings:settings/system-admin/culture': { label: 'Saved culture editor', groupId: 'legacy-localization-tools', order: 1 },
      },
    };
    localStorage.setItem(key, JSON.stringify(stored));
  }, workspaceStorage);

  await page.reload();
  const navigation = workspaceNavigation(page);
  await expandIfClosed(navigation.getByRole('button', { name: 'Payroll', exact: true }));
  const payrollTools = navigation.getByRole('button', { name: 'Saved payroll tools', exact: true });
  await expect(payrollTools).toHaveAttribute('aria-expanded', 'false');
  await expandIfClosed(payrollTools);
  const link = navigation.getByRole('link', { name: 'Saved bank register', exact: true });
  await expect(link).toHaveAttribute('aria-current', 'page');
  await expect(link).toHaveAttribute('href', '#/payroll/bank');

  await page.goto(siteAdmin);
  await page.reload();
  await expandIfClosed(navigation.getByRole('button', { name: 'System Admin', exact: true }));
  const systemAdminMenu = navigation.locator('#menu-system-admin');
  await expandIfClosed(systemAdminMenu.getByRole('button', { name: 'Saved localization tools', exact: true }));
  const cultureLink = systemAdminMenu.getByRole('link', { name: 'Saved culture editor', exact: true });
  await expect(cultureLink).toHaveAttribute('href', '#/settings/system-admin/culture');
  await cultureLink.click();
  await expect(page).toHaveURL(/#\/settings\/system-admin\/culture$/);
  await expect(main.getByRole('heading', { name: 'Culture', exact: true })).toBeVisible();

  await page.goto(`${siteAdmin}/resource-text`);
  await expect(main.getByRole('heading', { name: 'Resource Text Editor', exact: true })).toBeVisible();
  await expect(main.getByRole('region', { name: 'Resource text table', exact: true })).toBeVisible();
});

test('Site Management moves Leave and Overtime between Attendance and the top level', async ({ page }) => {
  const main = page.getByRole('main');
  const tree = main.getByRole('region', { name: 'Menu tree', exact: true });
  const entry = main.getByRole('region', { name: 'Menu entry', exact: true });
  const navigation = workspaceNavigation(page);
  const attendance = navigation.locator('#menu-attendance');
  const programs = [
    { module: 'Leave', label: 'Leave Request', path: 'leave' },
    { module: 'Overtime', label: 'Overtime plans', path: 'overtime/plans' },
  ];

  async function setParent(module: string, from: string, to: string) {
    await tree.getByRole('button', { name: module, exact: true }).click();
    await expect(entry.getByRole('combobox', { name: 'Parent menu', exact: true })).toHaveValue(from);
    await chooseOption(entry, 'Parent menu', to, to);
    await entry.getByRole('button', { name: 'Update menu', exact: true }).click();
  }

  await page.goto(menuPath);
  await tree.getByRole('button', { name: 'Expand Attendance', exact: true }).click();
  for (const { module } of programs) await setParent(module, 'Attendance', 'Top level');

  await page.reload();
  await expandIfClosed(navigation.getByRole('button', { name: 'Attendance', exact: true }));
  for (const { module, label, path } of programs) {
    await expect(attendance.locator(`a[href="#/${path}"]`)).toHaveCount(0);
    const root = navigation.getByRole('button', { name: module, exact: true });
    await expandIfClosed(root);
    const link = navigation.getByRole('link', { name: label, exact: true });
    await expect(link).toHaveAttribute('href', `#/${path}`);
    await link.click();
    await expect(page.locator('.breadcrumb > span')).toHaveText(module);
  }

  await page.goto(menuPath);
  for (const { module } of programs) await setParent(module, 'Top level', 'Attendance');

  await page.reload();
  await expandIfClosed(navigation.getByRole('button', { name: 'Attendance', exact: true }));
  for (const { module, label, path } of programs) {
    await expect(navigation.getByRole('button', { name: module, exact: true })).toHaveCount(0);
    await expandIfClosed(attendance.getByRole('button', { name: `${module} programs`, exact: true }));
    const link = attendance.getByRole('link', { name: label, exact: true });
    await expect(link).toHaveAttribute('href', `#/${path}`);
    await link.click();
    await expect(page.locator('.breadcrumb > span')).toHaveText('Attendance');
  }
});
