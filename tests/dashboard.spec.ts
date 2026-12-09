import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { readSheet } from 'read-excel-file/node';

async function navigateTo(page: Page, path: string, groups: string[] = []) {
  const navigation = page.getByRole('navigation', { name: 'Workspace modules' });
  for (const group of groups) {
    const trigger = navigation.getByRole('button', { name: group, exact: true });
    if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();
  }
  await navigation.locator(`a[href="#/${path}"]:visible`).click();
  await expect(page).toHaveURL(new RegExp(`#/${path}$`));
}

async function expectOverviewDateHeading(page: Page) {
  const today = await page.evaluate(() => new Date().toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  }));
  await expect(page.locator('main h1')).toHaveText(today);
  await expect(page.locator('.overview-heading').getByText(today, { exact: true })).toHaveCount(1);
  await expect(page.locator('.overview-heading .date-label')).toHaveCount(0);
}

async function expectDailyAttendanceDateHeading(page: Page) {
  const today = await page.evaluate(() => new Date().toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric',
  }));
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(today);
  await expect(main.getByRole('heading', { name: 'Daily attendance', exact: true })).toHaveCount(0);
  const attendance = main.getByRole('region', { name: 'Daily attendance', exact: true });
  await expect(attendance.getByRole('table')).toHaveCount(0);
  await attendance.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(attendance.getByRole('table')).toBeVisible();
  const snapshotDate = '18 November 2026';
  await expect(attendance.getByText(snapshotDate, { exact: true })).toHaveCount(0);
  await expect(main.getByText(`Demo snapshot · ${snapshotDate}`, { exact: true })).toHaveCount(today === snapshotDate ? 0 : 1);
}

async function openProfileTab(page: Page, name: string) {
  await page.getByRole('tab', { name, exact: true }).click();
  return page.getByRole('tabpanel', { name, exact: true });
}

function profileTabActions(page: Page) {
  return page.getByRole('group', { name: 'Current tab actions', exact: true });
}

function profileDraftActions(page: Page) {
  return page.getByRole('group', { name: 'Profile draft actions', exact: true });
}

async function saveProfileDraft(page: Page) {
  await profileDraftActions(page).getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(profileDraftActions(page).getByRole('alert')).toHaveCount(0);
}

async function chooseComboboxOption(dialog: Locator, label: string, search: string, option: string | RegExp = search) {
  const combobox = dialog.getByRole('combobox', { name: label, exact: true });
  await combobox.click();
  await combobox.fill(search);
  await dialog.getByRole('option', { name: option, exact: typeof option === 'string' }).click();
}

async function createPayrollGroup(page: Page, name: string, period: string, {
  days, departments = ['HR Team'], approver = 'Sarah Chen',
}: { days?: { from: number; to: number }; departments?: string[]; approver?: string } = {}) {
  await page.goto('/#/payroll');
  await page.getByRole('button', { name: 'Create group', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create payroll group', exact: true });
  await dialog.getByLabel('Payroll group name', { exact: true }).fill(name);
  const range = dialog.getByRole('button', { name: 'Payroll date range', exact: true });
  const monthDate = new Date(`${period}-01T12:00:00Z`);
  const shortMonth = monthDate.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
  const year = monthDate.getUTCFullYear();
  if (days) {
    await range.click();
    const calendar = page.getByRole('dialog', { name: 'Payroll date range calendar', exact: true });
    const month = monthDate.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
    for (const day of [days.from, days.to]) {
      await calendar.getByRole('button', { name: new RegExp(`${month} ${day}(st|nd|rd|th), ${year}`) }).click();
    }
    await calendar.getByRole('button', { name: 'Apply dates', exact: true }).click();
    await expect(calendar).toBeHidden();
    await expect(range).toContainText(`${days.from} ${shortMonth} ${year}`);
    await expect(range).toContainText(`${days.to} ${shortMonth} ${year}`);
  } else {
    monthDate.setUTCMonth(monthDate.getUTCMonth() + 1, 0);
    await expect(range).toContainText(`1 ${shortMonth} ${year}`);
    await expect(range).toContainText(`${monthDate.getUTCDate()} ${shortMonth} ${year}`);
  }
  const coverage = dialog.getByRole('group', { name: 'Departments covered', exact: true });
  await expect(coverage.getByRole('checkbox', { name: 'ACE', exact: true })).toBeVisible();
  for (const department of departments) {
    await coverage.getByRole('checkbox', { name: department, exact: true }).click();
  }
  await chooseComboboxOption(dialog, 'Approver', approver, new RegExp(approver));
  await dialog.getByRole('button', { name: 'Create group', exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function selectOnlyPayrollEmployee(page: Page, name: string) {
  const draft = page.getByRole('region', { name: 'Draft payroll table', exact: true });
  const selectAll = draft.getByRole('checkbox', { name: 'Select all employees', exact: true });
  await expect(selectAll).toBeChecked();
  await selectAll.click();
  const employee = draft.getByRole('checkbox', { name: `Select ${name}`, exact: true });
  await expect(employee).not.toBeChecked();
  await employee.click();
  await expect(employee).toBeChecked();
}

async function dismissLeaveError(page: Page, text: string | RegExp) {
  const alert = page.getByRole('alertdialog', { name: 'Unable to save leave request', exact: true });
  await expect(alert.getByRole('alert')).toContainText(text);
  await alert.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(alert).toBeHidden();
}

async function enterDepartment(page: Page, name: string) {
  const tree = page.getByRole('region', { name: 'Organization tree', exact: true });
  await tree.getByRole('button', { name: 'ACE', exact: true }).click();
  await tree.getByRole('button', { name: 'Add child', exact: true }).click();
  const form = page.getByRole('form', { name: 'Organization entry', exact: true });
  await chooseComboboxOption(form, 'Organization level', 'Department');
  await form.getByRole('textbox', { name: 'Department Code', exact: true }).fill(name);
  await form.getByRole('textbox', { name: 'Department Description', exact: true }).fill('Customer onboarding and support.');
  await form.getByRole('textbox', { name: 'Department Description (Myanmar)', exact: true }).fill('ဖောက်သည်ဝန်ဆောင်မှုဌာန');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  return form;
}

async function createDepartment(page: Page, name: string) {
  await page.goto('/#/organization');
  const form = await enterDepartment(page, name);
  await expect(form.getByRole('heading', { name: 'Edit department', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Organization tree', exact: true })
    .getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
}

async function departmentStaffing(page: Page, name: string) {
  await page.goto('/#/organization/departments');
  await page.getByRole('textbox', { name: 'Search departments', exact: true }).fill(name);
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) });
  await expect(card).toHaveCount(1);
  const label = await card.locator('.badge').innerText();
  expect(label).toMatch(/^\d+ (person|people)$/);
  return Number(label.split(' ')[0]);
}

async function attendanceCsvForDepartment(page: Page, name: string) {
  await page.goto('/#/reports');
  await page.getByRole('combobox', { name: 'Report department', exact: true }).selectOption(name);
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Daily In Out Listing', exact: true }).click();
  const download = await downloadPromise;
  return readFile((await download.path())!, 'utf8');
}

async function previewChartDepartment(page: Page, name: string) {
  const filters = page.getByRole('form', { name: 'Organization chart filters', exact: true });
  await chooseComboboxOption(filters, 'Report department', name);
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  const query = () => new URLSearchParams(new URL(page.url()).hash.split('?')[1]);
  if (name === 'All departments') {
    await expect.poll(() => query().has('company')).toBe(true);
  } else {
    await expect.poll(() => query().get('department')).toBe(name);
  }
}

function chartScreen(page: Page) {
  return page.locator('.org-diagram-sheet[data-active="true"]');
}

function chartCard(sheet: Locator, level: string, name?: string) {
  const cards = sheet.locator(`li[data-level="${level}"] > .org-diagram-card`);
  return name ? cards.filter({ hasText: name }) : cards;
}

async function expandChartBranches(sheet: Locator) {
  await expect(sheet).toBeVisible();
  const collapsed = sheet.locator('button.org-diagram-card[aria-expanded="false"]:visible');
  while (await collapsed.count()) await collapsed.first().click();
}

async function chartEmployeePaths(page: Page) {
  return page.locator('section.org-chart-report li[data-level="employee"]:visible').evaluateAll(nodes => nodes.map(node => {
    const path: { level: string; text: string; parentTag: string }[] = [];
    let current: Element | null = node;
    while (current) {
      path.unshift({
        level: current.getAttribute('data-level') ?? '',
        text: current.querySelector('.org-chart-node, .org-diagram-card')?.textContent?.trim() ?? '',
        parentTag: current.parentElement?.tagName ?? '',
      });
      current = current.parentElement?.closest('li[data-level]') ?? null;
    }
    return path;
  }));
}

test('every sidebar module opens without runtime errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  const navigation = page.getByRole('navigation', { name: 'Workspace modules' });
  await expect(navigation.getByRole('button', { name: 'Organization', exact: true })).toHaveAttribute('aria-expanded', 'false');
  const routes = [
    { path: 'settings/system-admin/culture', groups: ['System Admin', 'Code Setup'], title: 'Culture' },
    { path: 'organization', groups: ['Organization', 'Organization Chart'], title: 'Organization Chart Entry' },
    { path: 'organization/departments', groups: ['Organization', 'Organization Chart'], title: 'Departments' },
    { path: 'employees', groups: ['Employees', 'Staff Information'], title: 'Employees' },
    { path: 'attendance', groups: ['Attendance', 'Attendance programs'], title: 'Daily attendance' },
    { path: 'leave', groups: ['Attendance', 'Leave programs'], title: 'Leave requests' },
    { path: 'overtime', groups: ['Attendance', 'Overtime programs'], title: 'Overtime' },
    { path: 'payroll', groups: ['Payroll', 'Payroll Processing'], title: 'Payroll' },
    { path: 'performance', groups: ['Performance Management'], title: 'Performance Management' },
    { path: 'recruitment/requisitions', groups: ['Recruitment'], title: 'Staff requisitions' },
    { path: 'reports', groups: [], title: 'Reports' },
    { path: 'settings/employee', groups: ['Settings'], title: 'Employee management' },
    { path: 'overview', groups: [], title: 'Dashboard' },
  ];
  for (const route of routes) {
    await navigateTo(page, route.path, route.groups);
    if (route.path === 'organization') {
      await expect(navigation.getByRole('button', { name: 'Organization Chart', exact: true })).toHaveAttribute('aria-expanded', 'true');
      await expect(navigation.getByRole('button', { name: 'Organization Report', exact: true })).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByRole('textbox', { name: 'Search departments', exact: true })).toHaveCount(0);
    }
    if (route.path === 'organization/departments') {
      await expect(navigation.getByRole('link', { name: 'Departments', exact: true })).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('textbox', { name: 'Search departments', exact: true })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Organization tree', exact: true })).toHaveCount(0);
    }
    if (route.path === 'settings/employee') {
      await expect(navigation.getByRole('link', { name: 'Company', exact: true })).toHaveCount(0);
    }
    if (route.path === 'overview') {
      await expect(page.getByRole('link', { name: route.title, exact: true })).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('.breadcrumb strong')).toHaveText(route.title);
      await expectOverviewDateHeading(page);
    } else if (route.path === 'employees') {
      await expect(page.getByRole('table', { name: route.title, exact: true })).toBeVisible();
    } else if (route.path === 'attendance') {
      await expectDailyAttendanceDateHeading(page);
    } else await expect(page.locator('main h1')).toHaveText(route.title);
  }
  const sidebarEntries = navigation.locator('[data-sidebar="menu"] > [data-sidebar="menu-item"] > [data-sidebar="menu-button"]');
  await expect.poll(async () => {
    const labels = await sidebarEntries.allTextContents();
    return labels.filter(label => ['Dashboard', 'System Admin', 'Organization', 'Employees'].includes(label));
  }).toEqual(['Dashboard', 'System Admin', 'Organization', 'Employees']);
  await expect.poll(async () => (await sidebarEntries.allTextContents()).slice(-6)).toEqual([
    'Attendance', 'Payroll', 'Performance Management', 'Recruitment', 'Reports', 'Settings',
  ]);
  await page.goto('/#/recruitment/candidates');
  const recruitment = navigation.getByRole('button', { name: 'Recruitment', exact: true });
  await expect(navigation.getByRole('button', { name: 'Settings', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(recruitment).toHaveAttribute('aria-expanded', 'false');
  await recruitment.click();
  await expect(navigation.getByRole('button', { name: 'Settings', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await expect(navigation.getByRole('link', { name: 'Candidates', exact: true })).toHaveAttribute('aria-current', 'page');
  expect(errors).toEqual([]);
});

test('Attendance contains Leave and Overtime by default and preserves older destinations', async ({ page }) => {
  await page.goto('/#/attendance');
  const navigation = page.getByRole('navigation', { name: 'Workspace modules' });
  const attendanceMenu = navigation.locator('#menu-attendance');
  await expect(navigation.getByRole('button', { name: 'Leave', exact: true })).toHaveCount(0);
  await expect(navigation.getByRole('button', { name: 'Overtime', exact: true })).toHaveCount(0);
  await navigation.getByRole('button', { name: 'Attendance', exact: true }).click();
  await attendanceMenu.getByRole('button', { name: 'Attendance programs', exact: true }).click();
  await expect(attendanceMenu.getByRole('link', { name: 'Daily attendance', exact: true })).toBeVisible();
  await expect(attendanceMenu.getByRole('button', { name: 'Timekeeping', exact: true })).toHaveCount(0);
  await attendanceMenu.getByRole('button', { name: 'Leave programs', exact: true }).click();
  await expect(attendanceMenu.getByRole('link', { name: 'Leave Request', exact: true })).toHaveAttribute('href', '#/leave');
  await attendanceMenu.getByRole('button', { name: 'Overtime programs', exact: true }).click();
  await expect(attendanceMenu.getByRole('link', { name: 'Overtime plans', exact: true })).toHaveAttribute('href', '#/overtime/plans');

  const search = page.getByRole('textbox', { name: 'Search workspace', exact: true });
  for (const label of ['Attendance Management', 'Device uploads', 'Driver uploads', 'Day-end processing', 'Attendance approvals']) {
    await expect(attendanceMenu.getByRole('link', { name: label, exact: true })).toHaveCount(0);
    await search.fill(label);
    await expect(page.locator('.search-results')).toHaveText('No matches.');
  }
  for (const label of ['Attendance records', 'Attendance requests']) {
    await expect(attendanceMenu.getByRole('link', { name: label, exact: true })).toBeVisible();
    await search.fill(label);
    await expect(page.locator('.search-results').getByRole('button', { name: new RegExp(label) })).toBeVisible();
  }
  await search.fill('');

  const movedPages = [
    { module: 'Leave', path: 'leave/approvers', oldPath: 'attendance/approvers', label: 'Approver assignments' },
    { module: 'Overtime', path: 'overtime/plans', oldPath: 'attendance/ot-plans', label: 'Overtime plans' },
    { module: 'Overtime', path: 'overtime/plan-approvals', oldPath: 'attendance/ot-plan-approvals', label: 'Plan approvals', heading: 'Overtime plan approvals' },
    { module: 'Overtime', path: 'overtime/setup', oldPath: 'attendance/ot-setup', label: 'Overtime setup' },
    { module: 'Overtime', path: 'overtime/weekly', oldPath: 'attendance/ot-weekly', label: 'Weekly Hours Report', heading: /^Weekly hours/ },
  ];
  for (const { module, path, label, heading } of movedPages) {
    await navigateTo(page, path, ['Attendance', `${module} programs`]);
    await expect(page.locator('main h1')).toHaveText(heading ?? label);
  }
  for (const { path, oldPath, label, heading } of movedPages) {
    await page.goto(`/#/${oldPath}`);
    await expect(page.locator('main h1')).toHaveText(heading ?? label);
    await expect(page.locator('.breadcrumb > span')).toHaveText('Attendance');
    await expect(page.locator('.breadcrumb strong')).toHaveText(label);
    const link = attendanceMenu.getByRole('link', { name: label, exact: true, includeHidden: true });
    await expect(link).toHaveAttribute('href', `#/${path}`);
    await expect(link).toHaveAttribute('aria-current', 'page');
  }

  await navigateTo(page, 'leave', ['Attendance', 'Leave programs']);
  await expect(attendanceMenu.locator('a[href="#/leave/operations"]')).toBeVisible();
  await page.getByRole('button', { name: /^All requests\s/ }).click();
  for (const employee of ['Liam Brooks', 'Mia Parker']) {
    await page.getByRole('textbox', { name: 'Search leave requests', exact: true }).fill(employee);
    await expect(page.getByRole('row').filter({ hasText: employee })).toBeVisible();
  }
  await page.goto('/#/leave/operations');
  await expect(page.locator('main h1')).toHaveText('Operator & housekeeping leave');
  await page.goto('/#/attendance/management');
  await expectDailyAttendanceDateHeading(page);
});

test('mobile navigation opens modules without overflowing the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await navigateTo(page, 'employees', ['Employees', 'Staff Information']);
  await expect(page.getByRole('table', { name: 'Employees', exact: true })).toBeVisible();
  const actions = page.getByRole('group', { name: 'Employee actions', exact: true });
  await expect(actions.getByRole('button', { name: 'Export', exact: true })).toBeVisible();
  await expect(actions.getByRole('button', { name: 'Add employee', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  const filters = actions.getByRole('button', { name: /^Filters\b/ });
  const department = page.getByRole('combobox', { name: 'Filter employees by department', exact: true });
  const employeeClass = page.getByRole('combobox', { name: 'Filter employee class', exact: true });
  await filters.click();
  await expect(filters).toHaveAttribute('aria-expanded', 'true');
  await expect(department).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await department.selectOption('HR Team');
  await employeeClass.selectOption('Class A');
  await expect(filters).toHaveAccessibleName('Filters (2)');
  const buttonTops = await actions.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getBoundingClientRect().top));
  expect(new Set(buttonTops).size).toBe(1);
  await filters.click();
  await expect(filters).toHaveAttribute('aria-expanded', 'false');
  await expect(department).toBeHidden();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('2 employees');
  await filters.click();
  await expect(department).toHaveValue('HR Team');

  const mobileRoutes = [
    { path: 'attendance', groups: ['Attendance', 'Attendance programs'], title: 'Daily attendance' },
    { path: 'leave', groups: ['Attendance', 'Leave programs'], title: 'Leave requests' },
    { path: 'overtime', groups: ['Attendance', 'Overtime programs'], title: 'Overtime' },
    { path: 'settings/system-admin/culture', groups: ['System Admin', 'Code Setup'], title: 'Culture' },
  ];
  for (const { path, groups, title } of mobileRoutes) {
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await navigateTo(page, path, groups);
    if (path === 'attendance') await expectDailyAttendanceDateHeading(page);
    else await expect(page.locator('main h1')).toHaveText(title);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test('legacy employee setup connects a position to staff promotion and its report', async ({ page }) => {
  await page.goto('/#/employees');
  const sidebar = page.getByRole('navigation', { name: 'Workspace modules' });
  await sidebar.getByRole('button', { name: 'Employees', exact: true }).click();
  await sidebar.getByRole('button', { name: 'Code Setup', exact: true }).click();
  await sidebar.getByRole('link', { name: 'Position', exact: true }).click();
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Add position', exact: true }).click();
  const position = page.getByRole('dialog', { name: 'Add position', exact: true });
  await position.getByRole('textbox', { name: 'Position code', exact: true }).fill('QA-HR-LEAD');
  await position.getByRole('textbox', { name: 'Position description', exact: true }).fill('HR Operations Lead');
  await position.getByRole('spinbutton', { name: 'Basic pay (MMK)', exact: true }).fill('950000');
  await position.getByRole('button', { name: /^Save/ }).click();
  await expect(position).toBeHidden();
  await expect(main.getByRole('row', { name: /QA-HR-LEAD/ })).toContainText('HR Operations Lead');

  await sidebar.getByRole('button', { name: 'Staff Movement', exact: true }).click();
  await sidebar.getByRole('link', { name: 'Promotion', exact: true }).click();
  await main.getByRole('button', { name: 'Record movement', exact: true }).click();
  const movement = page.getByRole('dialog', { name: 'Record Promotion', exact: true });
  await chooseComboboxOption(movement, 'Employee', 'EMP-0248', /Alex Morgan/);
  await chooseComboboxOption(movement, 'New position', 'QA-HR-LEAD', /HR Operations Lead/);
  await movement.getByLabel('Order No.', { exact: true }).fill('HR-ORDER-22');
  await movement.getByLabel('New basic salary (MMK)', { exact: true }).fill('950000');
  await movement.getByRole('button', { name: 'Save movement', exact: true }).click();
  await expect(movement).toBeHidden();

  await sidebar.getByRole('button', { name: 'Staff Promotion Report', exact: true }).click();
  await sidebar.getByRole('link', { name: 'By Order No', exact: true }).click();
  await page.reload();
  const filters = main.getByRole('form', { name: 'Promotion Report By Order No filters', exact: true });
  const preview = main.getByRole('region', { name: 'Promotion Report By Order No preview', exact: true });
  await expect(preview).toHaveCount(0);
  await chooseComboboxOption(filters, 'From Order No.', 'HR-ORDER-22');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(filters.getByRole('alert')).toHaveText('Choose both order numbers.');
  await chooseComboboxOption(filters, 'To Order No.', 'HR-ORDER-22');
  await expect(preview).toHaveCount(0);
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  const record = main.getByRole('row', { name: /HR-ORDER-22/ });
  await expect(record).toContainText('HR Executive');
  await expect(record).toContainText('HR Operations Lead');
  await expect(record).toContainText('950,000');
  const downloadEvent = page.waitForEvent('download');
  await preview.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('menuitem', { name: /^Excel\b/ }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('staff-promotion-order.xlsx');
  const exported = await readSheet((await download.path())!);
  expect(exported.flat()).toContain('ACE');
  expect(exported.some(row => row.includes('HR-ORDER-22') && row.includes('HR Operations Lead') && row.includes(950000))).toBe(true);

  await filters.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await expect(preview).toHaveCount(0);
  await expect(main.getByRole('button', { name: 'Export', exact: true })).toHaveCount(0);

  await page.goto('/#/employees/profile/EMP-0248');
  const job = await openProfileTab(page, 'Job Information');
  await expect(job.getByRole('textbox', { name: 'Position', exact: true })).toHaveValue('HR Operations Lead');
  await expect(job.getByRole('spinbutton', { name: 'Basic salary (MMK)', exact: true })).toHaveValue('950000');
});

test('System Admin navigates its four sections, records account changes and exports a credential-free workspace backup', async ({ page }) => {
  test.setTimeout(60_000);
  const adminPath = '/#/settings/system-admin';
  const main = page.getByRole('main');
  await page.goto('/#/overview');
  const navigation = page.getByRole('navigation', { name: 'Workspace modules' });
  await navigation.getByRole('button', { name: 'System Admin', exact: true }).click();
  const adminMenu = navigation.locator('#menu-system-admin');
  await expect(page).toHaveURL(/#\/overview$/);
  await expect(adminMenu.locator('a[href="#/settings/system-admin"]')).toHaveCount(0);
  await expect(navigation.getByRole('button', { name: 'Settings', exact: true })).toHaveAttribute('aria-expanded', 'false');
  const sectionNames = ['Code Setup', 'User Management', 'Site Management', 'System'];
  await expect(adminMenu.getByRole('button')).toHaveText(sectionNames);
  for (const name of sectionNames) {
    await expect(adminMenu.getByRole('button', { name, exact: true })).toHaveAttribute('aria-expanded', 'false');
  }
  const sectionTrigger = adminMenu.getByRole('button', { name: 'User Management', exact: true });
  await expect(sectionTrigger).toHaveCSS('font-weight', '400');
  await sectionTrigger.click();
  await expect(adminMenu.getByRole('link', { name: 'User', exact: true })).toBeVisible();
  const systemSection = adminMenu.getByRole('button', { name: 'System', exact: true });
  await systemSection.click();
  await adminMenu.getByRole('link', { name: 'Application Setting', exact: true }).click();
  await expect(main.getByRole('heading', { name: 'Application Setting Listing', exact: true })).toBeVisible();
  await expect(main.getByRole('columnheader')).toHaveText([/^Key name$/i, /^Key value$/i, /^Created date$/i, /^Updated date$/i]);
  const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(breadcrumb.getByText('System Admin', { exact: true })).toBeVisible();
  await expect(breadcrumb.getByText('System', { exact: true })).toBeVisible();
  await expect(breadcrumb.getByRole('link')).toHaveCount(0);

  await page.goto(adminPath);
  await expect(page).toHaveURL(/#\/settings\/system-admin\/culture$/);
  await expect(main.getByRole('heading', { name: 'Culture', exact: true })).toBeVisible();
  await page.goto(`${adminPath}?section=system`);
  await expect(page).toHaveURL(/#\/settings\/system-admin\/application-settings$/);
  await expect(systemSection).toHaveAttribute('aria-expanded', 'true');
  await expect(adminMenu.getByRole('link', { name: 'Application Setting', exact: true })).toHaveAttribute('aria-current', 'page');

  await page.goto('/#/settings/employee');
  await expect(main.getByRole('tab')).toHaveText(['Employee catalogs', 'Personal details setup']);
  await page.goto('/#/settings/employee?tab=roles');
  await expect(main.getByRole('heading', { name: 'User', exact: true })).toBeVisible();
  await expect(main.getByRole('table', { name: 'User accounts', exact: true })).toBeVisible();
  await expect(main.getByRole('tab')).toHaveCount(0);

  await page.goto(`${adminPath}/roles`);
  await main.getByRole('button', { name: 'Add role', exact: true }).click();
  const role = page.getByRole('dialog', { name: 'Add role', exact: true });
  await role.getByRole('textbox', { name: 'Role name', exact: true }).fill('System Admin test role');
  await role.getByRole('button', { name: 'Save role', exact: true }).click();
  await expect(role).toBeHidden();

  const password = 'SystemAdminDemo-2026!';
  await page.goto(`${adminPath}/user-detail`);
  const passwordPanel = main.getByRole('region', { name: 'Change password', exact: true });
  await passwordPanel.getByLabel('Current password', { exact: true }).fill('PeopleHR-Demo-2026');
  await passwordPanel.getByLabel('New password', { exact: true }).fill(password);
  await passwordPanel.getByLabel('Confirm password', { exact: true }).fill(password);
  await passwordPanel.getByRole('button', { name: 'Save password', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Password changed.' })).toBeVisible();
  await page.goto(`${adminPath}/backup`);
  const download = page.waitForEvent('download');
  await main.getByRole('button', { name: 'Download workspace backup', exact: true }).click();
  const snapshot = JSON.parse(await readFile((await (await download).path())!, 'utf8'));
  expect(snapshot.version).toBe(1);
  expect(snapshot.workspace.accessRoles).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'System Admin test role' })]));
  expect(snapshot.workspace.userAccountOverrides['workspace-admin']).toEqual({});
  expect(JSON.stringify(snapshot)).not.toContain(password);

  await page.goto(`${adminPath}/events`);
  await expect(main.getByRole('row', { name: /Role saved.*System Admin test role/ })).toBeVisible();
  await expect(main.getByRole('row', { name: /Password changed/ })).toBeVisible();
  await expect(main.getByRole('row', { name: /Workspace backup prepared/ })).toBeVisible();
});

test('System Admin log and mobile volume show observed browser sign-ins', async ({ page }) => {
  test.setTimeout(60_000);
  const adminPath = '/#/settings/system-admin';
  const main = page.getByRole('main');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${adminPath}/user-detail`);
  await main.getByRole('button', { name: 'Sign out', exact: true }).click();
  await main.getByLabel('Username', { exact: true }).fill('admin');
  await main.getByLabel('Password', { exact: true }).fill('incorrect-password');
  await main.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(main.getByRole('alert')).toHaveText('Enter a valid username and password.');
  await main.getByLabel('Password', { exact: true }).fill('PeopleHR-Demo-2026');
  await main.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(main.getByRole('heading', { name: 'Sign in to People HR' })).toBeHidden();
  await page.goto(`${adminPath}/mobile-volume`);
  await expect(main.getByRole('row', { name: /admin Sarah Chen/ })).toBeVisible();
  await page.goto(`${adminPath}/log`);
  await expect(main.getByRole('row', { name: /Sign-in rejected.*Unknown user/ })).toBeVisible();
  await expect(main.getByText('incorrect-password', { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('adding an employee updates the directory and survives a refresh', async ({ page }) => {
  await page.goto('/#/employees');
  await page.getByRole('button', { name: 'Add employee', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add employee', exact: true });
  await dialog.getByLabel('Full name', { exact: true }).fill('Jamie Rivera');
  await dialog.getByLabel('Email address', { exact: true }).fill('jamie.rivera@studio.demo');
  await dialog.getByLabel('Position', { exact: true }).fill('People Coordinator');
  await chooseComboboxOption(dialog, 'Department', 'HR Team');
  await dialog.getByRole('button', { name: 'Choose joining date', exact: true }).click();
  const joiningCalendar = page.getByRole('dialog', { name: 'Joining date calendar', exact: true });
  await expect(joiningCalendar.getByRole('button', { name: /November 19th, 2026/ })).toBeDisabled();
  await joiningCalendar.getByRole('button', { name: /November 17th, 2026/ }).click();
  await expect(dialog.getByLabel('Joining date', { exact: true })).toHaveValue('2026-11-17');
  await dialog.getByLabel('Basic salary (MMK)', { exact: true }).fill('750000');
  await dialog.getByRole('button', { name: 'Add employee', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole('textbox', { name: 'Search employees' }).fill('Jamie Rivera');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('People Coordinator');
  await page.reload();
  await page.getByRole('textbox', { name: 'Search employees' }).fill('Jamie Rivera');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('HR Team');
  await expect(page.locator('tbody tr')).toContainText('17 Nov 2026');
});

test('approving a leave request removes it from pending and persists its decision', async ({ page }) => {
  await page.goto('/#/leave');
  await page.getByRole('button', { name: 'Approve LR-0101', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Approve LR-0101', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /^Approved\s/ }).click();
  await expect(page.locator('tbody tr').filter({ hasText: 'Alex Morgan' })).toContainText('Approved');
  await page.reload();
  await page.getByRole('button', { name: /^Approved\s/ }).click();
  const approvedRow = page.locator('tbody tr').filter({ hasText: 'Alex Morgan' });
  await expect(approvedRow).toContainText('Approved');
  await expect(approvedRow.getByRole('button', { name: /^Approve / })).toHaveCount(0);
});

test('leave requests reject backward date ranges and half days across multiple dates', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.clock.setFixedTime(new Date('2026-11-18T02:00:00Z'));
  await page.goto('/#/leave');
  await page.getByRole('button', { name: 'Request leave', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Request time off', exact: true });
  await chooseComboboxOption(dialog, 'Employee', 'EMP-0248', /Alex Morgan/);
  await chooseComboboxOption(dialog, 'Handover person', 'Sarah', /Sarah Chen/);
  await dialog.getByLabel('Reason & handover notes', { exact: true }).fill('A planned appointment with notes ready for Sarah.');
  const fromDate = dialog.getByLabel('From date', { exact: true });
  const toDate = dialog.getByLabel('To date', { exact: true });
  await fromDate.fill('2026-12-08');
  await dialog.getByRole('button', { name: 'Choose from date', exact: true }).click();
  const fromCalendar = page.getByRole('dialog', { name: 'From date calendar', exact: true });
  await fromCalendar.getByRole('button', { name: /December 10th, 2026/ }).click();
  await expect(fromDate).toHaveValue('2026-12-10');
  await toDate.fill('2026-12-09');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await dismissLeaveError(page, /end date must be on or after/i);
  await expect(dialog).toBeVisible();
  expect(await toDate.evaluate((input: HTMLInputElement) => input.validity.rangeUnderflow)).toBe(true);
  await dialog.getByRole('button', { name: 'Choose to date', exact: true }).click();
  const toCalendar = page.getByRole('dialog', { name: 'To date calendar', exact: true });
  await expect(toCalendar.getByRole('button', { name: /December 9th, 2026/ })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await toCalendar.getByRole('button', { name: /December 11th, 2026/ }).click();
  await expect(toDate).toHaveValue('2026-12-11');
  await chooseComboboxOption(dialog, 'Period', 'Morning');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await dismissLeaveError(page, 'same date');
  await toDate.fill('2026-12-10');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator('tbody tr').filter({ hasText: '10/12/2026' }).getByRole('cell', { name: '0.50', exact: true })).toBeVisible();
});

test('leave settings enforce Yangon cutoffs and recorded fingerprint punches', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-18T02:45:00Z'));
  await page.goto('/#/settings/leave');
  await page.getByRole('tab', { name: 'Half-day rules', exact: true }).click();
  const morningCutoff = page.getByLabel('Morning cutoff', { exact: true });
  await expect(morningCutoff).toHaveValue('09:00');
  await morningCutoff.fill('');
  await page.getByRole('button', { name: 'Save leave rules', exact: true }).click();
  const settingsError = page.getByRole('alertdialog', { name: 'Unable to save leave rules', exact: true });
  await expect(settingsError).toContainText('Enter valid cutoff times.');
  await settingsError.getByRole('button', { name: 'OK', exact: true }).click();
  await morningCutoff.fill('09:15');
  await page.getByRole('button', { name: 'Save leave rules', exact: true }).click();
  await page.reload();
  await page.getByRole('tab', { name: 'Half-day rules', exact: true }).click();
  await expect(morningCutoff).toHaveValue('09:15');
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const employee = data.employees.find((person: { id: string }) => person.id === 'EMP-0302');
    employee.checkOut = '09:45';
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await navigateTo(page, 'leave', ['Attendance', 'Leave programs']);
  await page.getByRole('button', { name: 'Request leave', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Request time off', exact: true });
  const save = dialog.getByRole('button', { name: 'Save', exact: true });
  await chooseComboboxOption(dialog, 'Employee', 'Emily', /Emily Davis/);
  await chooseComboboxOption(dialog, 'Handover person', 'Sarah', /Sarah Chen/);
  await dialog.getByLabel('From date', { exact: true }).fill('2026-11-18');
  await dialog.getByLabel('To date', { exact: true }).fill('2026-11-18');
  await dialog.getByLabel('Reason & handover notes', { exact: true }).fill('Medical appointment.');

  await chooseComboboxOption(dialog, 'Period', 'Morning');
  await save.click();
  await dismissLeaveError(page, /before 09:15 Myanmar time/);
  await chooseComboboxOption(dialog, 'Period', 'Afternoon');
  await save.click();
  await dismissLeaveError(page, /requires a fingerprint check-in/);
  await page.clock.setFixedTime(new Date('2026-11-18T03:30:00Z'));
  await chooseComboboxOption(dialog, 'Employee', 'EMP-0302', /Mia Parker/);
  await save.click();
  await dismissLeaveError(page, /full-day leave.*10:00/);
  await chooseComboboxOption(dialog, 'Employee', 'Alex', /Alex Morgan/);
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('row').filter({ hasText: 'Alex Morgan' }).filter({ hasText: '18/11/2026' })
    .getByRole('cell', { name: '0.50', exact: true })).toBeVisible();
});

test('leave entitlements use employment status, carryover expiry and handover remarks', async ({ page }) => {
  await page.goto('/#/settings/leave');
  await page.getByRole('button', { name: 'Add leave type', exact: true }).click();
  const setup = page.getByRole('dialog', { name: 'Add leave type', exact: true });
  await setup.getByRole('textbox', { name: 'Leave Type Code', exact: true }).fill('Study leave');
  await setup.getByRole('textbox', { name: 'Leave Type Description', exact: true }).fill('Study leave');
  await setup.getByRole('spinbutton', { name: 'Max Allow Day(s)', exact: true }).fill('4');
  await setup.getByLabel('Internship days', { exact: true }).fill('1');
  await setup.getByLabel('Probation days', { exact: true }).fill('2');
  await setup.getByLabel('Permanent days', { exact: true }).fill('4');
  const expiryMonth = setup.getByRole('combobox', { name: 'Expiry month', exact: true });
  const expiryDay = setup.getByRole('spinbutton', { name: 'Expiry day', exact: true });
  await expect(expiryMonth).toBeHidden();
  await setup.getByLabel('Carryover limit (days)', { exact: true }).fill('1');
  await expect(expiryMonth).toHaveValue('December');
  await chooseComboboxOption(setup, 'Expiry month', 'mar', 'March');
  await expiryDay.fill('31');
  await setup.getByRole('button', { name: 'Save leave type', exact: true }).click();
  await expect(setup).toBeHidden();
  await page.reload();
  await page.getByRole('form', { name: 'Filter records', exact: true }).getByRole('searchbox').fill('Study leave');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const typeRow = page.getByRole('table', { name: 'Leave types', exact: true }).getByRole('row', { name: /Study leave/ });
  await expect(typeRow.getByText('Through 31 March', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 812 });
  await expect(page.getByText('Through 31 March', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.setViewportSize({ width: 1440, height: 1000 });

  await page.goto('/#/employees/profile/EMP-0285');
  const job = await openProfileTab(page, 'Job Information');
  await chooseComboboxOption(job, 'Employment status', 'Probation');
  await saveProfileDraft(page);
  await expect(job.getByRole('combobox', { name: 'Employment status', exact: true })).toHaveValue('Probation');

  await navigateTo(page, 'leave', ['Attendance', 'Leave programs']);
  const newLeave = page.getByRole('button', { name: 'Request leave', exact: true });
  const request = page.getByRole('dialog', { name: 'Request time off', exact: true });
  async function enterStudyLeave(from: string, to: string) {
    await newLeave.click();
    await chooseComboboxOption(request, 'Employee', 'Olivia', /Olivia Tan/);
    await chooseComboboxOption(request, 'Leave type', 'Study leave');
    await chooseComboboxOption(request, 'Handover person', 'Sarah', /Sarah Chen/);
    await request.getByLabel('From date', { exact: true }).fill(from);
    await request.getByLabel('To date', { exact: true }).fill(to);
    await request.getByLabel('Reason & handover notes', { exact: true }).fill('Training and handover arranged.');
  }
  const save = request.getByRole('button', { name: 'Save', exact: true });
  await enterStudyLeave('2026-12-10', '2026-12-12');
  await expect(request).toContainText('2026 · Probation · 2 days available');
  await expect(request.getByRole('button', { name: 'Send mail', exact: true })).toBeVisible();
  await save.click();
  await dismissLeaveError(page, /Only 2 days of Study leave available in 2026/);
  await request.getByLabel('To date', { exact: true }).fill('2026-12-10');
  await save.click();
  await expect(request).toBeHidden();

  const studyRow = page.getByRole('row').filter({ hasText: 'Study leave' });
  await studyRow.getByRole('button', { name: /^View LR-/ }).click();
  const details = page.getByRole('dialog', { name: 'Leave request details', exact: true });
  await expect(details.getByRole('link', { name: 'Send mail', exact: true })).toHaveAttribute('href', /^mailto:sarah\.chen@studio\.demo\?/);
  await details.getByRole('button', { name: 'Add remark', exact: true }).click();
  await details.getByLabel('Handover remark', { exact: true }).fill('I can cover the shift.');
  await details.getByRole('button', { name: 'Save remark', exact: true }).click();
  await expect(details.getByText('I can cover the shift.', { exact: true })).toBeVisible();
  await details.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await page.reload();
  await studyRow.getByRole('button', { name: /^View LR-/ }).click();
  await expect(details.getByText('I can cover the shift.', { exact: true })).toBeVisible();
  await details.getByRole('button', { name: 'Approve request', exact: true }).click();

  await enterStudyLeave('2027-04-01', '2027-04-03');
  await expect(request).toContainText('2027 · Probation · 2 days available');
  await expect(request).toContainText('Unused carryover expires after 31 Mar 2027.');
  await save.click();
  await dismissLeaveError(page, /Only 2 days of Study leave available in 2027\..*through 2027-03-31/);

  await request.getByLabel('From date', { exact: true }).fill('2027-03-31');
  await save.click();
  await dismissLeaveError(page, 'Only 3 days of Study leave available in 2027.');

  await request.getByLabel('To date', { exact: true }).fill('2027-04-02');
  await expect(request).toContainText('2027 · Probation · 3 days available · 1 carried over');
  await expect(request).toContainText('Carried days are valid through 31 Mar 2027.');
  await save.click();
  await expect(request).toBeHidden();
  await expect(studyRow.getByRole('cell', { name: '31/03/2027', exact: true })).toBeVisible();
  await expect(studyRow.getByRole('cell', { name: '02/04/2027', exact: true })).toBeVisible();
  await expect(studyRow.getByRole('cell', { name: '3.00', exact: true })).toBeVisible();

  await page.goto('/#/reports?report=leave-balance');
  await page.getByRole('combobox', { name: 'Report period', exact: true }).selectOption('2026-12');
  const exported = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Leave Balance Listing', exact: true }).click();
  const file = await exported;
  const csv = await readFile((await file.path())!, 'utf8');
  expect(csv).toContain('"Carryover valid through","Carryover remaining","Carryover expired"');
  expect(csv).toContain('"EMP-0285","Olivia Tan","Probation","Study leave","2","0","1","0","1"');
});

test('report downloads include actual records and respect the selected month', async ({ page }) => {
  await page.goto('/#/reports');
  const firstDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Daily In Out Listing', exact: true }).click();
  const november = await firstDownload;
  expect(november.suggestedFilename()).toBe('attendance-2026-11.csv');
  const novemberPath = await november.path();
  expect(novemberPath).toBeTruthy();
  const novemberCsv = await readFile(novemberPath!, 'utf8');
  expect(novemberCsv).toContain('Alex Morgan');
  expect(novemberCsv).toContain('2026-11-18');
  await page.getByLabel('Report period', { exact: true }).selectOption('2026-10');
  const nextDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Daily In Out Listing', exact: true }).click();
  const october = await nextDownload;
  expect(october.suggestedFilename()).toBe('attendance-2026-10.csv');
  const octoberCsv = await readFile((await october.path())!, 'utf8');
  expect(octoberCsv).toContain('No attendance records for the selected period');
  expect(octoberCsv).not.toContain('Alex Morgan');
});

test('attendance records filter by date range, paginate by limit, and export matching rows', async ({ page }) => {
  await page.goto('/#/attendance');
  await navigateTo(page, 'attendance/records', ['Attendance', 'Attendance programs']);
  await expect(page.getByRole('heading', { name: 'Attendance records', level: 1 })).toBeVisible();

  const from = page.getByLabel('From Date', { exact: true });
  const to = page.getByLabel('To Date', { exact: true });
  const filter = page.getByRole('button', { name: 'Filter', exact: true });
  const records = page.getByRole('main').getByRole('table');
  const rows = records.locator('tbody tr');
  const pagination = page.getByRole('group', { name: 'Pagination', exact: true });
  const nextPage = pagination.getByRole('button', { name: 'Next page', exact: true });
  const rowsPerPage = pagination.getByRole('combobox', { name: 'Rows per page', exact: true });
  const exportExcel = page.getByRole('button', { name: 'Export Excel', exact: true });

  await expect(from).toHaveValue('2026-11-01');
  await expect(to).toHaveValue('2026-11-18');
  await expect(records).toHaveCount(0);
  await expect(exportExcel).toHaveCount(0);
  await filter.click();
  await expect(rowsPerPage).toHaveValue('20');
  await expect(rows).toHaveCount(20);
  await expect(rows.first().getByRole('cell').first()).toHaveText('18 Nov 2026');
  await nextPage.click();
  await expect(pagination).toContainText('Page 2 of');

  await from.fill('2026-10-05');
  await to.fill('2026-10-09');
  await expect(records).toHaveCount(0);
  await filter.click();
  await expect(pagination).toContainText('Page 1 of');
  await expect(rows.first().getByRole('cell').first()).toHaveText('9 Oct 2026');
  await nextPage.click();
  await expect(pagination).toContainText('Page 2 of');
  await rowsPerPage.selectOption('10');
  await expect(pagination).toContainText('Page 1 of');
  await expect(rows).toHaveCount(10);
  await nextPage.click();
  await expect(pagination).toContainText('Page 2 of');
  const range = await pagination.locator('[aria-live="polite"]').innerText();
  const total = Number(range.match(/of (\d+)$/)?.[1]);
  expect(total).toBeGreaterThan(await rows.count());

  const downloadPromise = page.waitForEvent('download');
  await exportExcel.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('attendance-records-2026-10-05-to-2026-10-09.xlsx');
  const [header, ...exported] = await readSheet((await download.path())!, 'Attendance records');
  expect(header).toEqual(['Date', 'Staff No', 'Staff Name', 'Department', 'Shift Code', 'Arrival Time', 'Departure Time', 'Status']);
  expect(exported).toHaveLength(total);
  expect([...new Set(exported.map(([date]) => date))].sort()).toEqual([
    '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09',
  ]);

  await page.setViewportSize({ width: 320, height: 680 });
  await expect(from).toBeVisible();
  await expect(to).toBeVisible();
  await expect(rowsPerPage).toBeVisible();
  await expect(exportExcel).toBeVisible();
  await expect(records).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  for (const label of ['From Date', 'To Date']) {
    await page.getByRole('button', { name: `Choose ${label.toLowerCase()}`, exact: true }).click();
    const calendar = page.getByRole('dialog', { name: `${label} calendar`, exact: true });
    await expect(calendar).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.keyboard.press('Escape');
    await expect(calendar).not.toBeVisible();
  }
  await from.fill('2026-11-01');
  await to.fill('2026-11-18');
  await filter.click();
  await expect(pagination).toContainText('Page 1 of');
  await expect(rows.first().getByRole('cell').first()).toHaveText('18 Nov 2026');
  await page.getByRole('searchbox', { name: 'Search attendance records', exact: true }).fill('Missing employee');
  await filter.click();
  await expect(page.getByText('No attendance records found', { exact: true })).toBeVisible();
  await expect(exportExcel).toBeDisabled();
});

test('the keyboard skip link focuses content and preserves the current module', async ({ page }) => {
  await page.goto('/#/employees');
  const skipLink = page.getByRole('link', { name: 'Skip to content', exact: true });
  await page.keyboard.press('Tab');
  await expect(skipLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/employees$/);
  await expect(page.locator('main')).toBeFocused();
  await expect(page.getByRole('table', { name: 'Employees', exact: true })).toBeVisible();
});

test('approved leave updates attendance for an employee who has not checked in', async ({ page }) => {
  await page.goto('/#/attendance');
  await page.getByRole('textbox', { name: 'Search attendance', exact: true }).fill('Emily Davis');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(page.locator('tbody tr')).toContainText('Absent');
  await navigateTo(page, 'leave', ['Attendance', 'Leave programs']);
  await page.getByRole('button', { name: 'Request leave', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await chooseComboboxOption(dialog, 'Employee', 'Emily', /Emily Davis/);
  await chooseComboboxOption(dialog, 'Handover person', 'Sarah', /Sarah Chen/);
  await dialog.getByLabel('From date', { exact: true }).fill('2026-11-18');
  await dialog.getByLabel('To date', { exact: true }).fill('2026-11-18');
  await dialog.getByLabel('Reason & handover notes', { exact: true }).fill('Medical appointment. Sarah has the handover notes.');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await page.locator('tbody tr').filter({ hasText: 'Emily Davis' }).getByRole('button', { name: /^Approve / }).click();
  await navigateTo(page, 'attendance', ['Attendance', 'Attendance programs']);
  await page.getByRole('textbox', { name: 'Search attendance', exact: true }).fill('Emily Davis');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(page.locator('tbody tr')).toContainText('On leave');
  await page.reload();
  await page.getByRole('textbox', { name: 'Search attendance', exact: true }).fill('Emily Davis');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(page.locator('tbody tr')).toContainText('On leave');
});

test('staff basic info exports selected employees across pages and resets selection with filters', async ({ page }) => {
  await page.goto('/#/employees');
  const main = page.getByRole('main');
  const directory = main.getByRole('region', { name: 'Employee directory', exact: true });
  const count = main.getByRole('status');
  const filters = page.getByRole('button', { name: /^Filters\b/ });
  const exportButton = directory.getByRole('button', { name: 'Export', exact: true });
  const selectAll = directory.getByRole('checkbox', { name: 'Select all matching employees', exact: true });
  const department = page.getByRole('combobox', { name: 'Filter employees by department', exact: true });
  const employeeClass = page.getByRole('combobox', { name: 'Filter employee class', exact: true });
  const search = page.getByRole('textbox', { name: 'Search employees', exact: true });
  const pagination = page.getByRole('group', { name: 'Pagination', exact: true });

  async function exportRows() {
    const downloadPromise = page.waitForEvent('download');
    await exportButton.click();
    const download = await downloadPromise;
    const csv = await readFile((await download.path())!, 'utf8');
    return csv.trim().split(/\r?\n/).slice(1);
  }

  await expect(main.getByRole('heading', { name: 'Employees', exact: true })).toHaveCount(0);
  await expect(main.getByRole('heading', { name: 'Staff basic information', exact: true })).toHaveCount(0);
  await expect(main.getByText(/^(Total|Class A|Class B) employees$/)).toHaveCount(0);
  await expect(count).toHaveText('15 employees');
  await expect(directory).toBeVisible();
  const panelBounds = (await directory.boundingBox())!;
  const mainBounds = (await main.boundingBox())!;
  expect(panelBounds.x).toBeCloseTo(mainBounds.x, 0);
  expect(panelBounds.width).toBeCloseTo(mainBounds.width, 0);
  expect(panelBounds.y + panelBounds.height).toBeCloseTo(page.viewportSize()!.height, 0);
  await expect(search).toBeVisible();
  await expect(filters).toHaveAttribute('aria-expanded', 'false');
  await expect(department).toBeHidden();
  await expect(employeeClass).toBeHidden();
  await expect(page.locator('tbody tr')).toHaveCount(10);
  await expect(pagination).toContainText('Page 1 of 2');
  await expect(exportButton).toBeDisabled();
  await directory.getByRole('checkbox', { name: /^Select Alex Morgan,/ }).check();
  await expect(selectAll).toHaveAttribute('aria-checked', 'mixed');
  await expect(count).toHaveText('15 employees · 1 selected');
  await pagination.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(pagination).toContainText('Page 2 of 2');
  await expect(page.locator('tbody')).toContainText('Emily Davis');
  await expect(pagination.getByRole('button', { name: 'Next page', exact: true })).toBeDisabled();
  await directory.getByRole('checkbox', { name: /^Select Emily Davis,/ }).check();
  const selectedRows = await exportRows();
  expect(selectedRows.map(row => row.split('","')[1]).sort()).toEqual(['Alex Morgan', 'Emily Davis']);
  await selectAll.check();
  expect(await exportRows()).toHaveLength(15);
  await selectAll.uncheck();
  await expect(exportButton).toBeDisabled();
  await selectAll.check();
  await filters.click();
  await department.selectOption('HR Team');
  await expect(exportButton).toBeDisabled();
  await expect(pagination).toContainText('Page 1 of 1');
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await expect(page.locator('tbody')).toContainText('Alex Morgan');
  await search.fill('Sarah');
  await expect(count).toHaveText('1 employee');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody')).toContainText('Sarah Chen');

  await employeeClass.selectOption('Class B');
  await expect(count).toHaveText('0 employees');
  await expect(selectAll).toBeDisabled();
  await expect(filters).toHaveAccessibleName('Filters (2)');
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await expect(filters).toHaveAccessibleName('Filters');
  await expect(search).toHaveValue('Sarah');
  await expect(count).toHaveText('1 employee');

  await search.clear();
  await employeeClass.selectOption('Class A');
  await expect(count).toHaveText('8 employees');
  await expect(pagination).toContainText('Page 1 of 1');
  await selectAll.check();
  const rows = await exportRows();
  expect(rows).toHaveLength(8);
  expect(rows.every(row => row.split('","')[7] === 'Class A')).toBe(true);
});

test('employee names open a profile with nine accessible tabs and one Save action', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/#/employees');
  const main = page.getByRole('main');
  const search = main.getByRole('textbox', { name: 'Search employees', exact: true });
  await search.fill('Alex Morgan');
  const row = main.getByRole('row').filter({ hasText: 'Alex Morgan' });
  await expect(main.getByRole('columnheader', { name: 'Work email', exact: true })).toBeVisible();
  await expect(row.getByRole('cell', { name: 'alex.morgan@studio.demo', exact: true })).toBeVisible();
  await expect(row.getByRole('button', { name: /View/ })).toHaveCount(0);
  await expect(row.getByRole('button', { name: /^Move employee/ })).toHaveCount(0);
  const employee = row.getByRole('link', { name: 'Alex Morgan', exact: true });
  await expect(employee).toHaveAttribute('href', '#/employees/profile/EMP-0248');
  await employee.click();
  await expect(page).toHaveURL(/#\/employees\/profile\/EMP-0248$/);
  await expect(main.getByRole('heading', { name: 'Alex Morgan', exact: true })).toBeVisible();

  const tabs = [
    { name: 'Family Information', detail: 'Jamie Morgan', action: 'Add family member' },
    { name: 'Job Information', field: 'Position' },
    { name: 'Work Experience', detail: 'No work experience recorded', action: 'Add work experience' },
    { name: 'Education', detail: 'Riverstone Training Institute', action: 'Add education' },
    { name: 'Tax Information (Myanmar)', field: 'Taxpayer identification number' },
    { name: 'Bank Account', field: 'Account reference' },
    { name: 'Assets', detail: 'MJTD-501', action: 'Add asset' },
    { name: 'Attendance shift', field: 'Attendance card no.' },
  ];
  const tablist = main.getByRole('tablist');
  const panel = main.getByRole('tabpanel');
  const headerActions = profileTabActions(page);
  const moveEmployee = main.getByRole('button', { name: 'Move employee', exact: true });
  await expect(moveEmployee).toBeVisible();
  await expect(tablist.getByRole('tab')).toHaveText(['Personal details', ...tabs.map(tab => tab.name)]);
  await expect(tablist.getByRole('tab', { name: 'Personal details', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(panel).toHaveAccessibleName('Personal details');
  await expect(panel.locator('[name="email"]')).toHaveValue('alex.morgan@studio.demo');
  await expect(headerActions.getByRole('button')).toHaveCount(0);
  for (const { name, detail, field, action } of tabs) {
    const tab = tablist.getByRole('tab', { name, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(panel).toHaveAccessibleName(name);
    if (detail) await expect(panel).toContainText(detail);
    if (field) await expect(panel.getByRole('textbox', { name: field, exact: true })).toBeVisible();
    await expect(headerActions.getByRole('button')).toHaveCount(action ? 1 : 0);
    if (action) await expect(headerActions.getByRole('button', { name: action, exact: true })).toBeVisible();
    await expect(main.getByRole('button', { name: 'Save changes', exact: true })).toHaveCount(1);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await main.getByRole('link', { name: 'Back to employees', exact: true }).click();
  await expect(page).toHaveURL(/#\/employees$/);
  await expect(main.getByRole('table', { name: 'Employees', exact: true })).toBeVisible();
  await expect(search).toHaveValue('Alex Morgan');
  await page.goto('/#/employees/profile/EMP-0248');
  await page.reload();
  await expect(main.getByRole('heading', { name: 'Alex Morgan', exact: true })).toBeVisible();
});

test('employee education supports multiple records, edits, and removal', async ({ page }) => {
  await page.goto('/#/employees/profile/EMP-0248');
  const education = await openProfileTab(page, 'Education');
  const addEducation = profileTabActions(page).getByRole('button', { name: 'Add education', exact: true });
  const dialog = page.getByRole('dialog');
  const addToDraft = dialog.getByRole('button', { name: 'Add to draft', exact: true });
  const qualification = dialog.getByRole('textbox', { name: 'Qualification', exact: true });
  const firstRecord = {
    'School or university': 'Lakeside College',
    Qualification: 'Bachelor of Arts',
    'Degree level': 'Undergraduate degree',
    'Area of study': 'Business Administration',
    'Graduation year': '2018',
  };

  await addEducation.click();
  for (const [label, value] of Object.entries(firstRecord)) await dialog.getByRole('textbox', { name: label, exact: true }).fill(value);
  await addToDraft.click();
  await expect(dialog).toBeHidden();
  await expect(education).toContainText(firstRecord.Qualification);

  await addEducation.click();
  await dialog.getByRole('textbox', { name: 'School or university', exact: true }).fill('Riverside Institute');
  await qualification.fill('Diploma in Computing');
  await addToDraft.click();
  await expect(dialog).toBeHidden();
  await expect(education).toContainText('Diploma in Computing');
  await expect(education).toContainText(firstRecord.Qualification);

  await education.getByRole('button', { name: `Edit education: ${firstRecord.Qualification}`, exact: true }).click();
  for (const [label, value] of Object.entries(firstRecord)) await expect(dialog.getByRole('textbox', { name: label, exact: true })).toHaveValue(value);
  await qualification.fill('Bachelor of Business');
  await dialog.getByRole('button', { name: 'Apply to draft', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(education).toContainText('Bachelor of Business');
  await expect(education).not.toContainText(firstRecord.Qualification);

  const removeDiploma = education.getByRole('button', { name: 'Remove education: Diploma in Computing', exact: true });
  await removeDiploma.click();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(education).toContainText('Diploma in Computing');
  await removeDiploma.click();
  await dialog.getByRole('button', { name: 'Remove from draft', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(education).not.toContainText('Diploma in Computing');

  await saveProfileDraft(page);
  await page.reload();
  await openProfileTab(page, 'Education');
  await expect(education).toContainText('Bachelor of Business');
  await expect(education).toContainText(firstRecord['Degree level']);
  await expect(education).toContainText('Business Administration');
  await expect(education).not.toContainText('Diploma in Computing');

  await page.goto('/#/employees/profile/EMP-0102');
  await expect(page.getByRole('heading', { name: 'Sarah Chen', exact: true })).toBeVisible();
  await openProfileTab(page, 'Education');
  await expect(education).not.toContainText('Lakeside College');
  await expect(education).not.toContainText('Riverside Institute');
});

test('education retains an older saved record until it is removed', async ({ page }) => {
  await page.goto('/#/employees/profile/EMP-0248');
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1') !== null);
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const employee = data.employees.find((person: { id: string }) => person.id === 'EMP-0248');
    delete employee.educationRecords;
    employee.education = {
      institution: 'Lakeside College', qualification: 'Certificate in Management',
      fieldOfStudy: 'Business', graduationYear: '2016',
    };
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  const education = await openProfileTab(page, 'Education');
  await expect(education).toContainText('Lakeside College');
  await education.getByRole('button', { name: 'Remove education: Certificate in Management', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Remove from draft', exact: true }).click();
  await expect(dialog).toBeHidden();
  await saveProfileDraft(page);
  await page.reload();
  await openProfileTab(page, 'Education');
  await expect(profileTabActions(page).getByRole('button', { name: 'Add education', exact: true })).toBeVisible();
  await expect(education).not.toContainText('Certificate in Management');
});

test('employee profile updates personal and job details and manages family records', async ({ page }) => {
  await page.goto('/#/employees/profile/EMP-0248');
  const dialog = page.getByRole('dialog');
  const headerActions = profileTabActions(page);
  const personal = await openProfileTab(page, 'Personal details');
  const personalSelections = {
    'လိင်': 'ကျား',
    'လူမျိုး': 'Bamar',
    'ကိုးကွယ်သည့်ဘာသာ': 'Buddhism',
    'အိမ်ထောင်ရေးအခြေအနေ': 'အိမ်ထောင်ရှိ',
  };
  const nrcNumber = '12/DEMO(N)000001';
  const workEmail = 'alex.rivera@studio.demo';
  await personal.getByRole('textbox', { name: 'အမည်', exact: true }).fill('Alex Rivera');
  await personal.getByRole('textbox', { name: 'အလုပ်အီးမေးလ်', exact: true }).fill(workEmail);
  const phone = personal.getByRole('textbox', { name: 'Phone number', exact: true });
  await phone.fill('555-0102');
  for (const [field, value] of Object.entries(personalSelections)) {
    const option = field === 'လူမျိုး' || field === 'ကိုးကွယ်သည့်ဘာသာ' ? new RegExp(`^${value}(?: · .+)?$`) : value;
    await chooseComboboxOption(personal, field, value, option);
  }
  const nrc = personal.getByRole('textbox', { name: 'နိုင်ငံသားစိစစ်ရေးကတ်ပြားအမှတ်', exact: true });
  await expect(nrc).toHaveValue('DEMO-ID-203');
  await nrc.fill(nrcNumber);

  const job = await openProfileTab(page, 'Job Information');
  await job.getByRole('textbox', { name: 'Position', exact: true }).fill('HR Specialist');
  const jobFlags = ['Is HOD', 'Operator', 'Not include payroll'];
  for (const field of jobFlags) await job.getByRole('checkbox', { name: field, exact: true }).check();

  const family = await openProfileTab(page, 'Family Information');
  await headerActions.getByRole('button', { name: 'Add family member', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Full name', exact: true }).fill('Jamie Rivera');
  await dialog.getByRole('textbox', { name: 'Relationship', exact: true }).fill('Sibling');
  await dialog.getByRole('button', { name: 'Add to draft', exact: true }).click();
  await expect(family).toContainText('Sibling');
  await family.getByRole('button', { name: 'Edit family member: Jamie Rivera', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Relationship', exact: true }).fill('Parent');
  await dialog.getByRole('button', { name: 'Apply to draft', exact: true }).click();
  await expect(family).toContainText('Parent');
  await family.getByRole('button', { name: 'Remove family member: Jamie Rivera', exact: true }).click();
  await dialog.getByRole('button', { name: 'Remove from draft', exact: true }).click();
  await expect(family.getByText('Jamie Rivera', { exact: true })).toHaveCount(0);

  await expect(page.getByRole('heading', { name: 'Alex Morgan', exact: true })).toBeVisible();
  await saveProfileDraft(page);
  await expect(page.getByRole('heading', { name: 'Alex Rivera', exact: true })).toBeVisible();
  await page.reload();
  await openProfileTab(page, 'Personal details');
  await expect(phone).toHaveValue('555-0102');
  await expect(nrc).toHaveValue(nrcNumber);
  for (const [field, value] of Object.entries(personalSelections)) {
    const displayValue = field === 'လူမျိုး' || field === 'ကိုးကွယ်သည့်ဘာသာ' ? new RegExp(`^${value}(?: · .+)?$`) : value;
    await expect(personal.getByRole('combobox', { name: field, exact: true })).toHaveValue(displayValue);
  }
  await openProfileTab(page, 'Job Information');
  await expect(job.getByRole('textbox', { name: 'Position', exact: true })).toHaveValue('HR Specialist');
  for (const field of jobFlags) await expect(job.getByRole('checkbox', { name: field, exact: true })).toBeChecked();

  await page.getByRole('link', { name: 'Back to employees', exact: true }).click();
  const employee = page.getByRole('row').filter({ hasText: 'Alex Rivera' });
  await expect(employee).toContainText('HR Specialist');
  await expect(employee.getByRole('cell', { name: workEmail, exact: true })).toBeVisible();
  await createPayrollGroup(page, 'Staff payroll', '2026-11');
  const draft = page.getByRole('region', { name: 'Draft payroll table', exact: true });
  await expect(draft.getByRole('row', { name: /Alex Rivera/ })).toHaveCount(0);
  await expect(draft.getByRole('checkbox', { name: 'Select Sarah Chen', exact: true })).toBeChecked();
});

async function openUserAccounts(page: Page) {
  await page.goto('/#/settings/system-admin/users');
  return page.getByRole('table', { name: 'User accounts', exact: true });
}

async function editUserAccount(page: Page, name: string) {
  await page.getByRole('searchbox', { name: 'Search users', exact: true }).fill(name);
  await page.getByRole('button', { name: `Actions for ${name}`, exact: true }).press('Enter');
  await page.getByRole('menuitem', { name: 'Edit', exact: true }).press('Enter');
  return page.getByRole('dialog', { name: 'Edit user', exact: true });
}

async function resetUserPassword(page: Page, name: string, password: string) {
  const dialog = await editUserAccount(page, name);
  await dialog.getByRole('tab', { name: 'Password', exact: true }).click();
  await dialog.getByLabel('New password', { exact: true }).fill(password);
  await dialog.getByLabel('Confirm password', { exact: true }).fill(password);
  await dialog.getByRole('button', { name: 'Reset password', exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function signInAs(page: Page, username: string, password: string) {
  await page.getByLabel('Username', { exact: true }).fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test('role permissions control modules and scoped administrator access', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/#/settings/system-admin/roles');
  await page.getByRole('button', { name: 'Add role', exact: true }).click();
  const role = page.getByRole('dialog', { name: 'Add role', exact: true });
  await role.getByRole('textbox', { name: 'Role name', exact: true }).fill('Operations administrator');
  for (const label of ['Employees', 'Attendance', 'Administrator access']) {
    await role.getByRole('checkbox', { name: label, exact: true }).check();
  }
  await role.getByRole('button', { name: 'Save role', exact: true }).click();
  await expect(role).toBeHidden();
  await openUserAccounts(page);
  const user = await editUserAccount(page, 'Alex Morgan');
  await user.getByRole('tab', { name: 'Access', exact: true }).click();
  await expect(user.getByRole('combobox', { name: 'Role', exact: true })).toHaveValue('Employee');
  await chooseComboboxOption(user, 'Role', 'Operations administrator');
  await chooseComboboxOption(user, 'Staff access', 'Selected staff');
  await chooseComboboxOption(user, 'Departments', 'Water Section');
  await chooseComboboxOption(user, 'Teams', 'People Operations Team', /People Operations Team.*HR Team/);
  await chooseComboboxOption(user, 'Positions', 'Housekeeper');
  await chooseComboboxOption(user, 'Employees', 'Nathan Reed', /Nathan Reed.*EMP-0291/);
  await user.getByRole('button', { name: 'Save access', exact: true }).click();
  await expect(user).toBeHidden();

  const password = 'Scoped-Demo-Pass-2026';
  await resetUserPassword(page, 'Alex Morgan', password);
  expect(await page.evaluate(() => localStorage.getItem('people-hr-dashboard-v1'))).not.toContain(password);
  await page.goto('/#/settings/system-admin/user-detail');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await signInAs(page, 'emp-0248', password);

  const navigation = page.getByRole('navigation', { name: 'Workspace modules', exact: true });
  await expect(navigation.getByRole('button', { name: 'Employees', exact: true })).toBeVisible();
  await expect(navigation.getByRole('button', { name: 'Payroll', exact: true })).toHaveCount(0);
  await page.goto('/#/payroll');
  await expect(page.getByRole('heading', { name: 'Access restricted', exact: true })).toBeVisible();
  await page.goto('/#/recruitment');
  await expect(page.getByRole('heading', { name: 'Access restricted', exact: true })).toBeVisible();
  await expect(navigation.getByRole('button', { name: 'Recruitment', exact: true, includeHidden: true })).toHaveCount(0);
  await page.goto('/#/employees/profile/EMP-0285');
  await expect(page.getByRole('heading', { name: 'Access restricted', exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Search workspace', exact: true }).fill('Olivia Tan');
  await expect(page.locator('.search-results')).toHaveText('No matches.');

  await page.goto('/#/attendance/records');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Excel', exact: true }).click();
  const exportFile = await downloadPromise;
  const [, ...records] = await readSheet((await exportFile.path())!, 'Attendance records');
  expect([...new Set(records.map(record => record[1]))].sort()).toEqual([
    'EMP-0102', 'EMP-0248', 'EMP-0268', 'EMP-0291', 'EMP-0301', 'EMP-0302',
  ]);

  await page.goto('/#/settings/system-admin/roles');
  await expect(page.getByRole('heading', { name: 'Access restricted', exact: true })).toBeVisible();
  const accounts = await openUserAccounts(page);
  await expect(accounts.getByRole('row', { name: /Emily Davis/ })).toBeVisible();
  await expect(accounts.getByRole('row', { name: /Olivia Tan/ })).toHaveCount(0);
  const scopedUser = await editUserAccount(page, 'Emily Davis');
  await expect(scopedUser.getByRole('tab', { name: 'Access', exact: true })).toHaveCount(0);
  await scopedUser.getByLabel('Phone', { exact: true }).fill('555-0268');
  await scopedUser.getByRole('button', { name: 'Save user details', exact: true }).click();
  const updatedUser = await editUserAccount(page, 'Emily Davis');
  await expect(updatedUser.getByLabel('Phone', { exact: true })).toHaveValue('555-0268');
});

test('employee accounts manage their own user details and password', async ({ page }) => {
  test.setTimeout(60000);
  const originalPassword = 'Employee-Old-2026';
  const newPassword = 'Employee-New-2026';
  await openUserAccounts(page);
  await page.getByRole('button', { name: 'Add user', exact: true }).click();
  const addUser = page.getByRole('dialog', { name: 'Add user', exact: true });
  await expect(addUser).toBeVisible();
  await expect(addUser.getByLabel('Fax', { exact: true })).toHaveCount(0);
  await addUser.getByRole('button', { name: 'Cancel', exact: true }).click();
  await resetUserPassword(page, 'Liam Brooks', originalPassword);
  const legacyFax = '555-0131';
  await page.evaluate(fax => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.userAccountOverrides['EMP-0301'].fax = fax;
    localStorage.setItem(key, JSON.stringify(data));
  }, legacyFax);
  await page.reload();
  const accountEditor = await editUserAccount(page, 'Liam Brooks');
  await expect(accountEditor.getByLabel('Fax', { exact: true })).toHaveCount(0);
  await accountEditor.getByLabel('Phone', { exact: true }).fill('555-0130');
  await accountEditor.getByRole('button', { name: 'Save user details', exact: true }).click();
  await expect(accountEditor).toBeHidden();
  await page.goto('/#/settings/system-admin/user-detail');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await signInAs(page, 'emp-0301', originalPassword);
  const accountMenu = page.getByRole('button', { name: 'Account menu for Liam Brooks', exact: true });
  await expect(accountMenu).toBeVisible();
  await page.reload();
  await accountMenu.click();
  const accountLink = page.getByRole('menuitem', { name: 'Profile settings', exact: true });
  await expect(accountLink).toHaveAttribute('href', '#/settings/system-admin/user-detail');
  await accountLink.click();
  const details = page.getByRole('main');
  await expect(details.getByRole('heading', { name: 'User Detail', exact: true })).toBeVisible();
  await expect(details.getByLabel('Fax', { exact: true })).toHaveCount(0);
  await details.getByLabel('Full name', { exact: true }).fill('Liam Brooks Demo');
  await details.getByLabel('Username', { exact: true }).fill('lin.demo');
  await details.getByRole('button', { name: 'Save user details', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Account menu for Liam Brooks Demo', exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('people-hr-dashboard-v1')!);
    return data.userAccountOverrides['EMP-0301'].fax;
  })).toBe(legacyFax);

  await details.getByLabel('Current password', { exact: true }).fill('Wrong-Demo-Password');
  await details.getByLabel('New password', { exact: true }).fill(newPassword);
  await details.getByLabel('Confirm password', { exact: true }).fill(newPassword);
  const savePassword = details.getByRole('button', { name: 'Save password', exact: true });
  await savePassword.click();
  await expect(details.getByRole('alert')).toContainText('current password');
  await details.getByLabel('Current password', { exact: true }).fill(originalPassword);
  await savePassword.click();
  await expect(page.getByRole('status').filter({ hasText: 'Password changed.' })).toBeVisible();
  await details.getByRole('button', { name: 'Sign out', exact: true }).click();
  await signInAs(page, 'lin.demo', originalPassword);
  await expect(page.getByRole('alert')).toContainText('valid username and password');
  await signInAs(page, 'lin.demo', newPassword);
  await expect(page.getByRole('button', { name: 'Account menu for Liam Brooks Demo', exact: true })).toBeVisible();

  await page.goto('/#/employees');
  const list = page.getByRole('table', { name: 'Employees', exact: true });
  await expect(list.getByRole('row', { name: /Liam Brooks/ })).toBeVisible();
  await expect(list.getByRole('row', { name: /Emily Davis/ })).toHaveCount(0);
});

test('staff information presets show Myanmar fields and preserve details when switching', async ({ page }) => {
  test.setTimeout(60000);
  const profile = '/#/employees/profile/EMP-0248';
  const personalDetailsSetup = page.getByRole('tab', { name: 'Personal details setup', exact: true });
  const saveChanges = page.getByRole('button', { name: 'Save changes', exact: true });
  const discardChanges = page.getByRole('button', { name: 'Discard changes', exact: true });
  const presetChoice = (preset: 18 | 24 | 55) => page.getByRole('radio', { name: `Staff info ${preset}`, exact: true });

  async function openPersonalDetailsSetup() {
    await page.goto('/#/settings/employee');
    await personalDetailsSetup.click();
    await expect(saveChanges).toBeDisabled();
  }

  async function selectPreset(preset: 18 | 24 | 55) {
    await openPersonalDetailsSetup();
    const choice = presetChoice(preset);
    await choice.check();
    await expect(choice).toBeChecked();
    await saveChanges.click();
    await expect(saveChanges).toBeDisabled();
    await page.goto(profile);
    const panel = await openProfileTab(page, 'Personal details');
    await expect(panel.locator('[data-staff-info-point]')).toHaveCount(preset);
    return panel;
  }

  let personal = await selectPreset(18);
  await expect(personal.getByText('ဝန်ထမ်းအမှတ်', { exact: true })).toBeVisible();
  await personal.getByRole('textbox', { name: 'နိုင်ငံသားစိစစ်ရေးအမှတ်', exact: true }).fill('DEMO-0248');
  await chooseComboboxOption(personal, 'လူမျိုး', 'ဗမာ');
  await chooseComboboxOption(personal, 'သွေးအုပ်စု', 'အို', 'အို (+)');
  await personal.getByRole('button', { name: 'ပြည်တွင်းသင်တန်းများ တက်ရောက်မှု မှတ်တမ်းထည့်ရန်', exact: true }).click();
  const trainingName = personal.getByRole('textbox', { name: 'သင်တန်းအမည်', exact: true });
  await trainingName.fill('Demo Training');
  await saveProfileDraft(page);
  await expect(trainingName).toHaveValue('Demo Training');

  await openPersonalDetailsSetup();
  await expect(presetChoice(18)).toBeChecked();
  await presetChoice(55).check();
  await expect(saveChanges).toBeEnabled();
  await discardChanges.click();
  await expect(presetChoice(18)).toBeChecked();
  await expect(saveChanges).toBeDisabled();

  await presetChoice(24).check();
  await expect(saveChanges).toBeEnabled();
  await page.goto(profile);
  personal = await openProfileTab(page, 'Personal details');
  await expect(personal.locator('[data-staff-info-point]')).toHaveCount(18);

  personal = await selectPreset(24);
  await expect(personal.getByRole('textbox', { name: 'အမျိုးသားမှတ်ပုံတင်အမှတ်', exact: true })).toHaveValue('DEMO-0248');
  await expect(personal.getByRole('combobox', { name: 'သွေးအုပ်စု', exact: true })).toHaveCount(0);
  await personal.getByRole('textbox', { name: 'ငယ်နာမည်', exact: true }).fill('ကိုလင်း');
  await saveProfileDraft(page);

  personal = await selectPreset(55);
  await expect(personal.getByRole('textbox', { name: 'ငယ်နာမည်', exact: true })).toHaveValue('ကိုလင်း');
  await expect(personal.getByRole('spinbutton', { name: 'အရပ်အမြင့် (စင်တီမီတာ)', exact: true })).toBeVisible();
  await page.reload();
  personal = await openProfileTab(page, 'Personal details');
  await expect(personal.locator('[data-staff-info-point]')).toHaveCount(55);
  await page.setViewportSize({ width: 320, height: 720 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  personal = await selectPreset(18);
  await expect(personal.getByRole('combobox', { name: 'သွေးအုပ်စု', exact: true })).toHaveValue('အို (+)');
  await expect(trainingName).toHaveValue('Demo Training');

  await openPersonalDetailsSetup();
  await page.getByRole('button', { name: 'Use standard fields', exact: true }).click();
  await saveChanges.click();
  await expect(saveChanges).toBeDisabled();
  await page.goto(profile);
  personal = await openProfileTab(page, 'Personal details');
  await expect(personal.getByRole('textbox', { name: 'Phone number', exact: true })).toBeVisible();
  await expect(personal.getByRole('textbox', { name: 'နိုင်ငံသားစိစစ်ရေးကတ်ပြားအမှတ်', exact: true })).toHaveValue('DEMO-0248');
});

test('employee profile photo can be previewed, saved, and removed', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/#/employees/profile/EMP-0248');

  const personal = await openProfileTab(page, 'Personal details');
  const upload = personal.getByLabel('Profile photo', { exact: true });
  const preview = personal.getByRole('img', { name: 'Profile photo preview', exact: true });
  const profilePhoto = page.getByRole('main').locator('header img');
  const photoFile = {
    name: 'profile.png',
    mimeType: 'image/png',
    // Solid green 4 × 4 PNG.
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGMQzw6HIwbiOABc4w2RwKw0cAAAAABJRU5ErkJggg==', 'base64'),
  };

  await upload.setInputFiles(photoFile);
  await expect(preview).toBeVisible();
  await profileDraftActions(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(profilePhoto).toHaveCount(0);

  await expect(preview).toHaveCount(0);
  await upload.setInputFiles(photoFile);
  await expect(preview).toBeVisible();
  await saveProfileDraft(page);
  await expect(profilePhoto).toBeVisible();

  await page.reload();
  await expect(profilePhoto).toBeVisible();
  await expect(profilePhoto).toHaveJSProperty('complete', true);
  expect(await profilePhoto.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

  await page.getByRole('link', { name: 'Back to employees', exact: true }).click();
  const employee = page.getByRole('row').filter({ hasText: 'Alex Morgan' });
  await expect(employee.locator('img')).toBeVisible();
  await employee.getByRole('link', { name: 'Alex Morgan', exact: true }).click();

  await expect(preview).toBeVisible();
  await personal.getByRole('button', { name: 'Remove photo', exact: true }).click();
  await expect(preview).toHaveCount(0);
  await saveProfileDraft(page);
  await expect(profilePhoto).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Alex Morgan', exact: true })).toBeVisible();
  await expect(profilePhoto).toHaveCount(0);
});

test('employee bank and asset changes reach their registers', async ({ page }) => {
  const profile = '/#/employees/profile/EMP-0248';
  await page.goto(profile);
  const dialog = page.getByRole('dialog');
  const headerActions = profileTabActions(page);
  const bank = await openProfileTab(page, 'Bank Account');
  await bank.getByRole('textbox', { name: 'Bank name', exact: true }).fill('Harbor Demo Bank');
  await bank.getByRole('textbox', { name: 'Account reference', exact: true }).fill('DEMO-EDU-362');

  const assets = await openProfileTab(page, 'Assets');
  await headerActions.getByRole('button', { name: 'Add asset', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Asset', exact: true }).fill('Demo Laptop');
  await dialog.getByRole('textbox', { name: 'Asset tag', exact: true }).fill('MJTD-TST-404');
  await chooseComboboxOption(dialog, 'Property type', 'P002', 'Laptop · P002');
  await dialog.getByRole('button', { name: 'Add to draft', exact: true }).click();
  await expect(assets).toContainText('MJTD-TST-404');
  await saveProfileDraft(page);

  await page.goto('/#/payroll/bank');
  const bankSearch = page.getByRole('textbox', { name: 'Search Bank Information', exact: true });
  await bankSearch.fill('Alex Morgan');
  await expect(page.getByRole('row').filter({ hasText: 'Alex Morgan' })).toContainText('DEMO-EDU-362');
  await page.goto('/#/employees/assets');
  await page.getByRole('textbox', { name: 'Search company assets', exact: true }).fill('MJTD-TST-404');
  await page.getByRole('button', { name: 'View asset: Demo Laptop for Alex Morgan', exact: true }).click();
  await expect(dialog.getByRole('definition').filter({ hasText: /^Laptop$/ })).toBeVisible();

  await page.goto(profile);
  await openProfileTab(page, 'Assets');
  await assets.getByRole('button', { name: 'Remove asset: Demo Laptop', exact: true }).click();
  await dialog.getByRole('button', { name: 'Remove from draft', exact: true }).click();
  await expect(assets).toContainText('MJTD-501');
  await expect(assets).not.toContainText('Demo Laptop');
  await openProfileTab(page, 'Bank Account');
  await bank.getByRole('textbox', { name: 'Bank name', exact: true }).clear();
  await bank.getByRole('textbox', { name: 'Account reference', exact: true }).clear();
  await saveProfileDraft(page);
  await page.goto('/#/payroll/bank');
  await bankSearch.fill('Alex Morgan');
  const employeePayment = page.getByRole('row').filter({ hasText: 'Alex Morgan' });
  await expect(employeePayment.getByRole('cell').nth(3)).toHaveText('Not recorded');
  await expect(employeePayment.getByRole('cell').nth(5)).toHaveText('Not recorded');
  await expect(employeePayment).not.toContainText('DEMO-EDU-362');
});

test('employee profile manages tax information and shift assignments', async ({ page }) => {
  await page.goto('/#/employees/profile/EMP-0248');
  const tax = await openProfileTab(page, 'Tax Information (Myanmar)');
  const taxpayerId = tax.getByRole('textbox', { name: 'Taxpayer identification number', exact: true });
  const spouseInsurance = tax.getByRole('combobox', { name: 'Spouse insurance', exact: true });
  await taxpayerId.fill('DEMO-TAX-248');
  await chooseComboboxOption(tax, 'Spouse insurance', 'Employee only');

  const attendance = await openProfileTab(page, 'Attendance shift');
  const shift = attendance.getByRole('combobox', { name: 'Assigned shift', exact: true });
  await chooseComboboxOption(attendance, 'Assigned shift', 'No shift assigned');
  await saveProfileDraft(page);
  await page.reload();
  await openProfileTab(page, 'Attendance shift');
  await expect(shift).toHaveValue('No shift assigned');
  await chooseComboboxOption(attendance, 'Assigned shift', 'Early');
  const fingerprintSetting = attendance.getByRole('checkbox', { name: 'No fingerprint (auto attendance)', exact: true });
  const overtime = attendance.getByRole('textbox', { name: 'Overtime information', exact: true });
  const attendanceCard = attendance.getByRole('textbox', { name: 'Attendance card no.', exact: true });
  await fingerprintSetting.check();
  await overtime.fill('Demo coverage on Fridays');
  await attendanceCard.fill('CARD-DEMO-0248');
  await saveProfileDraft(page);
  await page.reload();
  await openProfileTab(page, 'Attendance shift');
  await expect(shift).toHaveValue('Early');
  await expect(fingerprintSetting).toBeChecked();
  await expect(overtime).toHaveValue('Demo coverage on Fridays');
  await expect(attendanceCard).toHaveValue('CARD-DEMO-0248');

  await openProfileTab(page, 'Tax Information (Myanmar)');
  await expect(taxpayerId).toHaveValue('DEMO-TAX-248');
  await expect(spouseInsurance).toHaveValue('Employee only');
  await taxpayerId.clear();
  await chooseComboboxOption(tax, 'Spouse insurance', 'Not recorded');
  await saveProfileDraft(page);
  await expect(taxpayerId).toHaveValue('');
  await page.goto('/#/attendance');
  await page.getByRole('textbox', { name: 'Search attendance', exact: true }).fill('Alex Morgan');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Alex Morgan' })).toContainText('Early shift');
});

test('attendance settings save a financial year and manage holidays on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/#/settings/attendance');
  await expect(page.getByRole('heading', { name: 'Attendance settings', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Set financial year', exact: true }).click();
  const setYear = page.getByRole('dialog', { name: 'Set financial year', exact: true });
  await setYear.getByLabel('Start date', { exact: true }).fill('2026-07-01');
  await setYear.getByLabel('End date', { exact: true }).fill('2026-06-30');
  await setYear.getByRole('button', { name: 'Save financial year', exact: true }).click();
  await expect(setYear.getByRole('alert')).toContainText('end date must be after');
  await setYear.getByLabel('End date', { exact: true }).fill('2027-06-30');
  await setYear.getByRole('button', { name: 'Save financial year', exact: true }).click();
  await expect(setYear).toBeHidden();

  await page.getByRole('tab', { name: 'Holidays', exact: true }).click();
  const holidays = page.getByRole('tabpanel', { name: 'Holidays', exact: true });
  const holidayTable = holidays.getByRole('table', { name: 'Public Holiday', exact: true });
  const searchHolidays = holidays.getByRole('button', { name: 'Search', exact: true });
  await expect(holidayTable).toHaveCount(0);
  await holidays.getByRole('button', { name: 'Add holiday', exact: true }).click();
  const addHoliday = page.getByRole('dialog', { name: 'Add holiday', exact: true });
  await addHoliday.getByRole('textbox', { name: 'Holiday Type Description', exact: true }).fill('Company day');
  await addHoliday.getByLabel('Holiday Date', { exact: true }).fill('2026-12-29');
  await addHoliday.getByRole('checkbox', { name: 'Thingyan Status', exact: true }).check();
  await addHoliday.getByRole('button', { name: 'Save holiday', exact: true }).click();
  await expect(addHoliday).toBeHidden();

  await expect(holidayTable).toHaveCount(0);
  await searchHolidays.click();
  await expect(holidayTable.getByRole('columnheader')).toHaveText(['Holiday Type Description', 'Holiday Date', 'Created Date', 'Updated Date', 'Actions']);
  const holidayRow = holidayTable.getByRole('row').filter({ hasText: 'Company day' });
  await expect(holidayRow.getByRole('cell').nth(1)).toHaveText('29/12/2026');
  await expect(holidayRow.getByRole('cell').nth(2)).toHaveText(/\d{2}\/\d{2}\/\d{4}/);
  await holidays.getByRole('button', { name: 'Edit holiday: Company day', exact: true }).click();
  const editHoliday = page.getByRole('dialog', { name: 'Edit holiday', exact: true });
  await expect(editHoliday.getByRole('checkbox', { name: 'Thingyan Status', exact: true })).toBeChecked();
  await editHoliday.getByRole('textbox', { name: 'Holiday Type Description', exact: true }).fill('Company observance');
  await editHoliday.getByLabel('Holiday Date', { exact: true }).fill('2026-11-18');
  await editHoliday.getByRole('button', { name: 'Save holiday', exact: true }).click();
  await expect(editHoliday).toBeHidden();

  await page.reload();
  await page.goto('/#/attendance');
  await expect(page.getByRole('main')).toContainText('Company observance');
  await page.goto('/#/settings/attendance');
  await page.getByRole('tab', { name: 'Financial year', exact: true }).click();
  await page.getByRole('button', { name: 'Edit financial year', exact: true }).click();
  const editYear = page.getByRole('dialog', { name: 'Edit financial year', exact: true });
  await expect(editYear.getByLabel('Start date', { exact: true })).toHaveValue('2026-07-01');
  await expect(editYear.getByLabel('End date', { exact: true })).toHaveValue('2027-06-30');
  await editYear.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.getByRole('tab', { name: 'Holidays', exact: true }).click();
  await expect(holidayTable).toHaveCount(0);
  await chooseComboboxOption(holidays, 'Filter by', 'Holiday Date');
  await holidays.getByLabel('Holiday Date', { exact: true }).fill('2026-11-18');
  await searchHolidays.click();
  await expect(holidayTable.getByRole('row').filter({ hasText: 'Company observance' }).getByRole('cell').nth(3)).toHaveText(/\d{2}\/\d{2}\/\d{4}/);
  await holidays.getByRole('button', { name: 'Edit holiday: Company observance', exact: true }).click();
  await expect(editHoliday.getByLabel('Holiday Date', { exact: true })).toHaveValue('2026-11-18');
  await editHoliday.getByRole('button', { name: 'Cancel', exact: true }).click();
  const removeHolidayButton = holidays.getByRole('button', { name: 'Remove holiday: Company observance', exact: true });
  await removeHolidayButton.click();
  const removeHoliday = page.getByRole('dialog', { name: 'Remove holiday', exact: true });
  await removeHoliday.getByRole('button', { name: 'Remove holiday', exact: true }).click();
  await expect(removeHoliday).toBeHidden();
  await page.reload();
  await page.getByRole('tab', { name: 'Holidays', exact: true }).click();
  await searchHolidays.click();
  await expect(removeHolidayButton).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('holiday Excel upload validates rows, skips duplicates, and persists imported holidays', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/#/settings/attendance?tab=holidays');
  const holidays = page.getByRole('tabpanel', { name: 'Holidays', exact: true });

  await holidays.getByRole('button', { name: 'Add holiday', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add holiday', exact: true });
  await add.getByRole('textbox', { name: 'Holiday Type Description', exact: true }).fill('Company day');
  await add.getByLabel('Holiday Date', { exact: true }).fill('2026-12-29');
  await add.getByRole('button', { name: 'Save holiday', exact: true }).click();
  await expect(add).toBeHidden();

  await holidays.getByRole('button', { name: 'Upload Excel', exact: true }).click();
  const upload = page.getByRole('dialog', { name: 'Upload holidays', exact: true });
  const file = upload.getByLabel('Excel file', { exact: true });
  const confirm = upload.getByRole('button', { name: 'Import holidays', exact: true });
  await file.setInputFiles('tests/fixtures/holiday-import-invalid.xlsx');
  await expect(upload).toContainText(/row\s+3/i);
  await expect(confirm).toBeDisabled();

  await file.setInputFiles('tests/fixtures/holiday-import.xlsx');
  await expect(upload.getByRole('columnheader', { name: 'Holiday name', exact: true })).toBeVisible();
  await expect(upload.getByRole('row').filter({ hasText: 'Operations holiday' }).first()).toContainText(/30 Dec 2026|2026-12-30/);
  await expect(confirm).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await confirm.click();
  await expect(upload).toBeHidden();

  await page.reload();
  await holidays.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(holidays.getByRole('button', { name: /^Edit holiday: company day$/i })).toHaveCount(1);
  await expect(holidays.getByRole('button', { name: /^Edit holiday: operations holiday$/i })).toHaveCount(1);
  await expect(holidays.getByRole('button', { name: 'Edit holiday: Office holiday', exact: true })).toBeVisible();
  await expect(holidays.getByRole('button', { name: 'Edit holiday: Unconfirmed holiday', exact: true })).toHaveCount(0);
});

test('attendance settings connect overnight shifts to profiles and daily attendance', async ({ page }) => {
  await page.goto('/#/');
  const settings = page.getByRole('navigation', { name: 'Workspace modules', exact: true });
  await settings.getByRole('button', { name: 'Settings', exact: true }).click();
  await settings.getByRole('link', { name: 'Attendance', exact: true }).click();
  await expect(page).toHaveURL(/#\/settings\/attendance$/);

  const settingsPath = '/#/settings/attendance';
  const profilePath = '/#/employees/profile/EMP-0248';
  const shiftsTab = page.getByRole('tab', { name: 'Shifts', exact: true });
  const shifts = page.getByRole('tabpanel', { name: 'Shifts', exact: true });
  await shiftsTab.click();
  await shifts.getByRole('button', { name: 'Add shift', exact: true }).click();
  const addShift = page.getByRole('dialog', { name: 'Add shift', exact: true });
  await addShift.getByRole('textbox', { name: 'Shift name', exact: true }).fill('Night support');
  await addShift.getByLabel('Start time', { exact: true }).fill('22:00');
  await addShift.getByLabel('End time', { exact: true }).fill('06:00');
  await addShift.getByRole('button', { name: 'Save shift', exact: true }).click();
  await expect(addShift).toBeHidden();
  await expect(shifts).toContainText(/next day/i);

  await page.goto(profilePath);
  const profileShift = await openProfileTab(page, 'Attendance shift');
  const assignedShift = profileShift.getByRole('combobox', { name: 'Assigned shift', exact: true });
  await chooseComboboxOption(profileShift, 'Assigned shift', 'Night support');
  await saveProfileDraft(page);
  await expect(assignedShift).toHaveValue('Night support');

  await page.goto(settingsPath);
  await shiftsTab.click();
  await shifts.getByRole('button', { name: 'Edit shift: Night support', exact: true }).click();
  const editShift = page.getByRole('dialog', { name: 'Edit shift', exact: true });
  await expect(editShift.getByLabel('End time', { exact: true })).toHaveValue('06:00');
  await editShift.getByRole('textbox', { name: 'Shift name', exact: true }).fill('Night operations');
  await editShift.getByLabel('End time', { exact: true }).fill('07:30');
  await editShift.getByRole('button', { name: 'Save shift', exact: true }).click();
  await expect(editShift).toBeHidden();

  await page.goto('/#/attendance');
  await chooseComboboxOption(page.getByRole('main'), 'Filter attendance by shift', 'Night operations');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  const employeeRow = page.getByRole('row').filter({ hasText: 'Alex Morgan' });
  await expect(employeeRow).toContainText('Night operations');
  await expect(employeeRow).toContainText('07:30');

  await page.goto('/#/overtime/weekly');
  await page.getByRole('textbox', { name: 'Search weekly hours', exact: true }).fill('Alex Morgan');
  await expect(employeeRow.getByRole('cell', { name: '47.5h', exact: true })).toBeVisible();

  await page.goto('/#/attendance/shifts');
  await page.getByRole('link', { name: 'Manage shifts', exact: true }).click();
  await expect(shiftsTab).toHaveAttribute('aria-selected', 'true');
  const removeShiftButton = shifts.getByRole('button', { name: 'Remove shift: Night operations', exact: true });
  await removeShiftButton.click();
  const removeShift = page.getByRole('dialog', { name: 'Remove shift', exact: true });
  await removeShift.getByRole('button', { name: 'Remove shift', exact: true }).click();
  await expect(removeShift.getByRole('alert')).toBeVisible();
  await removeShift.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.goto(profilePath);
  await openProfileTab(page, 'Attendance shift');
  await expect(assignedShift).toHaveValue('Night operations');
  await chooseComboboxOption(profileShift, 'Assigned shift', 'No shift assigned');
  await saveProfileDraft(page);
  await expect(assignedShift).toHaveValue('No shift assigned');

  await page.goto(settingsPath);
  await shiftsTab.click();
  await removeShiftButton.click();
  await removeShift.getByRole('button', { name: 'Remove shift', exact: true }).click();
  await expect(removeShift).toBeHidden();
  await page.reload();
  await shiftsTab.click();
  await expect(removeShiftButton).toHaveCount(0);
});

test('attendance assignment settings manage fingerprint IDs and employee shifts', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const fingerprintLogs = '/#/attendance/fingerprints';
  await page.goto(fingerprintLogs);
  const fingerprintSettingsLink = page.getByRole('link', { name: 'Manage fingerprints', exact: true });
  await fingerprintSettingsLink.click();
  const fingerprintsTab = page.getByRole('tab', { name: 'Fingerprint assignments', exact: true });
  await expect(fingerprintsTab).toHaveAttribute('aria-selected', 'true');

  const fingerprints = page.getByRole('tabpanel', { name: 'Fingerprint assignments', exact: true });
  const assignFingerprint = fingerprints.getByRole('button', { name: 'For One Staff', exact: true });
  const fingerprintTable = fingerprints.getByRole('table', { name: 'Finger Print Assign', exact: true });
  const searchFingerprints = fingerprints.getByRole('button', { name: 'Search', exact: true });
  const newFingerprint = page.getByRole('dialog', { name: 'Assign fingerprint', exact: true });
  const employeePicker = newFingerprint.getByRole('combobox', { name: 'Staff No', exact: true });
  const alexOption = page.getByRole('option', { name: /Alex Morgan.*EMP-0248.*HR Team/ });
  await assignFingerprint.click();
  await chooseComboboxOption(newFingerprint, 'Department', 'Finance & Account Dept');
  await employeePicker.fill('EMP-0248');
  await expect(alexOption).toHaveCount(0);
  await employeePicker.fill('EMP-0115');
  await expect(page.getByRole('option', { name: /Daniel Lee.*EMP-0115.*Finance/ })).toBeVisible();

  await employeePicker.press('Escape');
  await expect(newFingerprint).toBeVisible();
  await chooseComboboxOption(newFingerprint, 'Department', 'HR Team');
  await employeePicker.fill('EMP-0248');
  await expect(alexOption).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await employeePicker.press('ArrowDown');
  await employeePicker.press('Enter');
  await expect(employeePicker).toHaveValue(/Alex Morgan/);
  await expect(newFingerprint.getByRole('textbox', { name: 'Staff Name', exact: true })).toHaveValue('Alex Morgan');
  await newFingerprint.getByRole('textbox', { name: 'Finger Print No', exact: true }).fill('FP-DEMO-248');
  await newFingerprint.getByRole('button', { name: 'Save fingerprint assignment', exact: true }).click();
  await expect(newFingerprint).toBeHidden();
  await expect(fingerprintTable).toHaveCount(0);
  await searchFingerprints.click();
  await expect(fingerprintTable.getByRole('columnheader')).toHaveText(['Staff No', 'Staff Name', 'Finger Print No', 'Created Date', 'Updated Date', 'Actions']);
  await expect(fingerprintTable.getByRole('row').filter({ hasText: 'Alex Morgan' }).getByRole('cell').nth(3)).toHaveText(/\d{2}\/\d{2}\/\d{4}/);
  const editFingerprint = fingerprints.getByRole('button', { name: 'Edit fingerprint assignment for Alex Morgan', exact: true });
  await expect(editFingerprint).toBeVisible();

  await assignFingerprint.click();
  await employeePicker.fill('Sarah Chen');
  await page.getByRole('option', { name: /Sarah Chen.*EMP-0102/ }).click();
  await newFingerprint.getByRole('textbox', { name: 'Finger Print No', exact: true }).fill('fp-demo-248');
  await newFingerprint.getByRole('button', { name: 'Save fingerprint assignment', exact: true }).click();
  await expect(newFingerprint.getByRole('alert')).toBeVisible();
  await newFingerprint.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.reload();
  await searchFingerprints.click();
  await editFingerprint.click();
  const fingerprintEditor = page.getByRole('dialog', { name: 'Edit fingerprint assignment', exact: true });
  const fingerprintId = fingerprintEditor.getByRole('textbox', { name: 'Finger Print No', exact: true });
  await expect(fingerprintId).toHaveValue('FP-DEMO-248');
  await fingerprintId.fill('FP-DEMO-249');
  await fingerprintEditor.getByRole('button', { name: 'Save fingerprint assignment', exact: true }).click();
  await expect(fingerprintEditor).toBeHidden();
  await expect(fingerprintTable.getByRole('row').filter({ hasText: 'Alex Morgan' }).getByRole('cell').nth(4)).toHaveText(/\d{2}\/\d{2}\/\d{4}/);

  await page.goto(fingerprintLogs);
  await page.getByRole('textbox', { name: 'Search device logs', exact: true }).fill('FP-DEMO-249');
  await expect(page.getByRole('row').filter({ hasText: 'Alex Morgan' })).toContainText('FP-DEMO-249');
  await fingerprintSettingsLink.click();
  await searchFingerprints.click();
  await fingerprints.getByRole('button', { name: 'Remove fingerprint assignment for Alex Morgan', exact: true }).click();
  const removeFingerprint = page.getByRole('dialog', { name: 'Remove fingerprint assignment', exact: true });
  await removeFingerprint.getByRole('button', { name: 'Remove fingerprint assignment', exact: true }).click();
  await expect(editFingerprint).toHaveCount(0);

  await assignFingerprint.click();
  await employeePicker.fill('Sarah Chen');
  await page.getByRole('option', { name: /Sarah Chen.*EMP-0102/ }).click();
  await newFingerprint.getByRole('button', { name: 'Use Staff No as Finger Print No', exact: true }).click();
  await expect(newFingerprint).toBeHidden();
  await fingerprints.getByRole('button', { name: 'For All Staff', exact: true }).click();
  await page.getByRole('dialog', { name: 'For All Staff', exact: true }).getByRole('button', { name: 'Assign staff numbers', exact: true }).click();
  await chooseComboboxOption(fingerprints, 'Filter by', 'Finger Print No');
  await fingerprints.getByRole('searchbox', { name: 'Search text', exact: true }).fill('EMP-0248');
  await expect(fingerprintTable).toHaveCount(0);
  await searchFingerprints.click();
  await expect(fingerprintTable.getByRole('row')).toHaveCount(2);
  await expect(fingerprintTable.getByRole('row').filter({ hasText: 'Alex Morgan' }).getByRole('cell').nth(2)).toHaveText('EMP-0248');
  await fingerprints.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(fingerprintTable).toHaveCount(0);

  await page.goto('/#/attendance/shifts');
  await page.getByRole('link', { name: 'Manage assignments', exact: true }).click();
  await expect(page).toHaveURL(/#\/settings\/attendance\?tab=shifts&section=assignments$/);
  const shiftsTab = page.getByRole('tab', { name: 'Shifts', exact: true });
  const shiftsPanel = page.getByRole('tabpanel', { name: 'Shifts', exact: true });
  const shifts = shiftsPanel.getByRole('region', { name: 'Shift assignments', exact: true });
  await expect(shiftsTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'Shift assignments', exact: true })).toHaveCount(0);
  await expect(shiftsPanel.getByRole('region', { name: 'Shift definitions', exact: true })).toBeVisible();
  await expect(shifts).toBeFocused();
  await shifts.getByRole('textbox', { name: 'Search shift assignments', exact: true }).fill('Alex Morgan');
  await shifts.getByRole('button', { name: 'Remove shift assignment for Alex Morgan', exact: true }).click();
  const removeShift = page.getByRole('dialog', { name: 'Remove shift assignment', exact: true });
  await removeShift.getByRole('button', { name: 'Remove shift assignment', exact: true }).click();
  await expect(removeShift).toBeHidden();

  await shifts.getByRole('button', { name: 'Assign shift', exact: true }).click();
  const newShift = page.getByRole('dialog', { name: 'Assign shift', exact: true });
  await newShift.getByRole('combobox', { name: 'Employee', exact: true }).selectOption('EMP-0248');
  await newShift.getByRole('combobox', { name: 'Shift', exact: true }).selectOption('Early');
  await newShift.getByRole('button', { name: 'Save shift assignment', exact: true }).click();
  await expect(newShift).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  await page.goto('/#/employees/profile/EMP-0248');
  const profileShift = await openProfileTab(page, 'Attendance shift');
  await expect(profileShift.getByRole('combobox', { name: 'Assigned shift', exact: true })).toHaveValue('Early');

  await page.goto('/#/settings/attendance?tab=shift-assignments');
  await expect(shiftsTab).toHaveAttribute('aria-selected', 'true');
  await expect(shifts).toBeFocused();
});

test('named shift definitions keep their working days for all assigned employees', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const settingsPath = '/#/settings/attendance?tab=shifts&section=assignments';
  await page.goto(settingsPath);
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1') !== null);
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    for (const shift of data.attendanceShifts) delete shift.workingDays;
    const employee = data.employees.find((item: { id: string }) => item.id === 'EMP-0248');
    employee.shiftSchedule = {
      Monday: 'Day', Tuesday: 'Day', Wednesday: '', Thursday: 'Day', Friday: 'Day', Saturday: 'Early', Sunday: 'Evening',
    };
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();

  const definitions = page.getByRole('region', { name: 'Shift definitions', exact: true });
  const assignments = page.getByRole('region', { name: 'Shift assignments', exact: true });
  const search = assignments.getByRole('textbox', { name: 'Search shift assignments', exact: true });
  const alex = assignments.getByRole('row').filter({ hasText: 'Alex Morgan' });
  const sarah = assignments.getByRole('row').filter({ hasText: 'Sarah Chen' });
  await search.fill('Alex Morgan');
  await expect(alex.getByRole('cell', { name: 'Saved weekly schedule', exact: true })).toBeVisible();
  await search.fill('Sarah Chen');
  await expect(sarah.getByRole('cell', { name: 'Day', exact: true })).toBeVisible();
  const dayDefinition = definitions.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Edit shift: Day', exact: true }) });
  await expect(dayDefinition.locator('[data-weekday="Monday"] dd')).toHaveText('Day');
  await expect(dayDefinition.locator('[data-weekday="Saturday"] dd')).toHaveText('Off');

  await page.goto('/#/employees/profile/EMP-0248');
  const legacyProfile = await openProfileTab(page, 'Attendance shift');
  await expect(legacyProfile.locator('[data-weekday="Saturday"] dd')).toHaveText('Early');
  await expect(legacyProfile.locator('[data-weekday="Sunday"] dd')).toHaveText('Evening');

  await page.goto(settingsPath);
  await definitions.getByRole('button', { name: 'Add shift', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add shift', exact: true });
  await add.getByRole('textbox', { name: 'Shift name', exact: true }).fill('Weekend coverage');
  await add.getByLabel('Start time', { exact: true }).fill('09:00');
  await add.getByLabel('End time', { exact: true }).fill('18:00');
  for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']) {
    await expect(add.getByRole('checkbox', { name: day, exact: true })).toBeChecked();
  }
  for (const day of ['Saturday', 'Sunday']) {
    await expect(add.getByRole('checkbox', { name: day, exact: true })).not.toBeChecked();
  }
  await add.getByRole('checkbox', { name: 'Wednesday', exact: true }).uncheck();
  await add.getByRole('checkbox', { name: 'Saturday', exact: true }).check();
  await add.getByRole('checkbox', { name: 'Sunday', exact: true }).check();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await add.getByRole('button', { name: 'Save shift', exact: true }).click();
  await expect(add).toBeHidden();

  const assign = page.getByRole('dialog', { name: 'Assign shift', exact: true });
  for (const employee of ['EMP-0248', 'EMP-0102']) {
    await assignments.getByRole('button', { name: 'Assign shift', exact: true }).click();
    await assign.getByRole('combobox', { name: 'Employee', exact: true }).selectOption(employee);
    await assign.getByRole('combobox', { name: 'Shift', exact: true }).selectOption({ label: 'Weekend coverage' });
    await expect(assign.getByRole('checkbox', { name: 'Saturday', exact: true })).toHaveCount(0);
    await expect(assign.getByRole('combobox', { name: 'Saturday', exact: true })).toHaveCount(0);
    await assign.getByRole('button', { name: 'Save shift assignment', exact: true }).click();
    await expect(assign).toBeHidden();
  }

  await page.reload();
  const weekendDefinition = definitions.getByRole('listitem').filter({
    has: page.getByRole('button', { name: 'Edit shift: Weekend coverage', exact: true }),
  });
  const wednesday = weekendDefinition.locator('[data-weekday="Wednesday"]');
  const saturday = weekendDefinition.locator('[data-weekday="Saturday"]');
  const sunday = weekendDefinition.locator('[data-weekday="Sunday"]');
  await expect(weekendDefinition.locator('[data-weekday] dt')).toHaveText(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  await expect(wednesday.locator('dd')).toHaveText('Off');
  await expect(saturday.locator('dd')).toHaveText('Weekend coverage');
  await expect(sunday.locator('dd')).toHaveText('Weekend coverage');
  const workingBackground = await saturday.evaluate(element => getComputedStyle(element).backgroundColor);
  const offBackground = await wednesday.evaluate(element => getComputedStyle(element).backgroundColor);
  expect(workingBackground).not.toBe(offBackground);

  await expect(assignments.getByRole('columnheader', { name: 'Shift', exact: true })).toBeVisible();
  await expect(assignments.locator('[data-weekday]')).toHaveCount(0);
  await search.fill('Alex Morgan');
  await expect(alex.getByRole('cell', { name: 'Weekend coverage', exact: true })).toBeVisible();
  await search.fill('Sarah Chen');
  await expect(sarah.getByRole('cell', { name: 'Weekend coverage', exact: true })).toBeVisible();

  await page.goto('/#/attendance');
  await page.getByRole('textbox', { name: 'Search attendance', exact: true }).fill('Alex Morgan');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  const employeeRow = page.getByRole('row').filter({ hasText: 'Alex Morgan' });
  await expect(employeeRow.getByRole('cell', { name: 'Off', exact: true })).toBeVisible();

  await page.goto(settingsPath);
  await definitions.getByRole('button', { name: 'Edit shift: Weekend coverage', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit shift', exact: true });
  await expect(edit.getByRole('checkbox', { name: 'Saturday', exact: true })).toBeChecked();
  await expect(edit.getByRole('checkbox', { name: 'Sunday', exact: true })).toBeChecked();
  await expect(edit.getByRole('checkbox', { name: 'Wednesday', exact: true })).not.toBeChecked();
  await edit.getByRole('checkbox', { name: 'Saturday', exact: true }).uncheck();
  await edit.getByRole('checkbox', { name: 'Sunday', exact: true }).uncheck();
  await edit.getByRole('checkbox', { name: 'Wednesday', exact: true }).check();
  await edit.getByRole('button', { name: 'Save shift', exact: true }).click();
  await expect(edit).toBeHidden();

  await expect(wednesday.locator('dd')).toHaveText('Weekend coverage');
  await expect(wednesday).toHaveCSS('background-color', workingBackground);
  await expect(saturday.locator('dd')).toHaveText('Off');
  await expect(saturday).toHaveCSS('background-color', offBackground);
  await expect(sunday.locator('dd')).toHaveText('Off');

  await page.goto('/#/employees/profile/EMP-0248');
  const profileShift = await openProfileTab(page, 'Attendance shift');
  await expect(profileShift.locator('[data-weekday="Wednesday"] dd')).toHaveText('Weekend coverage');
  await expect(profileShift.locator('[data-weekday="Sunday"] dd')).toHaveText('Off');

  await page.goto('/#/attendance');
  await page.getByRole('textbox', { name: 'Search attendance', exact: true }).fill('Alex Morgan');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(employeeRow).toContainText('Weekend coverage');
  await page.goto('/#/overtime/weekly');
  await page.getByRole('textbox', { name: 'Search weekly hours', exact: true }).fill('Alex Morgan');
  await expect(employeeRow.getByRole('cell', { name: '45h', exact: true })).toBeVisible();
});

test('approver groups migrate legacy Leave assignments and prefer class-specific coverage', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('people-program-approvers', JSON.stringify([{
      id: 'AP-legacy', department: 'HR Team', classType: 'Class A', approverId: 'EMP-0248', backupId: 'EMP-0115',
    }]));
  });
  await page.goto('/#/leave/approvers');
  const savedLegacy = page.getByRole('table', { name: 'Leave approver groups', exact: true }).getByRole('row').filter({ hasText: 'AP-legacy' });
  await expect(savedLegacy).toContainText('HR Team');
  await expect(savedLegacy).toContainText('Class A');
  await expect(savedLegacy).toContainText('Alex Morgan');

  await page.getByRole('link', { name: 'Manage approvers', exact: true }).click();
  const approvers = page.getByRole('tabpanel', { name: 'Approvers', exact: true });
  const settingsTable = approvers.getByRole('table', { name: 'Approver groups', exact: true });
  await expect(settingsTable).toHaveCount(0);
  await approvers.getByRole('button', { name: 'Filter', exact: true }).click();
  const filters = approvers.getByRole('form', { name: 'Approver group filters' });
  await filters.getByRole('textbox', { name: 'Filter value' }).fill('AP-legacy');
  await expect(settingsTable).toHaveCount(0);
  await filters.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(settingsTable.getByRole('columnheader')).toHaveText(['Group No', 'Group Name', 'Status', 'Created Date', 'Actions']);
  await approvers.getByRole('button', { name: 'Edit group: HR Team', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit approver group', exact: true });
  await expect(edit.getByRole('textbox', { name: 'Group code', exact: true })).toHaveValue('AP-legacy');
  await expect(edit.getByRole('checkbox', { name: 'HR Team', exact: true })).toBeChecked();
  await expect(edit.getByRole('button', { name: 'Remove Daniel Lee', exact: true })).toBeVisible();
  await edit.getByRole('searchbox', { name: 'Search staff', exact: true }).fill('EMP-0206');
  await edit.getByRole('button', { name: 'Add Chloe Bennett', exact: true }).click();
  await edit.getByRole('button', { name: 'Make Chloe Bennett primary', exact: true }).click();
  await edit.getByRole('button', { name: 'Remove Alex Morgan', exact: true }).click();
  await edit.getByRole('button', { name: 'Save group', exact: true }).click();
  await expect(edit).toBeHidden();

  await approvers.getByRole('button', { name: 'Add group', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add approver group', exact: true });
  await add.getByRole('textbox', { name: 'Group code', exact: true }).fill('LEAVE-GENERAL');
  await add.getByRole('textbox', { name: 'Group name', exact: true }).fill('General leave reviewers');
  await add.getByRole('combobox', { name: 'Approval workflow', exact: true }).selectOption('Leave');
  await chooseComboboxOption(add, 'Employee class', 'Class A');
  await add.getByRole('checkbox', { name: 'HR Team', exact: true }).click();
  await add.getByRole('checkbox', { name: 'Community Relation Dept', exact: true }).click();
  await add.getByRole('searchbox', { name: 'Search staff', exact: true }).fill('Maya Wilson');
  await add.getByRole('button', { name: 'Add Maya Wilson', exact: true }).click();
  await add.getByRole('button', { name: 'Save group', exact: true }).click();
  await expect(add.getByRole('alert')).toContainText('already covers HR Team');
  await add.getByRole('button', { name: 'Show employee class options' }).click();
  await add.getByRole('option', { name: 'All classes', exact: true }).click();
  await add.getByRole('button', { name: 'Save group', exact: true }).click();
  await expect(add).toBeHidden();

  await page.goto('/#/leave/approvers');
  await page.reload();
  await expect(savedLegacy).toContainText('Chloe Bennett');
  await expect(page.getByRole('table', { name: 'Leave approver groups', exact: true })).toContainText('General leave reviewers');

  await page.goto('/#/leave');
  await page.getByRole('button', { name: 'View LR-0101', exact: true }).click();
  const request = page.getByRole('dialog', { name: 'Leave request details', exact: true });
  await expect(request.getByText('Configured primary approver', { exact: true }).locator('..')).toContainText('Chloe Bennett');
  await expect(request.getByText('Configured backup approver', { exact: true }).locator('..')).toContainText('Daniel Lee');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'View LR-0102', exact: true }).click();
  await expect(request.getByText('Configured primary approver', { exact: true }).locator('..')).toContainText('Maya Wilson');
});

test('approver groups manage multi-department Overtime reviewers on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const attendanceSettings = '/#/settings/attendance?tab=approvers';
  await page.goto(attendanceSettings);
  const approvers = page.getByRole('tabpanel', { name: 'Approvers', exact: true });
  const filters = approvers.getByRole('form', { name: 'Approver group filters' });
  const filterValue = filters.getByRole('textbox', { name: 'Filter value' });
  const group = approvers.getByRole('row').filter({ hasText: 'FIELD-OT' });
  const filter = approvers.getByRole('button', { name: 'Filter', exact: true });
  async function filterByStatus(status: string) {
    if (!(await filters.isVisible())) await filter.click();
    await chooseComboboxOption(filters, 'Search field', 'Status');
    await filterValue.fill(status);
    await filters.getByRole('button', { name: 'Search', exact: true }).click();
  }
  await approvers.getByRole('button', { name: 'Add group', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add approver group', exact: true });
  await add.getByRole('textbox', { name: 'Group code', exact: true }).fill('FIELD-OT');
  await add.getByRole('textbox', { name: 'Group name', exact: true }).fill('Field overtime');
  await add.getByRole('combobox', { name: 'Approval workflow', exact: true }).selectOption('Overtime');
  await add.getByRole('checkbox', { name: 'Require each reviewer to approve in order' }).uncheck();
  await chooseComboboxOption(add, 'Employee class', 'Class B');
  await add.getByRole('checkbox', { name: 'Power Section', exact: true }).click();
  await add.getByRole('checkbox', { name: 'Zone Maintenance & Security Section', exact: true }).click();
  for (const name of ['Sarah Chen', 'Daniel Lee', 'Maya Wilson']) {
    await add.getByRole('searchbox', { name: 'Search staff', exact: true }).fill(name);
    await add.getByRole('button', { name: `Add ${name}`, exact: true }).click();
  }
  await add.getByRole('button', { name: 'Make Maya Wilson primary', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await add.getByRole('button', { name: 'Save group', exact: true }).click();
  await expect(add).toBeHidden();
  await expect(group).toHaveCount(0);

  await filterByStatus('Leave');
  await expect(group).toHaveCount(0);
  await filters.getByRole('radio', { name: 'Contains', exact: true }).check();
  await filterByStatus('time');
  await expect(group.locator('td:nth-child(-n+4)')).toHaveText(['FIELD-OT', 'Field overtime', 'Overtime', /\d\d\/\d\d\/\d{4} .* [AP]M/]);
  const createdDate = (await group.getByRole('cell').nth(3).innerText()).split(' ')[0].split('/').reverse().join('-');
  await chooseComboboxOption(filters, 'Search field', 'Created Date');
  await filters.getByLabel('Created Date', { exact: true }).fill(createdDate);
  await filters.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(group).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await filters.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(group).toHaveCount(0);

  await page.reload();
  await filterByStatus('Overtime');
  await approvers.getByRole('button', { name: 'Edit group: Field overtime', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit approver group', exact: true });
  await expect(edit.getByRole('checkbox', { name: 'Power Section', exact: true })).toBeChecked();
  await expect(edit.getByRole('checkbox', { name: 'Zone Maintenance & Security Section', exact: true })).toBeChecked();
  await expect(edit.getByRole('button', { name: 'Remove Daniel Lee', exact: true })).toBeVisible();
  await edit.getByRole('textbox', { name: 'Group name', exact: true }).fill('Field overtime review');
  await edit.getByRole('button', { name: 'Remove Daniel Lee', exact: true }).click();
  await edit.getByRole('button', { name: 'Save group', exact: true }).click();
  await expect(edit).toBeHidden();

  await page.goto('/#/overtime/pending');
  const request = page.getByRole('dialog', { name: 'Review overtime request', exact: true });
  for (const requestId of ['OT-0031', 'OT-0032']) {
    await page.getByRole('button', { name: `Review overtime request ${requestId}`, exact: true }).click();
    await expect(request.getByText('Configured primary approver', { exact: true }).locator('..')).toContainText('Maya Wilson');
    await expect(request.getByText('Configured backup approver', { exact: true }).locator('..')).toContainText('Sarah Chen');
    await page.keyboard.press('Escape');
  }

  await page.goto(attendanceSettings);
  await filterByStatus('Overtime');
  await approvers.getByRole('button', { name: 'Remove group: Field overtime review', exact: true }).click();
  const remove = page.getByRole('dialog', { name: 'Remove approver group', exact: true });
  await remove.getByRole('button', { name: 'Remove group', exact: true }).click();
  await expect(remove).toBeHidden();
  await page.reload();
  await filterByStatus('Overtime');
  await expect(group).toHaveCount(0);
});

test('payroll departments preload eligible employees and save draft selection and approver', async ({ page }) => {
  const groupName = 'Department payroll';
  await createPayrollGroup(page, groupName, '2026-11', { departments: ['Admin Team', 'HR Team'], approver: 'Maya Wilson' });
  const main = page.getByRole('main');
  const draft = main.getByRole('region', { name: 'Draft payroll table', exact: true });
  const selectAll = draft.getByRole('checkbox', { name: 'Select all employees', exact: true });
  const alex = draft.getByRole('checkbox', { name: 'Select Alex Morgan', exact: true });
  const sarah = draft.getByRole('checkbox', { name: 'Select Sarah Chen', exact: true });
  const sai = draft.getByRole('checkbox', { name: 'Select Samuel Foster', exact: true });
  const search = main.getByRole('textbox', { name: 'Search payroll employees', exact: true });
  const generate = main.getByRole('button', { name: 'Generate payroll', exact: true });

  async function expectGroupDetails() {
    const departments = main.getByText('Departments covered', { exact: true }).locator('..');
    await expect(departments).toContainText('Admin Team');
    await expect(departments).toContainText('HR Team');
    await expect(main.getByText('Approver', { exact: true }).locator('..')).toContainText('Maya Wilson');
  }

  await expectGroupDetails();
  await expect(draft).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Draft payroll', exact: true })).toHaveCount(0);
  await expect(main.getByText(/^\d+ of \d+ selected$/)).toHaveCount(0);
  await expect(selectAll).toBeChecked();
  await expect(alex).toBeChecked();
  await expect(sarah).toBeChecked();
  await main.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(sai).toBeChecked();
  await selectAll.click();
  await expect(sai).not.toBeChecked();
  await expect(selectAll).not.toBeChecked();
  await expect(generate).toBeDisabled();
  await selectAll.click();
  await expect(selectAll).toBeChecked();

  await search.fill('HR Team');
  await expect(alex).toBeChecked();
  await expect(sarah).toBeChecked();
  await selectAll.click();
  await expect(alex).not.toBeChecked();
  await expect(sarah).not.toBeChecked();
  await search.fill('Daniel Lee');
  await expect(draft.getByRole('checkbox', { name: 'Select Daniel Lee', exact: true })).toHaveCount(0);
  await search.clear();
  await expect(selectAll).toHaveAttribute('aria-checked', 'mixed');

  await page.reload();
  await main.getByRole('button', { name: groupName, exact: true }).click();
  await expectGroupDetails();
  await expect(selectAll).toHaveAttribute('aria-checked', 'mixed');
  await expect(alex).not.toBeChecked();
  await expect(sarah).not.toBeChecked();
  await sarah.click();
  await expect(sarah).toBeChecked();
  await generate.click();

  const generated = main.getByRole('region', { name: 'Generated payroll table', exact: true });
  await expect(generated.getByRole('row', { name: /Sarah Chen/ })).toBeVisible();
  await expect(generated.getByRole('row', { name: /Samuel Foster/ })).toBeVisible();
  await expect(generated.locator('tbody tr')).toHaveCount(5);
  await expect(generated.getByRole('row', { name: /Alex Morgan|Daniel Lee/ })).toHaveCount(0);
  await expect(generated.getByRole('checkbox')).toHaveCount(0);
  await expectGroupDetails();
});

test('payroll groups generate and preserve estimated Myanmar tax and net pay', async ({ page }) => {
  const groupName = 'Field office payroll';
  const period = '2026-11';
  const main = page.getByRole('main');
  const taxHeader = main.getByRole('columnheader', { name: 'Estimated income tax (MMK)', exact: true });
  const alex = main.getByRole('row', { name: /Alex Morgan/ });
  const viewTax = alex.getByRole('button', { name: 'View income tax details for Alex Morgan, 28,867', exact: true });
  const taxDetails = page.getByRole('dialog', { name: 'Myanmar income tax', exact: true });

  await createPayrollGroup(page, groupName, period);
  await expect(main.getByRole('region', { name: 'Draft payroll table', exact: true })).toBeVisible();
  await selectOnlyPayrollEmployee(page, 'Alex Morgan');
  await expect(alex).toContainText('850,000');
  await expect(taxHeader).toHaveCount(0);
  await expect(viewTax).toHaveCount(0);

  await main.getByRole('button', { name: 'Generate payroll', exact: true }).click();
  await expect(main.getByRole('region', { name: 'Generated payroll table', exact: true })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Generated payroll', exact: true })).toHaveCount(0);
  await expect(main.getByText('Scroll horizontally to see all columns.', { exact: true })).toHaveCount(0);
  await expect(main.getByText('1 employee', { exact: true })).toHaveCount(0);
  await expect(main.getByText(/Late deductions use recorded late minutes|Year-to-date withholding requires review/)).toHaveCount(0);
  await expect(main.getByText(/^(Late|Unpaid leave) deduction rate$/)).toHaveCount(0);
  await expect(main.getByRole('link', { name: 'Myanmar Union Taxation Law 2026' })).toHaveCount(0);
  await expect(taxHeader).toBeVisible();
  await expect(alex).toContainText('Rate not set');
  await expect(alex).toContainText('28,867');
  await expect(alex).toContainText('876,133');
  await expect(viewTax).toHaveText('28,867');
  await viewTax.click();
  await expect(taxDetails).toBeVisible();
  await expect(taxDetails).toContainText('EMP-0248');
  await expect(taxDetails).toContainText('Estimated income tax for November 2026');
  await expect(taxDetails).toContainText('28,867');
  await expect(taxDetails).toContainText(/Projected annual earnings\s*11,160,000/);
  await expect(taxDetails).toContainText(/Basic relief\s*2,232,000/);
  await expect(taxDetails).toContainText(/Annual taxable income\s*8,928,000/);
  await expect(taxDetails).toContainText(/Estimated annual tax\s*346,400/);
  await expect(taxDetails).toContainText(/Tax withheld before this payroll\s*Not recorded/);
  const fivePercentBand = taxDetails.getByRole('row', { name: /\b5%/ });
  await expect(fivePercentBand).toContainText('6,928,000');
  await expect(fivePercentBand).toContainText('346,400');
  await taxDetails.getByText('Additional reliefs', { exact: true }).click();
  await expect(taxDetails.getByText('Eligible parent relief', { exact: true })).toBeVisible();
  await expect(taxDetails).toContainText(/Eligible parent relief\s*Not recorded/);
  await expect(taxDetails.getByRole('link', { name: 'Myanmar Union Taxation Law 2026' })).toBeVisible();
  await taxDetails.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(taxDetails).toBeHidden();
  await expect(viewTax).toBeFocused();

  await page.goto('/#/employees/profile/EMP-0248');
  const job = await openProfileTab(page, 'Job Information');
  const salary = job.getByRole('spinbutton', { name: 'Basic salary (MMK)', exact: true });
  await salary.fill('900000');
  await saveProfileDraft(page);
  await expect(salary).toHaveValue('900000');

  await page.goto('/#/payroll');
  await page.reload();
  const group = main.getByRole('row', { name: new RegExp(groupName) });
  await expect(group).toContainText('November 2026');
  await expect(group).toContainText('Generated');
  await group.getByRole('button', { name: groupName, exact: true }).click();
  await expect(taxHeader).toBeVisible();
  await expect(alex).toContainText('850,000');
  await expect(alex).toContainText('28,867');
  await expect(alex).toContainText('876,133');
  await viewTax.press('Enter');
  await expect(taxDetails).toContainText('11,160,000');
  await expect(taxDetails).toContainText('28,867');
  await page.keyboard.press('Escape');
  await expect(taxDetails).toBeHidden();

  const downloadPromise = page.waitForEvent('download');
  await main.getByRole('button', { name: 'Export payroll', exact: true }).click();
  const download = await downloadPromise;
  const csv = await readFile((await download.path())!, 'utf8');
  expect(csv).toContain('"Estimated income tax (MMK)","Estimated net pay (MMK)"');
  expect(csv).toContain('"930000","28867","876133"');

  await page.goto('/#/payroll/tax');
  await expect(main.getByRole('heading', { name: 'Tax Reports', exact: true })).toBeVisible();
  await expect(alex).toContainText(groupName);
  await expect(alex).toContainText('28,867');
  const taxDownloadPromise = page.waitForEvent('download');
  await main.getByRole('button', { name: 'Export CSV', exact: true }).click();
  const taxDownload = await taxDownloadPromise;
  const taxCsv = await readFile((await taxDownload.path())!, 'utf8');
  expect(taxCsv).toContain('"Field office payroll","EMP-0248","Alex Morgan","930000","28867"');
  expect(taxCsv).toContain('"Payroll start date","Payroll end date"');
  expect(taxCsv).toContain('"2026-11-01","2026-11-30"');
  await main.getByLabel('Payroll period', { exact: true }).fill('2026-12-15');
  await expect(main.getByRole('heading', { name: 'No generated payroll for this period', exact: true })).toBeVisible();
});

test('generated payroll income tax details explain a midyear hire at mobile width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await createPayrollGroup(page, 'New hire payroll', '2026-11', { departments: ['Admin Team'] });
  await selectOnlyPayrollEmployee(page, 'Olivia Tan');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Generate payroll', exact: true }).click();

  const viewTax = main.getByRole('button', { name: 'View income tax details for Olivia Tan, Needs review', exact: true });
  await expect(viewTax).toHaveText('Needs review');
  await viewTax.click();
  const taxDetails = page.getByRole('dialog', { name: 'Myanmar income tax', exact: true });
  await expect(taxDetails).toContainText('EMP-0285');
  await expect(taxDetails).toContainText(/start date.*start of this tax year/);
  await expect(taxDetails.getByRole('table')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('publishing payroll makes the employee’s own payslip available on mobile', async ({ page, context }) => {
  test.setTimeout(60_000);
  const groupName = 'November HR payroll';
  const password = 'Payroll-Payslip-Demo-2026';
  await openUserAccounts(page);
  await resetUserPassword(page, 'Alex Morgan', password);
  await createPayrollGroup(page, groupName, '2026-11');

  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Generate payroll', exact: true }).click();
  const generated = main.getByRole('region', { name: 'Generated payroll table', exact: true });
  await expect(generated.getByRole('row', { name: /Alex Morgan/ })).toBeVisible();
  await expect(generated.getByRole('row', { name: /Sarah Chen/ })).toBeVisible();

  const mobile = await context.newPage();
  try {
    await mobile.setViewportSize({ width: 390, height: 844 });
    await mobile.goto('/#/settings/employee?tab=user');
    await expect(mobile.getByRole('heading', { name: 'User Detail', exact: true })).toBeVisible();
    await mobile.getByRole('button', { name: 'Sign out', exact: true }).click();
    await signInAs(mobile, 'emp-0248', password);
    await mobile.getByRole('button', { name: 'Open navigation', exact: true }).click();
    await mobile.getByRole('link', { name: 'My payslips', exact: true }).click();
    const employeeMain = mobile.getByRole('main');
    await expect(employeeMain.getByRole('heading', { name: 'My payslips', exact: true })).toBeVisible();
    await expect(employeeMain.getByRole('heading', { name: 'No published payslips', exact: true })).toBeVisible();

    await main.getByRole('button', { name: 'Publish payslips', exact: true }).click();
    await expect(main.getByText('Published', { exact: true })).toBeVisible();
    await expect(main.getByRole('button', { name: 'Publish payslips', exact: true })).toHaveCount(0);

    const slips = employeeMain.getByRole('region', { name: 'Published payslips', exact: true });
    const view = slips.getByRole('button', { name: `View ${groupName} payslip`, exact: true });
    await expect(view).toHaveCount(1);
    await view.click();
    const slip = mobile.getByRole('dialog', { name: 'Payslip', exact: true });
    await expect(slip).toContainText('EMP-0248');
    await expect(slip).toContainText('876,133 MMK');
    await expect(slip).not.toContainText(/Sarah Chen|EMP-0102|1,800,000/);
    expect(await mobile.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    await mobile.reload();
    await expect(view).toHaveCount(1);
    await mobile.goto('/#/payroll');
    await expect(employeeMain.getByRole('heading', { name: 'Access restricted', exact: true })).toBeVisible();
  } finally {
    await mobile.close();
  }

  await page.goto('/#/payroll');
  await page.reload();
  await expect(main.getByRole('row', { name: new RegExp(groupName) })).toContainText('Published');
});

test('payroll date range filters approved activity and deletion requires the exact group name', async ({ page }) => {
  const groupName = 'Demo Range Payroll';
  const keepName = 'Keep this payroll';
  await page.goto('/#/payroll');
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1'));
  await page.evaluate(name => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const employee = data.employees.find((person: { id: string }) => person.id === 'EMP-SAI-DEMO');
    employee.status = 'Late';
    employee.checkIn = '09:45';
    const overtime = data.overtime.find((record: { id: string }) => record.id === 'OT-DEMO-SAI');
    data.overtime.push({ ...overtime, id: 'OT-RANGE-OUTSIDE', date: '2026-11-19', actual: 5 });
    const leave = data.leaves.find((record: { id: string }) => record.id === 'LR-DEMO-SAI');
    data.leaves.push({ ...leave, id: 'LR-RANGE-OUTSIDE', from: '2026-11-20', to: '2026-11-20' });
    data.payrollDeductionRates = { latePerMinute: 50, unpaidLeavePerDay: 20000 };
    data.payrollGroups.push({
      id: 'payroll-legacy-group', name, ownerId: 'workspace-admin', period: '2026-11',
      notes: '', employeeIds: [], status: 'Draft',
    });
    localStorage.setItem(key, JSON.stringify(data));
  }, keepName);
  await page.reload();

  await createPayrollGroup(page, groupName, '2026-11', { days: { from: 16, to: 17 }, departments: ['Admin Team'] });
  const main = page.getByRole('main');
  await selectOnlyPayrollEmployee(page, 'Samuel Foster');
  await main.getByRole('button', { name: 'Generate payroll', exact: true }).click();
  const table = main.getByRole('region', { name: 'Generated payroll table', exact: true });
  await expect(table).toBeVisible();
  const sai = table.getByRole('row', { name: /Samuel Foster/ });
  for (const [name, amount] of [
    ['Late minutes', '40'], ['Unpaid leave workdays', '1'], ['Approved overtime (hours)', '2.5'],
    ['Overtime pay (MMK)', '7,500'], ['Unpaid leave deduction', '20,000'], ['Gross pay (MMK)', '907,500'],
  ]) {
    const header = table.getByRole('columnheader', { name, exact: true })
      .or(table.getByRole('columnheader').filter({ has: page.getByText(name, { exact: true }) }));
    const index = await header.evaluate(element => (element as HTMLTableCellElement).cellIndex);
    await expect(sai.getByRole('cell').nth(index)).toHaveText(amount);
  }

  const deleteTrigger = main.getByRole('button', { name: `Delete payroll group ${groupName}`, exact: true });
  const dialog = page.getByRole('dialog', { name: 'Delete payroll group', exact: true })
    .or(page.getByRole('alertdialog', { name: 'Delete payroll group', exact: true }));
  const confirmation = dialog.getByLabel('Retype payroll group name', { exact: true });
  const confirm = dialog.getByRole('button', { name: 'Delete group', exact: true });
  await deleteTrigger.click();
  await expect(confirm).toBeDisabled();
  await confirmation.fill(groupName.toLowerCase());
  await expect(confirm).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(table).toBeVisible();

  await deleteTrigger.click();
  await expect(confirmation).toHaveValue('');
  await confirmation.fill(groupName);
  await confirm.click();
  await expect(dialog).toBeHidden();
  await expect(main.getByRole('button', { name: keepName, exact: true })).toBeVisible();
  await expect(main.getByRole('button', { name: groupName, exact: true })).toHaveCount(0);
  await page.reload();
  await expect(main.getByRole('button', { name: groupName, exact: true })).toHaveCount(0);
  await main.getByRole('button', { name: keepName, exact: true }).click();
  await chooseComboboxOption(main, 'Employee', 'EMP-0248', /Alex Morgan.*EMP-0248/);
  await main.getByRole('button', { name: 'Add employee', exact: true }).click();
  const legacyDraft = main.getByRole('region', { name: 'Draft payroll table', exact: true });
  await expect(legacyDraft.getByRole('row', { name: /Alex Morgan/ })).toBeVisible();
});

test('generated payroll records linked adjustments in a horizontally scrollable table on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/payroll');
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1') !== null);
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const employeeId = 'EMP-0248';
    const employee = data.employees.find((person: { id: string }) => person.id === employeeId);
    employee.allowanceAssignments = [{ typeId: 'travel-allowance', amount: 10000 }];
    employee.deductionAssignments = [{ typeId: 'uniform-test', amount: 5000 }];
    employee.status = 'Late';
    employee.checkIn = '09:35';
    data.payrollDeductionTypes.push({ id: 'uniform-test', name: 'Uniform deduction' });
    data.employeeClassTypes.find((type: { id: string }) => type.id === employee.classType).overtimeRate = 3000;
    const overtime = { employeeId, planned: 2, actual: 2, reason: 'Extra shift' };
    data.overtime.push(
      { ...overtime, id: 'OT-PAY-1', date: '2026-11-18', status: 'Approved' },
      { ...overtime, id: 'OT-PAY-2', date: '2026-11-19', status: 'Pending' },
      { ...overtime, id: 'OT-PAY-3', date: '2026-12-01', status: 'Approved' },
    );
    const leave = { employeeId, status: 'Approved', handover: 'Sarah Chen', reason: 'Planned leave' };
    data.attendanceHolidays.push({ id: 'PAY-HOLIDAY', date: '2026-11-25', name: 'Payroll test holiday' });
    data.leaves.push(
      { ...leave, id: 'LR-PAY-1', type: 'Annual leave', leaveTypeId: 'annual-leave', from: '2026-11-30', to: '2026-12-01', days: 2, period: 'Full day' },
      { ...leave, id: 'LR-PAY-2', type: 'Unpaid leave', leaveTypeId: 'unpaid-leave', from: '2026-11-27', to: '2026-11-27', days: 0.5, period: 'Morning' },
      { ...leave, id: 'LR-PAY-3', type: 'Unpaid leave', leaveTypeId: 'unpaid-leave', from: '2026-11-25', to: '2026-11-25', days: 1, period: 'Full day' },
      { ...leave, id: 'LR-PAY-4', type: 'Unpaid leave', leaveTypeId: 'unpaid-leave', from: '2026-11-28', to: '2026-11-28', days: 1, period: 'Full day' },
    );
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();

  await page.goto('/#/settings/payroll');
  const deductionRates = page.getByRole('region', { name: 'Payroll deduction rates', exact: true });
  const lateRate = deductionRates.getByRole('spinbutton', { name: 'Late deduction per minute (MMK)', exact: true });
  const unpaidRate = deductionRates.getByRole('spinbutton', { name: 'Unpaid leave deduction per workday (MMK)', exact: true });
  await expect(lateRate).toHaveValue('');
  await expect(unpaidRate).toHaveValue('');
  await deductionRates.getByRole('button', { name: 'Use demo rates', exact: true }).click();
  await expect(lateRate).toHaveValue('50');
  await expect(unpaidRate).toHaveValue('20000');
  await deductionRates.getByRole('button', { name: 'Save deduction rates', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Payroll deduction rates saved.');
  await page.reload();
  await expect(lateRate).toHaveValue('50');
  await expect(unpaidRate).toHaveValue('20000');

  const groupName = 'Payroll adjustments';
  const main = page.getByRole('main');
  await createPayrollGroup(page, groupName, '2026-11');
  const draft = main.getByRole('region', { name: 'Draft payroll table', exact: true });
  await expect(draft.getByRole('checkbox', { name: 'Select Alex Morgan', exact: true })).toBeChecked();
  await expect(draft.getByRole('checkbox', { name: 'Select Sarah Chen', exact: true })).toBeChecked();

  async function payrollCell(table: Locator, header: string | Locator, employee = /Alex Morgan/) {
    const column = typeof header === 'string' ? table.getByRole('columnheader', { name: header, exact: true }) : header;
    const index = await column.evaluate(element => (element as HTMLTableCellElement).cellIndex);
    return table.getByRole('row', { name: employee }).getByRole('cell').nth(index);
  }

  function payrollItemHeader(table: Locator, item: string) {
    return table.getByRole('columnheader').filter({ has: page.getByText(item, { exact: true }) });
  }

  async function expectPayrollItemColumns(table: Locator) {
    await expect(table.getByRole('columnheader', { name: 'Allowance (MMK)', exact: true })).toHaveCount(0);
    await expect(table.getByRole('columnheader', { name: 'Deduction (MMK)', exact: true })).toHaveCount(0);
    const items = [
      { name: 'Normal allowance', category: 'Allowance', tone: /\bbadge-green\b/, alex: '80,000', sarah: '150,000' },
      { name: 'Travel Allowance', category: 'Allowance', tone: /\bbadge-green\b/, alex: '10,000', sarah: '–' },
      { name: 'Monthly deduction', category: 'Deduction', tone: /\bbadge-orange\b/, alex: '25,000', sarah: '55,000' },
      { name: 'Uniform deduction', category: 'Deduction', tone: /\bbadge-orange\b/, alex: '5,000', sarah: '–' },
    ];
    for (const item of items) {
      const header = payrollItemHeader(table, item.name);
      await expect(header.getByText(item.category, { exact: true })).toHaveClass(item.tone);
      await expect(await payrollCell(table, header)).toHaveText(item.alex);
      await expect(await payrollCell(table, header, /Sarah Chen/)).toHaveText(item.sarah);
    }
  }

  await expectPayrollItemColumns(main.getByRole('region', { name: 'Draft payroll table', exact: true }));
  await main.getByRole('button', { name: 'Generate payroll', exact: true }).click();

  const tableRegion = main.getByRole('region', { name: 'Generated payroll table', exact: true });
  await expect(tableRegion).toBeVisible();
  async function expectAmount(header: string, value: string) {
    await expect(await payrollCell(tableRegion, header)).toHaveText(value);
  }

  await expectPayrollItemColumns(tableRegion);
  await expectAmount('Late arrivals', '2');
  await expectAmount('Late minutes', '40');
  await expectAmount('Approved leave (days)', '3.5');
  await expectAmount('Unpaid leave (days)', '2.5');
  await expectAmount('Unpaid leave workdays', '0.5');
  await expectAmount('Approved overtime (hours)', '2');
  const overtimePayHeader = payrollItemHeader(tableRegion, 'Overtime pay (MMK)');
  const lateDeductionHeader = payrollItemHeader(tableRegion, 'Late deduction');
  const unpaidDeductionHeader = payrollItemHeader(tableRegion, 'Unpaid leave deduction');
  await expect(overtimePayHeader.getByText('Allowance', { exact: true })).toHaveClass(/\bbadge-green\b/);
  for (const header of [lateDeductionHeader, unpaidDeductionHeader]) {
    await expect(header.getByText('Deduction', { exact: true })).toHaveClass(/\bbadge-orange\b/);
  }
  const adjustmentHeaders = [
    payrollItemHeader(tableRegion, 'Normal allowance'), payrollItemHeader(tableRegion, 'Travel Allowance'), overtimePayHeader,
    payrollItemHeader(tableRegion, 'Monthly deduction'), payrollItemHeader(tableRegion, 'Uniform deduction'),
    lateDeductionHeader, unpaidDeductionHeader,
  ];
  const adjustmentPositions = await Promise.all(adjustmentHeaders.map(header =>
    header.evaluate(element => (element as HTMLTableCellElement).cellIndex)));
  expect(adjustmentPositions).toEqual(adjustmentPositions.map((_, index) => adjustmentPositions[0] + index));
  await expect(await payrollCell(tableRegion, overtimePayHeader)).toHaveText('6,000');
  await expect(await payrollCell(tableRegion, lateDeductionHeader)).toHaveText('2,000');
  await expect(await payrollCell(tableRegion, unpaidDeductionHeader)).toHaveText('10,000');
  await expectAmount('Gross pay (MMK)', '946,000');
  await expectAmount('Estimated income tax (MMK)', '29,507');
  await expectAmount('Estimated net pay (MMK)', '874,493');

  const search = main.getByRole('textbox', { name: 'Search payroll employees', exact: true });
  await search.fill('Sarah Chen');
  await expect(tableRegion.getByRole('row', { name: /Alex Morgan/ })).toHaveCount(0);
  await expect(await payrollCell(tableRegion, payrollItemHeader(tableRegion, 'Travel Allowance'), /Sarah Chen/)).toHaveText('–');
  await search.clear();

  const viewport = await tableRegion.evaluate(element => ({
    pageWidth: document.documentElement.scrollWidth,
    right: element.getBoundingClientRect().right,
    overflow: getComputedStyle(element).overflowX,
    width: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(viewport.pageWidth).toBeLessThanOrEqual(390);
  expect(viewport.right).toBeLessThanOrEqual(390);
  expect(['auto', 'scroll']).toContain(viewport.overflow);
  expect(viewport.scrollWidth).toBeGreaterThan(viewport.width);
  expect(await tableRegion.evaluate(element => {
    element.scrollLeft = element.scrollWidth;
    return element.scrollLeft;
  })).toBeGreaterThan(0);

  await page.goto('/#/settings/payroll');
  await lateRate.fill('100');
  await unpaidRate.fill('40000');
  await deductionRates.getByRole('button', { name: 'Save deduction rates', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Payroll deduction rates saved.');
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.employeeClassTypes.find((type: { id: string }) => type.id === 'Class A').overtimeRate = 9000;
    data.payrollAllowanceTypes.find((type: { id: string }) => type.id === 'travel-allowance').name = 'Updated travel allowance';
    data.payrollDeductionTypes.find((type: { id: string }) => type.id === 'uniform-test').name = 'Updated uniform deduction';
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.goto('/#/payroll');
  await page.reload();
  await main.getByRole('button', { name: groupName, exact: true }).click();
  await expectPayrollItemColumns(tableRegion);
  await expect(await payrollCell(tableRegion, overtimePayHeader)).toHaveText('6,000');
  await expect(await payrollCell(tableRegion, lateDeductionHeader)).toHaveText('2,000');
  await expect(await payrollCell(tableRegion, unpaidDeductionHeader)).toHaveText('10,000');
  await expectAmount('Estimated net pay (MMK)', '874,493');

  const downloadPromise = page.waitForEvent('download');
  await main.getByRole('button', { name: 'Export payroll', exact: true }).click();
  const download = await downloadPromise;
  const csv = await readFile((await download.path())!, 'utf8');
  expect(csv).toContain('"946000","29507","874493"');
  const csvRows = csv.split(/\r?\n/).map(line => line.replace(/^"|"$/g, '').split('","'));
  const csvHeaders = csvRows.find(line => line[0] === 'Staff No')!;
  const alexCsv = csvRows.find(line => line[0] === 'EMP-0248')!;
  const sarahCsv = csvRows.find(line => line[0] === 'EMP-0102')!;
  const csvItems = [
    ['Normal allowance (Allowance, MMK)', '80000', '150000'],
    ['Travel Allowance (Allowance, MMK)', '10000', '–'],
    ['Monthly deduction (Deduction, MMK)', '25000', '55000'],
    ['Uniform deduction (Deduction, MMK)', '5000', '–'],
  ];
  for (const [header, alex, sarah] of csvItems) {
    const index = csvHeaders.indexOf(header);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(alexCsv[index]).toBe(alex);
    expect(sarahCsv[index]).toBe(sarah);
  }
  for (const [header, value] of [
    ['Overtime pay (MMK)', '6000'],
    ['Late minutes', '40'],
    ['Late deduction (MMK)', '2000'],
    ['Unpaid leave workdays', '0.5'],
    ['Unpaid leave deduction (MMK)', '10000'],
  ]) {
    const index = csvHeaders.indexOf(header);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(alexCsv[index]).toBe(value);
  }

  await page.goto('/#/reports?report=payroll');
  const summaryDownloadPromise = page.waitForEvent('download');
  await main.getByRole('button', { name: 'Export Payroll Summary Report', exact: true }).click();
  const summaryDownload = await summaryDownloadPromise;
  const summaryCsv = await readFile((await summaryDownload.path())!, 'utf8');
  expect(summaryCsv).toContain('"Payroll adjustments","EMP-0248","Alex Morgan"');
  expect(summaryCsv).toContain('"946000","29507","874493"');
});

test('Samuel Foster has linked demo records for generation of November payroll', async ({ page }) => {
  const main = page.getByRole('main');
  const sai = main.getByRole('row', { name: /Samuel Foster/ });

  await page.goto('/#/attendance/records');
  await main.getByRole('searchbox', { name: 'Search attendance records', exact: true }).fill('Samuel Foster');
  await main.getByRole('button', { name: 'Filter', exact: true }).click();
  const lateRecord = sai.filter({ hasText: '16 Nov 2026' });
  await expect(lateRecord).toContainText('09:40');
  await expect(lateRecord).toContainText('Late');

  await page.goto('/#/leave');
  await main.getByRole('button', { name: /^Approved\b/ }).click();
  await main.getByRole('textbox', { name: 'Search leave requests', exact: true }).fill('Samuel Foster');
  await expect(sai).toContainText('Unpaid leave');
  await expect(sai).toContainText('Approved');

  await page.goto('/#/overtime/plans');
  await main.getByRole('textbox', { name: 'Search overtime plans', exact: true }).fill('Samuel Foster');
  await expect(sai).toContainText('OTP-DEMO-SAI');
  await expect(sai).toContainText('Approved');

  await page.goto('/#/overtime');
  await main.getByRole('textbox', { name: 'Search overtime requests', exact: true }).fill('Samuel Foster');
  await expect(sai).toHaveCount(1);
  await expect(sai).toContainText('Approved');
  await expect(sai).toContainText('2.5h');

  await page.goto('/#/settings/payroll');
  const rates = main.getByRole('region', { name: 'Payroll deduction rates', exact: true });
  await rates.getByRole('button', { name: 'Use demo rates', exact: true }).click();
  await rates.getByRole('button', { name: 'Save deduction rates', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Payroll deduction rates saved.');

  await createPayrollGroup(page, 'Demo staff payroll', '2026-11', { departments: ['Admin Team'] });
  await selectOnlyPayrollEmployee(page, 'Samuel Foster');
  await main.getByRole('button', { name: 'Generate payroll', exact: true }).click();
  const table = main.getByRole('region', { name: 'Generated payroll table', exact: true });
  await expect(table).toBeVisible();
  for (const [name, amount] of [
    ['Late minutes', '40'], ['Unpaid leave workdays', '1'], ['Approved overtime (hours)', '2.5'],
    ['Overtime pay (MMK)', '7,500'], ['Late deduction', '2,000'], ['Unpaid leave deduction', '20,000'], ['Gross pay (MMK)', '907,500'],
  ]) {
    const header = table.getByRole('columnheader', { name, exact: true })
      .or(table.getByRole('columnheader').filter({ has: page.getByText(name, { exact: true }) }));
    const index = await header.evaluate(element => (element as HTMLTableCellElement).cellIndex);
    await expect(sai.getByRole('cell').nth(index)).toHaveText(amount);
  }
  const viewTax = sai.getByRole('button', { name: 'View income tax details for Samuel Foster, 27,967', exact: true });
  await expect(viewTax).toHaveText('27,967');
  await viewTax.click();
  const taxDetails = page.getByRole('dialog', { name: 'Myanmar income tax', exact: true });
  await expect(taxDetails).toContainText(/One-time overtime pay\s*7,500/);
  await expect(taxDetails).toContainText('10,807,500');
  await expect(taxDetails).toContainText(/Income tax on overtime\s*300/);
});

test('Legacy payroll demo records attach to the existing employee once without changing their profile', async ({ page }) => {
  await page.addInitScript(() => {
    const key = 'people-hr-dashboard-v1';
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify({
      employees: [{
        id: 'EMP-0303', name: 'Sai Yan Naing', role: 'Existing employee', department: 'Admin Team',
        email: 'existing-sai@studio.demo', joined: '2026-11-18', shift: 'Day', classType: 'Class A',
        salary: 777777, allowance: 0, deduction: 0, checkIn: '08:55', checkOut: '18:00', status: 'Present',
      }],
      leaves: [], overtime: [], overtimePlans: [], announcements: [],
      settings: { company: 'MJTD', office: 'Yangon, Myanmar', adminName: 'Sarah Chen', adminEmail: 'sarah.chen@studio.demo' },
    }));
  });
  await page.goto('/#/employees');
  await page.reload();
  await page.getByRole('textbox', { name: 'Search employees', exact: true }).fill('Sai Yan Naing');
  const row = page.getByRole('row', { name: /Sai Yan Naing/ });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('EMP-0303');
  await expect(row).toContainText('Existing employee');
  await expect.poll(async () => page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('people-hr-dashboard-v1')!);
    return {
      employee: data.employees.filter((person: { name: string }) => person.name === 'Sai Yan Naing'),
      leave: data.leaves.filter((record: { id: string }) => record.id === 'LR-DEMO-SAI'),
      plans: data.overtimePlans.filter((record: { id: string }) => record.id === 'OTP-DEMO-SAI'),
      overtime: data.overtime.filter((record: { id: string }) => record.id === 'OT-DEMO-SAI'),
      attendance: data.attendanceRequests.filter((record: { id: string }) => record.id === 'AR-DEMO-SAI'),
    };
  })).toMatchObject({
    employee: [{ id: 'EMP-0303', salary: 777777, classType: 'Class A', checkIn: '08:55' }],
    leave: [{ employeeId: 'EMP-0303', from: '2026-11-20', status: 'Approved' }],
    plans: [{ employeeId: 'EMP-0303', status: 'Approved' }],
    overtime: [{ employeeId: 'EMP-0303', status: 'Approved', planId: 'OTP-DEMO-SAI' }],
    attendance: [{ employeeId: 'EMP-0303', date: '2026-11-19', status: 'Approved' }],
  });
  await page.goto('/#/attendance/records');
  await page.getByRole('searchbox', { name: 'Search attendance records', exact: true }).fill('Sai Yan Naing');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  const existingPunch = row.filter({ hasText: '18 Nov 2026' });
  await expect(existingPunch).toContainText('08:55');
  await expect(existingPunch).toContainText('Present');
  const demoPunch = row.filter({ hasText: '19 Nov 2026' });
  await expect(demoPunch).toContainText('09:40');
  await expect(demoPunch).toContainText('Late');
});

test('payroll settings allowance types can be assigned on employee profiles', async ({ page }) => {
  await page.goto('/#/settings/payroll');

  const allowanceName = 'Site Meal Allowance';
  const updatedName = 'Site Meal and Refreshment';
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Payroll settings', exact: true })).toBeVisible();
  await expect(main.getByText('Travel Allowance', { exact: true })).toBeVisible();
  await main.getByRole('button', { name: 'Add allowance type', exact: true }).click();
  const addType = page.getByRole('dialog', { name: 'Add allowance type', exact: true });
  await addType.getByRole('textbox', { name: 'Allowance type name', exact: true }).fill(allowanceName);
  await addType.getByRole('button', { name: 'Save allowance type', exact: true }).click();
  await expect(addType).toBeHidden();
  await page.reload();
  await expect(main.getByText('Travel Allowance', { exact: true })).toBeVisible();
  await expect(main.getByText(allowanceName, { exact: true })).toBeVisible();

  const profile = '/#/employees/profile/EMP-0248';
  await page.goto(profile);
  const tax = await openProfileTab(page, 'Tax Information (Myanmar)');
  const addAllowance = page.getByRole('dialog', { name: 'Add allowance', exact: true });
  for (const [name, amount] of [['Travel Allowance', '25000'], [allowanceName, '12000']]) {
    await tax.getByRole('button', { name: 'Add allowance', exact: true }).click();
    await chooseComboboxOption(addAllowance, 'Allowance type', name, new RegExp(`^${name}(?: · .+)?$`));
    await addAllowance.getByRole('spinbutton', { name: 'Amount (MMK)', exact: true }).fill(amount);
    await addAllowance.getByRole('button', { name: 'Add to draft', exact: true }).click();
    await expect(addAllowance).toBeHidden();
  }
  await saveProfileDraft(page);
  await page.reload();
  await openProfileTab(page, 'Tax Information (Myanmar)');
  await expect(tax).toContainText('Travel Allowance');
  await expect(tax).toContainText('25,000');
  await expect(tax).toContainText(allowanceName);
  await expect(tax).toContainText('12,000');

  await page.goto('/#/settings/payroll');
  await main.getByRole('button', { name: `Edit allowance type: ${allowanceName}`, exact: true }).click();
  const editType = page.getByRole('dialog', { name: 'Edit allowance type', exact: true });
  const typeName = editType.getByRole('textbox', { name: 'Allowance type name', exact: true });
  await expect(typeName).toHaveValue(allowanceName);
  await typeName.fill(updatedName);
  await editType.getByRole('button', { name: 'Save allowance type', exact: true }).click();
  await expect(editType).toBeHidden();
  await main.getByRole('button', { name: `Remove allowance type: ${updatedName}`, exact: true }).click();
  const removeType = page.getByRole('dialog', { name: 'Remove allowance type', exact: true });
  await removeType.getByRole('button', { name: 'Remove allowance type', exact: true }).click();
  await expect(removeType.getByRole('alert')).toContainText('employee profiles');
  await removeType.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.goto(profile);
  await openProfileTab(page, 'Tax Information (Myanmar)');
  await expect(tax).toContainText(updatedName);
  await expect(tax).toContainText('12,000');
});

test('payroll deduction types can be managed and assigned on employee profiles', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const payrollSettings = '/#/settings/payroll';
  const profile = '/#/employees/profile/EMP-0248';
  await page.goto(payrollSettings);
  const deductions = page.getByRole('region', { name: 'Payroll deduction types', exact: true });
  const allowances = page.getByRole('region', { name: 'Payroll allowance types', exact: true });
  await expect(deductions.getByText('Uniform Deduction', { exact: true })).toHaveCount(0);

  await deductions.getByRole('button', { name: 'Add deduction type', exact: true }).click();
  const addType = page.getByRole('dialog', { name: 'Add deduction type', exact: true });
  await addType.getByRole('textbox', { name: 'Deduction type name', exact: true }).fill('Uniform Deduction');
  await addType.getByRole('button', { name: 'Save deduction type', exact: true }).click();
  await expect(addType).toBeHidden();
  await page.reload();
  await expect(deductions.getByText('Uniform Deduction', { exact: true })).toBeVisible();
  await expect(allowances.getByText('Travel Allowance', { exact: true })).toBeVisible();
  await expect(allowances.getByText('Uniform Deduction', { exact: true })).toHaveCount(0);

  await page.goto(profile);
  const tax = await openProfileTab(page, 'Tax Information (Myanmar)');
  const payrollDeductions = tax.getByRole('region', { name: 'Payroll deductions', exact: true });
  const addDeductionButton = payrollDeductions.getByRole('button', { name: 'Add deduction', exact: true });
  await addDeductionButton.click();
  const addDeduction = page.getByRole('dialog', { name: 'Add deduction', exact: true });
  await chooseComboboxOption(addDeduction, 'Deduction type', 'Uniform Deduction');
  await addDeduction.getByRole('spinbutton', { name: 'Amount (MMK)', exact: true }).fill('5000');
  await addDeduction.getByRole('button', { name: 'Add to draft', exact: true }).click();
  await expect(addDeduction).toBeHidden();
  await saveProfileDraft(page);

  await page.reload();
  await openProfileTab(page, 'Tax Information (Myanmar)');
  await expect(payrollDeductions).toContainText('Uniform Deduction');
  await expect(payrollDeductions).toContainText('5,000');
  await payrollDeductions.getByRole('button', { name: 'Edit deduction: Uniform Deduction', exact: true }).click();
  const editDeduction = page.getByRole('dialog', { name: 'Edit deduction', exact: true });
  const amount = editDeduction.getByRole('spinbutton', { name: 'Amount (MMK)', exact: true });
  await expect(amount).toHaveValue('5000');
  await amount.fill('7500');
  await editDeduction.getByRole('button', { name: 'Apply to draft', exact: true }).click();
  await expect(editDeduction).toBeHidden();
  await expect(payrollDeductions).toContainText('7,500');
  await saveProfileDraft(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  await page.goto(payrollSettings);
  await deductions.getByRole('button', { name: 'Edit deduction type: Uniform Deduction', exact: true }).click();
  const editType = page.getByRole('dialog', { name: 'Edit deduction type', exact: true });
  const typeName = editType.getByRole('textbox', { name: 'Deduction type name', exact: true });
  await expect(typeName).toHaveValue('Uniform Deduction');
  await typeName.fill('Uniform and Equipment Deduction');
  await editType.getByRole('button', { name: 'Save deduction type', exact: true }).click();
  await expect(editType).toBeHidden();
  await page.reload();
  await expect(deductions.getByText('Uniform Deduction', { exact: true })).toHaveCount(0);

  const removeTypeButton = deductions.getByRole('button', { name: 'Remove deduction type: Uniform and Equipment Deduction', exact: true });
  await removeTypeButton.click();
  const removeType = page.getByRole('dialog', { name: 'Remove deduction type', exact: true });
  await removeType.getByRole('button', { name: 'Remove deduction type', exact: true }).click();
  await expect(removeType.getByRole('alert')).toContainText('employee profiles');
  await removeType.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.goto(profile);
  await openProfileTab(page, 'Tax Information (Myanmar)');
  await expect(payrollDeductions).toContainText('Uniform and Equipment Deduction');
  await expect(payrollDeductions).toContainText('7,500');
  await payrollDeductions.getByRole('button', { name: 'Remove deduction: Uniform and Equipment Deduction', exact: true }).click();
  const removeDeduction = page.getByRole('dialog', { name: 'Remove deduction', exact: true });
  await removeDeduction.getByRole('button', { name: 'Remove from draft', exact: true }).click();
  await expect(removeDeduction).toBeHidden();
  await expect(payrollDeductions).not.toContainText('Uniform and Equipment Deduction');
  await expect(addDeductionButton).toBeEnabled();
  await saveProfileDraft(page);

  await page.goto(payrollSettings);
  await removeTypeButton.click();
  await removeType.getByRole('button', { name: 'Remove deduction type', exact: true }).click();
  await expect(removeType).toBeHidden();
  await page.reload();
  await expect(deductions.getByText('Uniform and Equipment Deduction', { exact: true })).toHaveCount(0);
  await expect(allowances.getByText('Travel Allowance', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('employee setup choices connect to staff details and overtime amounts', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('people-program-ot-plans', JSON.stringify([{
      id: 'OTP-CLASS-RATE',
      employeeId: 'EMP-0248',
      date: '2026-11-18',
      start: '18:00',
      end: '19:30',
      hours: 1.5,
      reason: 'Approved demo plan for the class-rate calculation.',
      approverId: 'EMP-0102',
      status: 'Approved',
    }]));
  });
  await page.goto('/');
  const settings = page.getByRole('navigation', { name: 'Workspace modules', exact: true });
  await settings.getByRole('button', { name: 'Settings', exact: true }).click();
  await settings.getByRole('link', { name: 'Employee management', exact: true }).click();
  await expect(page).toHaveURL(/#\/settings\/employee$/);
  await expect(page.getByRole('heading', { name: 'Employee management', exact: true })).toBeVisible();

  const classes = page.getByRole('region', { name: 'Class types', exact: true });
  await classes.getByRole('button', { name: 'Add class type', exact: true }).click();
  const classDialog = page.getByRole('dialog', { name: 'Add class type', exact: true });
  await classDialog.getByRole('textbox', { name: 'Class type name', exact: true }).fill('Class C');
  await classDialog.getByRole('spinbutton', { name: 'Overtime rate (MMK/hour)', exact: true }).fill('2400');
  await classDialog.getByRole('button', { name: 'Save class type', exact: true }).click();
  await expect(classDialog).toBeHidden();
  await expect(classes).toContainText('Class C');
  await expect(classes).toContainText('2,400');

  for (const [region, noun, field, value] of [
    ['Races', 'race', 'Race name', 'Demo race'],
    ['Religions', 'religion', 'Religion name', 'Demo religion'],
  ]) {
    const catalog = page.getByRole('region', { name: region, exact: true });
    await catalog.getByRole('button', { name: `Add ${noun}`, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: `Add ${noun}`, exact: true });
    await dialog.getByRole('textbox', { name: field, exact: true }).fill(value);
    await dialog.getByRole('button', { name: `Save ${noun}`, exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(catalog).toContainText(value);
  }

  await page.goto('/#/employees');
  await page.getByRole('button', { name: 'Add employee', exact: true }).click();
  const addEmployee = page.getByRole('dialog', { name: 'Add employee', exact: true });
  const newEmployeeClass = addEmployee.getByRole('combobox', { name: 'Employee class', exact: true });
  await chooseComboboxOption(addEmployee, 'Employee class', 'Class C');
  await expect(newEmployeeClass).toHaveValue('Class C');
  await addEmployee.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.goto('/#/employees/profile/EMP-0248');
  const job = await openProfileTab(page, 'Job Information');
  await chooseComboboxOption(job, 'Employee class', 'Class C');
  const personal = await openProfileTab(page, 'Personal details');
  await chooseComboboxOption(personal, 'လူမျိုး', 'Demo race');
  await chooseComboboxOption(personal, 'ကိုးကွယ်သည့်ဘာသာ', 'Demo religion');
  await saveProfileDraft(page);
  await page.reload();
  await openProfileTab(page, 'Personal details');
  await expect(personal.getByRole('combobox', { name: 'လူမျိုး', exact: true })).toHaveValue(/^Demo race(?: · .+)?$/);
  await expect(personal.getByRole('combobox', { name: 'ကိုးကွယ်သည့်ဘာသာ', exact: true })).toHaveValue(/^Demo religion(?: · .+)?$/);
  await openProfileTab(page, 'Job Information');
  await expect(job.getByRole('combobox', { name: 'Employee class', exact: true })).toHaveValue('Class C');

  await page.goto('/#/overtime');
  await page.getByRole('button', { name: 'New overtime request', exact: true }).click();
  const request = page.getByRole('dialog', { name: 'New overtime request', exact: true });
  await chooseComboboxOption(request, 'Employee', 'EMP-0248', /Alex Morgan/);
  await request.getByRole('spinbutton', { name: 'Actual hours', exact: true }).fill('2.5');
  await request.getByRole('textbox', { name: 'Reason for overtime', exact: true }).fill('Demo class-rate check');
  await request.getByRole('button', { name: 'Submit request', exact: true }).click();
  await expect(request).toBeHidden();
  const overtime = page.getByRole('row').filter({ hasText: 'Demo class-rate check' });
  await expect(overtime).toContainText('Alex Morgan');
  await expect(overtime).toContainText('6,000');
});

test('overview request queues and announcements paginate independently on desktop', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-10T12:00:00Z'));
  await page.goto('/#/overview');
  await expectOverviewDateHeading(page);
  await expect(page.locator('.welcome-banner, .quick-actions-panel, .upcoming-panel')).toHaveCount(0);
  const pending = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Pending leave requests', exact: true }) });
  const attendance = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Pending attendance requests', exact: true }) });
  const announcements = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Announcements', exact: true }) });
  const summary = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Attendance', exact: true }) });
  await page.evaluate(() => document.fonts.ready);
  async function expectMatchingSummaryPanelLayout() {
    const minimums = await Promise.all([summary, announcements].map(panel => panel.evaluate(element => parseFloat(getComputedStyle(element).minHeight))));
    minimums.forEach(minimum => expect(minimum).toBeGreaterThan(0));
    expect(Math.abs(minimums[0] - minimums[1])).toBeLessThanOrEqual(0.1);
    const cards = await Promise.all([summary.boundingBox(), announcements.boundingBox()]);
    expect(cards[0]).not.toBeNull();
    expect(cards[1]).not.toBeNull();
    expect(Math.abs(cards[0]!.y - cards[1]!.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(cards[0]!.height - cards[1]!.height)).toBeLessThanOrEqual(1);
  }
  await expectMatchingSummaryPanelLayout();
  const leaveBox = await pending.boundingBox();
  const attendanceBox = await attendance.boundingBox();
  expect(leaveBox).not.toBeNull();
  expect(attendanceBox).not.toBeNull();
  expect(Math.abs(leaveBox!.y - attendanceBox!.y)).toBeLessThanOrEqual(2);
  expect(leaveBox!.x + leaveBox!.width <= attendanceBox!.x + 1 || attendanceBox!.x + attendanceBox!.width <= leaveBox!.x + 1).toBe(true);
  const leavePagination = pending.getByRole('group', { name: 'Pagination', exact: true });
  const attendancePagination = attendance.getByRole('group', { name: 'Pagination', exact: true });
  async function expectMatchingRequestPanelLayout() {
    const minimums = await Promise.all([pending, attendance].map(panel => panel.evaluate(element => parseFloat(getComputedStyle(element).minHeight))));
    minimums.forEach(minimum => expect(minimum).toBeGreaterThan(0));
    expect(Math.abs(minimums[0] - minimums[1])).toBeLessThanOrEqual(0.1);
    const cards = await Promise.all([pending.boundingBox(), attendance.boundingBox()]);
    expect(cards[0]).not.toBeNull();
    expect(cards[1]).not.toBeNull();
    expect(Math.abs(cards[0]!.height - cards[1]!.height)).toBeLessThanOrEqual(1);
    const footers = await Promise.all([leavePagination.boundingBox(), attendancePagination.boundingBox()]);
    expect(footers[0]).not.toBeNull();
    expect(footers[1]).not.toBeNull();
    expect(Math.abs(footers[0]!.y - footers[1]!.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(footers[0]!.y + footers[0]!.height - footers[1]!.y - footers[1]!.height)).toBeLessThanOrEqual(1);
  }
  await expectMatchingRequestPanelLayout();
  const initialLeaveRows = await pending.locator('tbody tr').count();
  const initialAttendanceRows = await attendance.getByRole('link', { name: /Review.*attendance request/i }).count();
  const initialAttendancePage = await attendancePagination.textContent() ?? '';
  await pending.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(leavePagination).toContainText(/Page 2 of \d+/);
  expect(await pending.locator('tbody tr').count()).toBeLessThan(initialLeaveRows);
  await expectMatchingRequestPanelLayout();
  await expect(attendancePagination).toHaveText(initialAttendancePage);
  const leavePage = await leavePagination.textContent() ?? '';
  const initialAttendanceName = await attendance.getByRole('link', { name: /Review.*attendance request/i }).first().getAttribute('aria-label');
  await attendance.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(attendancePagination).toContainText(/Page 2 of \d+/);
  expect(await attendance.getByRole('link', { name: /Review.*attendance request/i }).count()).toBeLessThan(initialAttendanceRows);
  await expectMatchingRequestPanelLayout();
  await expect(attendance.getByRole('link', { name: /Review.*attendance request/i }).first()).not.toHaveAttribute('aria-label', initialAttendanceName!);
  await expect(leavePagination).toHaveText(leavePage);
  const attendancePage = await attendancePagination.textContent() ?? '';
  await announcements.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(announcements.getByRole('group', { name: 'Pagination', exact: true })).toContainText(/Page 2 of \d+/);
  await expectMatchingSummaryPanelLayout();
  await expect(leavePagination).toHaveText(leavePage);
  await expect(attendancePagination).toHaveText(attendancePage);
  await announcements.locator('.announcement-row').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Close dialog', exact: true }).click();
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.announcements = [];
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await expectOverviewDateHeading(page);
  await expect(summary.getByRole('table', { name: 'Attendance breakdown', exact: true })).toBeVisible();
  await expect(announcements.getByText('No announcements', { exact: true })).toBeVisible();
  await expectMatchingSummaryPanelLayout();
  await expectMatchingRequestPanelLayout();
});

test('employee and payroll submodule links load their own records on direct navigation', async ({ page }) => {
  await page.goto('/#/employees/assets');
  await expect(page.locator('main h1')).toHaveText('Company assets');
  await expect(page.getByRole('columnheader', { name: 'Asset tag', exact: true })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(5);
  await page.getByRole('group', { name: 'Pagination', exact: true }).getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(3);
  await page.goto('/#/payroll/bank');
  await expect(page.locator('main h1')).toHaveText('Bank Information');
  await expect(page.getByRole('columnheader', { name: 'Bank Account Number', exact: true })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(5);
  await page.getByRole('button', { name: 'View Bank Information for Alex Morgan', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('DEMO-0248');
});

test('medical checkups support scheduling, editing, and removal across reloads', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.clock.setFixedTime(new Date('2026-12-01T02:30:00Z'));
  await page.goto('/#/employees/medical');
  const main = page.getByRole('main');
  const search = main.getByRole('textbox', { name: 'Search medical checkups', exact: true });
  const filter = main.getByRole('combobox', { name: 'Filter checkups by status', exact: true });
  const seededCheckup = main.getByRole('button', { name: 'View checkup: Annual screening for Alex Morgan', exact: true });
  const details = page.getByRole('dialog', { name: 'Checkup details', exact: true });
  await expect(main.getByRole('heading', { name: 'Medical checkups', exact: true })).toBeVisible();
  await seededCheckup.click();
  await expect(details).toContainText('Alex Morgan');
  await expect(details).toContainText('Completed');
  await page.keyboard.press('Escape');
  await expect(details).toBeHidden();

  await main.getByRole('button', { name: 'Add checkup', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add checkup', exact: true });
  await chooseComboboxOption(add, 'Employee', 'Alex Morgan', /^Alex Morgan/);
  await expect(add.getByText('HR Executive', { exact: true })).toBeVisible();
  await add.getByRole('textbox', { name: 'Checkup type', exact: true }).fill('Demo clinic checkup');
  await add.getByLabel('Appointment date', { exact: true }).fill('2026-11-20');
  await add.getByRole('combobox', { name: 'Status', exact: true }).selectOption({ label: 'Scheduled' });
  await add.getByRole('textbox', { name: 'Remark', exact: true }).fill('Clinic confirmed the appointment.');
  await add.getByRole('button', { name: 'Save checkup', exact: true }).click();
  await expect(add).toBeHidden();

  await page.reload();
  await search.fill('Demo clinic');
  await filter.selectOption({ label: 'Scheduled' });
  const scheduled = main.getByRole('button', { name: 'View checkup: Demo clinic checkup for Alex Morgan', exact: true });
  const scheduledRow = main.getByRole('row', { name: /Demo clinic checkup/ });
  await expect(scheduledRow.getByRole('cell', { name: 'HR Executive', exact: true })).toBeVisible();
  await expect(scheduledRow.getByRole('cell', { name: 'Clinic confirmed the appointment.', exact: true })).toBeVisible();
  await expect(scheduledRow.getByRole('cell').nth(-2)).toHaveText('1 Dec 2026, 09:00');
  await expect(scheduledRow.getByRole('cell').last()).toHaveText('Not yet updated');
  await scheduled.click();
  await expect(details).toContainText('Scheduled');
  await details.getByRole('button', { name: 'Edit checkup', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit checkup', exact: true });
  await expect(edit.getByLabel('Appointment date', { exact: true })).toHaveValue('2026-11-20');
  await edit.getByRole('textbox', { name: 'Checkup type', exact: true }).fill('Demo clinic follow-up');
  await edit.getByLabel('Appointment date', { exact: true }).fill('2026-11-25');
  await edit.getByRole('combobox', { name: 'Status', exact: true }).selectOption({ label: 'Completed' });
  await page.clock.setFixedTime(new Date('2026-12-01T03:45:00Z'));
  await edit.getByRole('button', { name: 'Save checkup', exact: true }).click();
  await expect(edit).toBeHidden();

  const completed = main.getByRole('button', { name: 'View checkup: Demo clinic follow-up for Alex Morgan', exact: true });
  await expect(completed).toHaveCount(0);
  await filter.selectOption({ label: 'Completed' });
  await expect(completed).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  const downloadPromise = page.waitForEvent('download');
  await main.getByRole('button', { name: 'Export', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('medical.csv');
  const csv = await readFile((await download.path())!, 'utf8');
  expect(csv).toContain('Demo clinic follow-up');
  expect(csv).toContain('HR Executive');
  expect(csv).toContain('Clinic confirmed the appointment.');
  expect(csv).toContain('Completed');
  expect(csv).not.toContain('Annual screening');
  expect(csv).toContain('"Created date","Updated date"');
  expect(csv).toContain('"2026-12-01T02:30:00.000Z","2026-12-01T03:45:00.000Z"');

  await page.reload();
  await search.fill('Demo clinic');
  await completed.click();
  await expect(details).toContainText('Completed');
  await expect(details).toContainText('Clinic confirmed the appointment.');
  await details.getByRole('button', { name: 'Remove checkup', exact: true }).click();
  const remove = page.getByRole('dialog', { name: 'Remove checkup', exact: true });
  await remove.getByRole('button', { name: 'Remove checkup', exact: true }).click();
  await expect(remove).toBeHidden();

  await page.reload();
  await search.fill('Demo clinic');
  await expect(completed).toHaveCount(0);
  await search.clear();
  await expect(seededCheckup).toBeVisible();
});

test('company asset register additions, edits, and removals reach employee profiles', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T02:30:00Z'));
  const register = '/#/employees/assets';
  const profile = '/#/employees/profile/EMP-0248';
  await page.goto(register);
  const search = page.getByRole('textbox', { name: 'Search company assets', exact: true });
  await page.getByRole('button', { name: 'Add asset', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add asset', exact: true });
  await add.getByRole('combobox', { name: 'Employee', exact: true }).selectOption('EMP-0248');
  await add.getByRole('textbox', { name: 'Asset', exact: true }).fill('Demo headset');
  await add.getByRole('textbox', { name: 'Asset tag', exact: true }).fill('MJTD-CRUD-01');
  await add.getByLabel('Issued date', { exact: true }).fill('2026-11-19');
  await add.getByRole('button', { name: 'Save asset', exact: true }).click();
  await expect(add).toBeHidden();
  const asset = page.getByRole('button', { name: 'View asset: Demo headset for Alex Morgan', exact: true });
  await expect(asset).toBeVisible();
  const datedAsset = page.getByRole('row', { name: /MJTD-CRUD-01/ });
  await expect(datedAsset.getByRole('cell').nth(-2)).toHaveText('1 Dec 2026, 09:00');
  await expect(datedAsset.getByRole('cell').last()).toHaveText('Not yet updated');

  await page.goto(profile);
  const assets = await openProfileTab(page, 'Assets');
  await expect(assets).toContainText('MJTD-CRUD-01');
  await page.goto(register);
  await search.fill('MJTD-CRUD-01');
  const details = page.getByRole('dialog', { name: 'Asset details', exact: true });
  await asset.click();
  await expect(details).toContainText('19 Nov 2026');
  await details.getByRole('button', { name: 'Edit asset', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit asset', exact: true });
  await edit.getByRole('textbox', { name: 'Asset', exact: true }).fill('Demo wireless headset');
  await page.clock.setFixedTime(new Date('2026-12-01T03:45:00Z'));
  await edit.getByRole('button', { name: 'Save asset', exact: true }).click();
  await expect(edit).toBeHidden();

  await page.reload();
  await search.fill('MJTD-CRUD-01');
  await expect(datedAsset.getByRole('cell').nth(-2)).toHaveText('1 Dec 2026, 09:00');
  await expect(datedAsset.getByRole('cell').last()).toHaveText('1 Dec 2026, 10:15');
  await page.getByRole('button', { name: 'View asset: Demo wireless headset for Alex Morgan', exact: true }).click();
  await details.getByRole('button', { name: 'Remove asset', exact: true }).click();
  const remove = page.getByRole('dialog', { name: 'Remove asset', exact: true });
  await remove.getByRole('button', { name: 'Remove asset', exact: true }).click();
  await expect(remove).toBeHidden();
  await page.goto(profile);
  await openProfileTab(page, 'Assets');
  await expect(assets).not.toContainText('MJTD-CRUD-01');
  await expect(assets).toContainText('MJTD-501');
});

test('training types support employee record CRUD and filtered CSV export', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.clock.setFixedTime(new Date('2026-12-01T02:30:00Z'));
  await page.goto('/#/employees/training');
  const main = page.getByRole('main');
  const search = main.getByRole('textbox', { name: 'Search training types', exact: true });
  await main.getByRole('button', { name: 'Add training record', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add training record', exact: true });
  await chooseComboboxOption(add, 'Employee', 'Alex Morgan', /Alex Morgan/);
  await add.getByRole('textbox', { name: 'Course', exact: true }).fill('Demo safety workshop');
  await chooseComboboxOption(add, 'Training type', 'Internal');
  await add.getByRole('button', { name: 'Save training record', exact: true }).click();
  await expect(add).toBeHidden();

  const record = main.getByRole('button', { name: 'View training record: Demo safety workshop for Alex Morgan', exact: true });
  const details = page.getByRole('dialog', { name: 'Training record details', exact: true });
  await page.reload();
  await search.fill('Alex Morgan');
  await chooseComboboxOption(main, 'Training type', 'Internal');
  const row = main.getByRole('row', { name: /Demo safety workshop/ });
  await expect(row.getByRole('cell').nth(-2)).toHaveText('1 Dec 2026, 09:00');
  await expect(row.getByRole('cell').last()).toHaveText('Not yet updated');
  await record.click();
  await expect(details).toContainText('Enrolled');
  await details.getByRole('button', { name: 'Edit training record', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit training record', exact: true });
  await chooseComboboxOption(edit, 'Training type', 'External');
  await chooseComboboxOption(edit, 'Status', 'Completed');
  await page.clock.setFixedTime(new Date('2026-12-01T03:45:00Z'));
  await edit.getByRole('button', { name: 'Save training record', exact: true }).click();
  await expect(record).toHaveCount(0);

  await chooseComboboxOption(main, 'Training type', 'External');
  await expect(record).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  const downloadPromise = page.waitForEvent('download');
  await main.getByRole('button', { name: 'Export', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('training.csv');
  const csv = await readFile((await download.path())!, 'utf8');
  expect(csv).toContain('Demo safety workshop');
  expect(csv).toContain('Completed');
  expect(csv).not.toContain('Workplace induction');
  expect(csv).toContain('"Created date","Updated date"');
  expect(csv).toContain('"2026-12-01T02:30:00.000Z","2026-12-01T03:45:00.000Z"');

  await record.click();
  await details.getByRole('button', { name: 'Remove training record', exact: true }).click();
  const remove = page.getByRole('dialog', { name: 'Remove training record', exact: true });
  await remove.getByRole('button', { name: 'Remove training record', exact: true }).click();
  await expect(remove).toBeHidden();
  await page.reload();
  await search.fill('Alex Morgan');
  await expect(record).toHaveCount(0);
  await expect(main.getByRole('button', { name: 'View training record: Workplace induction for Alex Morgan', exact: true })).toBeVisible();
});

test('contract alerts support record CRUD and preserve saved review decisions', async ({ page }) => {
  await page.goto('/#/employees/contracts');
  await page.evaluate(() => {
    const workspaceKey = 'people-hr-dashboard-v1';
    const workspace = JSON.parse(localStorage.getItem(workspaceKey)!);
    delete workspace.contractAlerts;
    localStorage.setItem(workspaceKey, JSON.stringify(workspace));
    localStorage.setItem('people-hr-demo-contract-decisions', JSON.stringify({
      'EMP-0248': { status: 'Extended', expires: '2027-02-25' },
    }));
  });
  await page.reload();
  const search = page.getByRole('textbox', { name: 'Search contract alerts', exact: true });
  await search.fill('Alex Morgan');
  const legacy = page.locator('tbody tr').filter({ hasText: 'Alex Morgan' });
  await expect(legacy).toContainText('Extended');
  await expect(legacy).toContainText('2027-02-25');

  await page.getByRole('button', { name: 'Add contract alert', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add contract alert', exact: true });
  await chooseComboboxOption(add, 'Employee', 'Liam Brooks', /^Liam Brooks · /);
  await add.getByLabel('Start date', { exact: true }).fill('2026-02-01');
  await add.getByLabel('Expiry date', { exact: true }).fill('2027-02-01');
  await add.getByRole('button', { name: 'Save contract alert', exact: true }).click();
  await expect(add).toBeHidden();

  await search.fill('Liam Brooks');
  const record = page.getByRole('button', { name: 'View contract alert: Liam Brooks', exact: true });
  const details = page.getByRole('dialog', { name: 'Contract alert details', exact: true });
  await record.click();
  await expect(details).toContainText('Water Section');
  await details.getByRole('button', { name: 'Edit contract alert', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit contract alert', exact: true });
  await edit.getByLabel('Expiry date', { exact: true }).fill('2027-02-15');
  await chooseComboboxOption(edit, 'Status', 'Accepted');
  await edit.getByRole('button', { name: 'Save contract alert', exact: true }).click();
  await expect(edit).toBeHidden();

  await page.reload();
  await search.fill('Liam Brooks');
  const row = page.locator('tbody tr').filter({ hasText: 'Liam Brooks' });
  await expect(row).toContainText('2027-02-15');
  await expect(row).toContainText('Accepted');
  await record.click();
  await details.getByRole('button', { name: 'Remove contract alert', exact: true }).click();
  const remove = page.getByRole('dialog', { name: 'Remove contract alert', exact: true });
  await remove.getByRole('button', { name: 'Remove contract alert', exact: true }).click();
  await expect(remove).toBeHidden();
  await page.reload();
  await search.fill('Liam Brooks');
  await expect(record).toHaveCount(0);
  await search.fill('Alex Morgan');
  await expect(legacy).toContainText('2027-02-25');
});

test('employee job information manages the same contract as the alert register', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/employees/profile/EMP-0301');
  const job = await openProfileTab(page, 'Job Information');
  const contract = job.getByRole('region', { name: 'Employment contract', exact: true });
  await expect(contract).toContainText('No contract recorded');
  await contract.getByRole('link', { name: 'Add contract', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add contract alert', exact: true });
  await expect(add).toContainText('Liam Brooks');
  await expect(add.getByRole('combobox', { name: 'Employee', exact: true })).toHaveCount(0);
  await add.getByLabel('Start date', { exact: true }).fill('2027-03-01');
  await add.getByLabel('Expiry date', { exact: true }).fill('2027-02-01');
  const save = add.getByRole('button', { name: 'Save contract alert', exact: true });
  await save.click();
  await expect(add.getByRole('alert')).toContainText('Choose a start date on or before the expiry date');
  await add.getByLabel('Start date', { exact: true }).fill('2026-02-01');
  await save.click();
  await expect(add).toBeHidden();
  const records = page.getByRole('table', { name: 'Contract alert records' }).locator('tbody tr');
  await expect(records).toHaveCount(1);
  await expect(records.first()).toContainText('2027-01-25');
  await page.getByRole('link', { name: 'Back to staff profile' }).click();
  await openProfileTab(page, 'Job Information');
  await expect(contract).toContainText('1 Feb 2026');
  await expect(contract).toContainText('1 Feb 2027');
  await expect(contract).toContainText('25 Jan 2027');
  await contract.getByRole('link', { name: 'Manage contract', exact: true }).click();
  const details = page.getByRole('dialog', { name: 'Contract alert details' });
  await expect(details).toContainText('Liam Brooks');
  await details.getByRole('button', { name: 'Review', exact: true }).click();
  await page.getByRole('dialog', { name: 'Review contract' }).getByRole('button', { name: 'Accept current expiry' }).click();
  await expect(records.first()).toContainText('Accepted');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('contract review saves an extension and preserves it on reload', async ({ page }) => {
  await page.goto('/#/employees/contracts');
  await page.getByRole('textbox', { name: 'Search contract alerts', exact: true }).fill('Alex Morgan');
  await page.locator('tbody tr').getByRole('button', { name: 'Review', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('New expiry date', { exact: true }).fill('2027-11-25');
  await dialog.getByRole('button', { name: 'Extend contract', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator('tbody tr')).toContainText('Extended');
  await expect(page.locator('tbody tr')).toContainText('2027-11-25');
  await page.reload();
  await page.getByRole('textbox', { name: 'Search contract alerts', exact: true }).fill('Alex Morgan');
  await expect(page.locator('tbody tr')).toContainText('Extended');
  await expect(page.locator('tbody tr')).toContainText('2027-11-25');
});

test('overtime setup saves a rate and keeps it across reloads and pagination', async ({ page }) => {
  await page.goto('/#/overtime/setup');
  await expect(page.locator('main h1')).toHaveText('Overtime setup');
  await page.getByRole('button', { name: 'Rates', exact: true }).click();
  const regularRate = page.locator('tbody tr').filter({ hasText: 'Regular rate' });
  await regularRate.getByRole('button', { name: 'Edit', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Multiplier', { exact: true }).fill('2.25');
  await dialog.getByRole('button', { name: 'Save rule', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(regularRate).toContainText('2.25×');
  await page.reload();
  await page.getByRole('button', { name: 'Rates', exact: true }).click();
  await expect(page.locator('tbody tr').filter({ hasText: 'Regular rate' })).toContainText('2.25×');
  await page.getByRole('group', { name: 'Pagination', exact: true }).getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(page.locator('tbody')).toContainText('Holiday rate');
  await page.getByRole('textbox', { name: 'Search setup rules', exact: true }).fill('Regular');
  await expect(page.getByRole('group', { name: 'Pagination', exact: true })).toContainText('Page 1 of 1');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody')).toContainText('2.25×');
});

test('overtime requests require a plan for the same employee and date and inherit its type', async ({ page }) => {
  await page.goto('/#/overtime/setup');
  await page.getByRole('button', { name: 'Add rule', exact: true }).click();
  const rule = page.getByRole('dialog', { name: 'Add overtime type', exact: true });
  await rule.getByLabel('Name', { exact: true }).fill('Event coverage');
  await rule.getByLabel('Code', { exact: true }).fill('EVENT');
  await rule.getByLabel('Description', { exact: true }).fill('Support during community events.');
  await rule.getByRole('button', { name: 'Save rule', exact: true }).click();
  await expect(rule).toBeHidden();

  await page.goto('/#/overtime/plans');
  await page.getByRole('button', { name: 'New plan', exact: true }).click();
  const plan = page.getByRole('dialog', { name: 'New overtime plan', exact: true });
  await chooseComboboxOption(plan, 'Employee', 'EMP-0248', /Alex Morgan/);
  await chooseComboboxOption(plan, 'Approver', 'EMP-0102', /Sarah Chen/);
  await chooseComboboxOption(plan, 'Overtime type', 'Event coverage', /Event coverage/);
  await plan.getByLabel('Date', { exact: true }).fill('2026-11-18');
  await plan.getByLabel('Start time', { exact: true }).fill('18:00');
  await plan.getByLabel('End time', { exact: true }).fill('20:30');
  await plan.getByLabel('Reason', { exact: true }).fill('Scheduled event support.');
  await plan.getByRole('button', { name: 'Submit plan', exact: true }).click();
  await expect(plan).toBeHidden();
  const planRow = page.getByRole('row').filter({ hasText: 'Event coverage' });
  await expect(planRow).toContainText('Alex Morgan');
  await expect(planRow).toContainText('2.5h');
  await expect(planRow).toContainText('Pending');
  const planId = await planRow.getByText(/^OTP-/).innerText();

  await page.goto('/#/overtime');
  await page.getByRole('button', { name: 'New overtime request', exact: true }).click();
  const request = page.getByRole('dialog', { name: 'New overtime request', exact: true });
  const date = request.getByLabel('Overtime date', { exact: true });
  const submit = request.getByRole('button', { name: 'Submit request', exact: true });
  await chooseComboboxOption(request, 'Employee', 'EMP-0102', /Sarah Chen/);
  await date.fill('2026-11-18');
  await request.getByLabel('Actual hours', { exact: true }).fill('2.25');
  await request.getByLabel('Reason for overtime', { exact: true }).fill('Event support completed.');
  await submit.click();
  await expect(request.getByRole('alert')).toContainText(/plan for this employee and date/i);

  await chooseComboboxOption(request, 'Employee', 'EMP-0248', /Alex Morgan/);
  await date.fill('2026-11-22');
  await submit.click();
  await expect(request.getByRole('alert')).toContainText(/plan for this employee and date/i);

  await date.fill('2026-11-18');
  await expect(request.getByText('Event coverage', { exact: true })).toBeVisible();
  await submit.click();
  await expect(request).toBeHidden();
  const requestRow = page.getByRole('row').filter({ hasText: 'Event support completed.' });
  await expect(requestRow).toContainText('Event coverage');
  await expect(requestRow).toContainText('2.5h');
  await expect(requestRow).toContainText('2.25h');

  await page.goto('/#/overtime/reports');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export category', exact: true }).click();
  const download = await downloadPromise;
  const report = await readFile((await download.path())!, 'utf8');
  expect(report).toContain(`"Event coverage","${planId}"`);
  expect(report).toContain(`"${planId}","EMP-0248","Alex Morgan","2026-11-18","2.5","Scheduled event support.","Pending","Event coverage"`);
});

test('weekly processing uses the selected Monday through Sunday for totals and export', async ({ page }) => {
  await page.goto('/#/overview');
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1') !== null);
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const workspace = JSON.parse(localStorage.getItem(key)!);
    const entries = [
      { date: '2026-11-16', planned: 2, actual: 2.5, status: 'Approved' },
      { date: '2026-11-22', planned: 3, actual: 3.5, status: 'Approved' },
      { date: '2026-11-23', planned: 4, actual: 4.25, status: 'Approved' },
      { date: '2026-11-25', planned: 1, actual: 1.5, status: 'Pending' },
      { date: '2026-11-29', planned: 5, actual: 5.25, status: 'Approved' },
    ];
    workspace.overtimePlans = entries.map(({ date, planned, status }) => ({
      id: `OTP-${date}`, employeeId: 'EMP-0248', date, hours: planned, start: '18:00', end: `${18 + planned}:00`,
      status, approverId: 'EMP-0102', reason: 'Test weekly overtime', overtimeTypeId: 'T1', overtimeTypeName: 'Regular overtime',
    }));
    workspace.overtime = entries.map(entry => ({
      ...entry, id: `OT-${entry.date}`, planId: `OTP-${entry.date}`, employeeId: 'EMP-0248', reason: 'Test weekly overtime',
    }));
    localStorage.setItem(key, JSON.stringify(workspace));
    localStorage.setItem('people-program-ot-weekly', JSON.stringify([
      { employeeId: 'EMP-0248', scheduled: 45, planned: 7, actual: 8 },
    ]));
  });
  await page.goto('/#/overtime/weekly');
  await page.reload();

  await page.getByRole('textbox', { name: 'Search weekly hours', exact: true }).fill('Alex Morgan');
  const alex = page.getByRole('row').filter({ hasText: 'Alex Morgan' });
  const heading = page.getByRole('heading', { name: /^Weekly hours/ });
  const dateInput = page.getByLabel('Week of', { exact: true });
  const refresh = page.getByRole('button', { name: 'Refresh snapshot', exact: true });
  await expect(heading).toContainText(/16.*22 Nov/);
  await expect(alex.getByRole('cell').nth(3)).toHaveText('7h');
  await expect(alex.getByRole('cell').nth(4)).toHaveText('8h');

  await page.getByRole('button', { name: 'Choose week of', exact: true }).click();
  const calendar = page.getByRole('dialog', { name: 'Week of calendar', exact: true });
  await calendar.getByRole('button', { name: /November 29th, 2026/ }).click();
  await expect(calendar).toBeHidden();
  await expect(heading).toContainText(/23.*29 Nov/);
  await expect(alex.getByRole('cell').nth(3)).toHaveText('9h');
  await expect(alex.getByRole('cell').nth(4)).toHaveText('9.5h');

  await refresh.click();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const report = await downloaded;
  expect(report.suggestedFilename()).toBe('demo-weekly-hours-2026-11-23.csv');
  const csv = await readFile((await report.path())!, 'utf8');
  expect(csv).toMatch(/"Alex Morgan","HR Team","[\d.]+","9","9\.5"/);
  expect(csv).not.toContain('Sarah Chen');

  await dateInput.fill('2026-11-16');
  await expect(alex.getByRole('cell').nth(3)).toHaveText('7h');
  await expect(alex.getByRole('cell').nth(4)).toHaveText('8h');
  await refresh.click();
  await expect(alex.getByRole('cell').nth(3)).toHaveText('5h');
  await expect(alex.getByRole('cell').nth(4)).toHaveText('6h');
});

test('new departments reject duplicates and accept employees across payroll and reports', async ({ page }) => {
  const department = 'Customer Success';
  await createDepartment(page, department);
  const duplicateEntry = await enterDepartment(page, ' customer success ');
  await expect(duplicateEntry.getByRole('alert')).toContainText(/already exists/i);
  await duplicateEntry.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.goto('/#/organization/departments');
  await page.reload();
  await page.getByRole('textbox', { name: 'Search departments', exact: true }).fill(department);
  await expect(page.getByRole('heading', { name: department, exact: true })).toBeVisible();
  await expect(page.getByText('Customer onboarding and support.', { exact: true })).toBeVisible();
  expect(await departmentStaffing(page, department)).toBe(0);

  await page.goto('/#/employees');
  await page.getByRole('button', { name: 'Add employee', exact: true }).click();
  const employeeDialog = page.getByRole('dialog', { name: 'Add employee', exact: true });
  await employeeDialog.getByLabel('Full name', { exact: true }).fill('Robin Lin');
  await employeeDialog.getByLabel('Email address', { exact: true }).fill('robin.lin@studio.demo');
  await employeeDialog.getByLabel('Position', { exact: true }).fill('Success Coordinator');
  await chooseComboboxOption(employeeDialog, 'Department', department);
  await employeeDialog.getByLabel('Basic salary (MMK)', { exact: true }).fill('700000');
  await employeeDialog.getByRole('button', { name: 'Add employee', exact: true }).click();
  await expect(employeeDialog).not.toBeVisible();
  await page.getByRole('textbox', { name: 'Search employees', exact: true }).fill('Robin Lin');
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByRole('combobox', { name: 'Filter employees by department', exact: true }).selectOption(department);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText(department);
  await page.reload();
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByRole('combobox', { name: 'Filter employees by department', exact: true }).selectOption(department);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Robin Lin');
  expect(await departmentStaffing(page, department)).toBe(1);

  await page.goto('/#/payroll/bank');
  await page.getByRole('combobox', { name: 'Department', exact: true }).selectOption(department);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Robin Lin');
  const csv = await attendanceCsvForDepartment(page, department);
  expect(csv).toContain('Robin Lin');
  expect(csv).toContain(department);
  expect(csv).not.toContain('Alex Morgan');
});

test('moving an employee updates staffing and department filters after reload', async ({ page }) => {
  const destination = 'Client Services';
  await createDepartment(page, destination);
  await page.goto('/#/employees');
  await page.getByRole('textbox', { name: 'Search employees', exact: true }).fill('Alex Morgan');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  const source = (await page.locator('tbody tr').getByRole('cell').nth(2).innerText()).trim();
  const originalCount = await departmentStaffing(page, source);
  expect(originalCount).toBeGreaterThan(0);
  expect(await departmentStaffing(page, destination)).toBe(0);

  await page.goto('/#/employees');
  await page.getByRole('textbox', { name: 'Search employees', exact: true }).fill('Alex Morgan');
  await page.getByRole('link', { name: 'Alex Morgan', exact: true }).click();
  await page.getByRole('tab', { name: 'Job Information', exact: true }).click();
  await page.getByRole('button', { name: 'Move employee', exact: true }).click();
  const moveDialog = page.getByRole('dialog', { name: 'Move employee', exact: true });
  const departmentSelect = moveDialog.getByRole('combobox', { name: 'Destination department', exact: true });
  await expect(departmentSelect).toHaveValue('');
  await expect(departmentSelect.locator('option').filter({ hasText: source })).toHaveCount(0);
  await moveDialog.getByRole('button', { name: 'Move employee', exact: true }).click();
  await expect(moveDialog).toBeVisible();
  expect(await departmentSelect.evaluate((select: HTMLSelectElement) => select.validity.valueMissing)).toBe(true);
  await departmentSelect.selectOption(destination);
  await moveDialog.getByRole('button', { name: 'Move employee', exact: true }).click();
  await expect(moveDialog).not.toBeVisible();
  await expect(page.getByRole('tabpanel')).toContainText(destination);
  await page.getByRole('link', { name: 'Back to employees', exact: true }).click();
  await page.getByRole('button', { name: 'Filters (1)', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Filter employees by department', exact: true })).toHaveValue(destination);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText(destination);
  await page.getByRole('combobox', { name: 'Filter employees by department', exact: true }).selectOption(source);
  await expect(page.locator('tbody tr')).toHaveCount(0);
  await page.reload();
  await page.getByRole('textbox', { name: 'Search employees', exact: true }).fill('Alex Morgan');
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByRole('combobox', { name: 'Filter employees by department', exact: true }).selectOption(destination);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Alex Morgan');
  expect(await departmentStaffing(page, source)).toBe(originalCount - 1);
  expect(await departmentStaffing(page, destination)).toBe(1);

  await page.goto('/#/organization/hierarchy');
  await previewChartDepartment(page, destination);
  const screen = chartScreen(page);
  await expect(chartCard(screen, 'department', destination)).toBeVisible();
  await expandChartBranches(screen);
  const movedPath = (await chartEmployeePaths(page)).find(path => path.at(-1)?.text.includes('Alex Morgan'));
  expect(movedPath).toBeDefined();
  expect(movedPath?.map(node => node.level)).toEqual(['company', 'department', 'team', 'section', 'position', 'employee']);
  expect(movedPath?.[0].text).toContain('ACE');
  expect(movedPath?.[1].text).toContain(destination);
  expect(movedPath?.[2].text).toContain('Unassigned team');
  expect(movedPath?.[3].text).toContain('Unassigned section');
  expect(movedPath?.[4].text).toContain('HR Executive');

  await page.goto('/#/payroll/bank');
  await chooseComboboxOption(page.getByRole('main'), 'Department', destination);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Alex Morgan');
  await chooseComboboxOption(page.getByRole('main'), 'Department', source);
  await expect(page.locator('tbody')).not.toContainText('Alex Morgan');
  const destinationCsv = await attendanceCsvForDepartment(page, destination);
  expect(destinationCsv).toContain('Alex Morgan');
  expect(destinationCsv).toContain(destination);
  const sourceCsv = await attendanceCsvForDepartment(page, source);
  expect(sourceCsv).not.toContain('Alex Morgan');
});

test('organization chart opens one level at a time from the company', async ({ page }) => {
  await page.goto('/#/organization/hierarchy');
  const screen = chartScreen(page);
  const company = chartCard(screen, 'company', 'ACE');
  const department = chartCard(screen, 'department', 'Water Section');
  const team = chartCard(screen, 'team', 'Water Operations Team');
  const section = chartCard(screen, 'section', 'Engineering Section');
  const position = chartCard(screen, 'position', 'Water Engineer');
  const employee = chartCard(screen, 'employee', 'Emily Davis');

  await expect(company).toHaveAttribute('aria-expanded', 'false');
  await expect(chartCard(screen, 'department').filter({ visible: true })).toHaveCount(0);
  await company.press('Enter');
  await expect(company).toHaveAttribute('aria-expanded', 'true');
  await expect(department).toBeVisible();
  await expect(team).toBeHidden();
  await department.click();
  await expect(team).toBeVisible();
  await expect(section).toBeHidden();
  await team.click();
  await expect(section).toBeVisible();
  await expect(position).toBeHidden();
  await section.click();
  await expect(position).toBeVisible();
  await expect(employee).toBeHidden();
  await position.press('Space');
  await expect(employee).toBeVisible();
  await position.press('Space');
  await expect(employee).toBeHidden();
  await company.press('Space');
  await expect(company).toHaveAttribute('aria-expanded', 'false');
  await expect(department).toBeHidden();
});

test('organization chart nests actual teams, sections, positions, and employees', async ({ page }) => {
  await page.goto('/#/organization/hierarchy');
  const report = page.locator('section.org-chart-report');
  const screen = chartScreen(page);
  const cases = [
    { department: 'Water Section', team: 'Water Operations Team', staff: [
      { section: 'Engineering Section', position: 'Water Engineer', name: 'Emily Davis' },
      { section: 'Plant Operations Section', position: 'Operator', name: 'Liam Brooks' },
    ] },
    { department: 'HR Team', team: 'People Operations Team', staff: [
      { section: 'HR Services Section', position: 'HR Manager', name: 'Sarah Chen' },
      { section: 'HR Services Section', position: 'HR Executive', name: 'Alex Morgan' },
    ] },
  ];
  for (const view of ['Tree', 'Org chart']) {
    await page.getByRole('button', { name: view, exact: true }).click();
    await expect(page.getByRole('button', { name: view, exact: true })).toHaveAttribute('aria-pressed', 'true');
    for (const fixture of cases) {
      await previewChartDepartment(page, fixture.department);
      await expect(report.locator('li[data-level="company"]:visible')).toHaveCount(1);
      await expect(report.locator('li[data-level="department"]:visible')).toHaveCount(1);
      if (view === 'Org chart') {
        await expect(chartCard(screen, 'department', fixture.department)).toHaveAttribute('aria-expanded', 'false');
        await expandChartBranches(screen);
      }
      const paths = await chartEmployeePaths(page);
      expect(paths).toHaveLength(fixture.staff.length);
      for (const employee of fixture.staff) {
        const path = paths.find(candidate => candidate.at(-1)?.text.includes(employee.name));
        expect(path, employee.name).toBeDefined();
        expect(path?.map(node => node.level)).toEqual(['company', 'department', 'team', 'section', 'position', 'employee']);
        expect(path?.map(node => node.parentTag)).toEqual(['UL', 'UL', 'UL', 'UL', 'UL', 'UL']);
        ['ACE', fixture.department, fixture.team, employee.section, employee.position, employee.name].forEach((label, index) => {
          expect(path?.[index].text).toContain(label);
        });
      }
      if (view === 'Org chart') {
        await expect(screen).toHaveCount(1);
        await expect(screen).toBeVisible();
        await expect(screen.locator('li[data-level] > .org-diagram-card:visible')).toHaveCount(3 + new Set(fixture.staff.map(employee => employee.section)).size + fixture.staff.length * 2);
        await expect(chartCard(screen, 'employee').filter({ visible: true })).toHaveCount(fixture.staff.length);
        const vertical = await chartCard(screen, 'team').first().evaluate(card => {
          const style = getComputedStyle(card, '::before');
          return { display: style.display, content: style.content, height: parseFloat(style.height), border: parseFloat(style.borderLeftWidth) };
        });
        expect(vertical.display).not.toBe('none');
        expect(vertical.content).not.toBe('none');
        expect(vertical.height).toBeGreaterThan(0);
        expect(vertical.border).toBeGreaterThan(0);
        const horizontal = await screen.locator('ul > li[data-level]:not(:last-child)').first().evaluate(node => {
          const style = getComputedStyle(node, '::after');
          return { display: style.display, width: parseFloat(style.width), border: parseFloat(style.borderTopWidth) };
        });
        expect(horizontal.display).not.toBe('none');
        expect(horizontal.width).toBeGreaterThan(0);
        expect(horizontal.border).toBeGreaterThan(0);
      }
    }
  }
});

test('organization chart shows all departments for the selected company', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/organization/hierarchy');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.organizationGroups.push(
      { id: 'peer-company', kind: 'company', name: 'Peer', description: 'Peer Manufacturing', serialNumber: '2', profile: {} },
      { id: 'peer-branch', kind: 'branch', parentId: 'peer-company', name: 'Peer Branch', description: 'Peer Branch' },
    );
    data.organization.find((unit: { name: string }) => unit.name === 'Admin Team').parentId = 'peer-company';
    data.organization.find((unit: { name: string }) => unit.name === 'HR Team').parentId = 'peer-branch';
    data.organization.find((unit: { name: string }) => unit.name === 'Water Section').parentId = 'peer-branch';
    data.organization.push({ name: 'Future Projects', description: 'Unstaffed peer department', parentId: 'peer-branch' });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();

  const filters = page.getByRole('form', { name: 'Organization chart filters', exact: true });
  const report = page.getByRole('region', { name: 'Organization chart for All departments', exact: true });
  const roots = report.locator('li[data-level="company"]:visible');
  const departmentCards = roots.locator(':scope > ul > li[data-level="department"]:visible');
  const employees = report.locator('li[data-level="employee"]:visible');
  const pagination = page.getByRole('group', { name: 'Pagination', exact: true });
  await chooseComboboxOption(filters, 'Company', 'Peer Manufacturing');
  await previewChartDepartment(page, 'All departments');
  await expect(report).toBeVisible();
  const query = () => new URLSearchParams(new URL(page.url()).hash.split('?')[1]);
  expect(query().get('company')).toBe('peer-company');
  expect(query().has('department')).toBe(false);
  await expect(roots).toHaveCount(1);
  const company = chartCard(chartScreen(page), 'company', 'Peer Manufacturing');
  await expect(company).toHaveAttribute('aria-expanded', 'false');
  await expect(departmentCards).toHaveCount(0);
  await company.click();
  await expect(departmentCards).toHaveCount(4);
  for (const name of ['Admin Team', 'HR Team', 'Water Section', 'Future Projects']) {
    await expect(departmentCards.getByText(name, { exact: true })).toBeVisible();
  }
  await expect(report).not.toContainText('Finance & Account Dept');
  await expect(employees).toHaveCount(0);
  await expect(pagination).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Excel', exact: true }).click();
  const cells = (await readSheet((await (await downloaded).path())!)).flat();
  expect(cells).toEqual(expect.arrayContaining(['Peer Manufacturing', 'Admin Team', 'HR Team', 'Water Section', 'Future Projects', 'Alex Morgan', 'Liam Brooks']));
  expect(cells).not.toContain('Finance & Account Dept');
  expect(cells).not.toContain('Daniel Lee');

  await page.emulateMedia({ media: 'print' });
  await expect(employees).toHaveCount(8);
  await expect(employees.getByText('Liam Brooks', { exact: true })).toBeVisible();
  await expect(report.getByText('Future Projects', { exact: true }).filter({ visible: true })).toBeVisible();
  await page.emulateMedia({ media: 'screen' });

  await filters.getByRole('button', { name: 'Tree', exact: true }).click();
  await page.reload();
  await expect(filters.getByRole('combobox', { name: 'Company', exact: true })).toHaveValue('Peer Manufacturing');
  await expect(filters.getByRole('combobox', { name: 'Report department', exact: true })).toHaveValue('All departments');
  await expect(filters.getByRole('button', { name: 'Tree', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(roots.locator(':scope > .org-chart-node')).toContainText('Peer Manufacturing');
  await expect(departmentCards).toHaveCount(4);
  await expect(employees).toHaveCount(8);
  await expect(pagination).toHaveCount(0);
  await expect(report).not.toContainText('Finance & Account Dept');
  await chooseComboboxOption(filters, 'Company', 'ACE');
  await expect(report).toHaveCount(0);
  await previewChartDepartment(page, 'All departments');
  await expect(roots.locator(':scope > .org-chart-node')).toContainText('ACE');
  await expect(report).toContainText('Finance & Account Dept');
  await expect(report).not.toContainText('HR Team');
});

test('organization chart prints only the selected department report', async ({ page }) => {
  await page.goto('/#/organization/hierarchy');
  const report = page.locator('section.org-chart-report');
  await previewChartDepartment(page, 'HR Team');
  await expect(chartCard(chartScreen(page), 'department', 'HR Team')).toHaveAttribute('aria-expanded', 'false');
  const employees = report.locator('li[data-level="employee"]:visible');
  await expect(employees).toHaveCount(0);
  await expect(report.locator('li[data-level="department"]:visible')).toHaveCount(1);
  await page.evaluate(() => { window.print = () => { document.documentElement.dataset.printInvoked = 'true'; }; });
  await page.getByRole('button', { name: 'Print report', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-print-invoked', 'true');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('[data-sidebar="sidebar"]')).toBeHidden();
  await expect(page.locator('.topbar')).toBeHidden();
  await expect(page.locator('.org-chart-toolbar')).toBeHidden();
  await expect(report).toBeVisible();
  await expect(report.locator('li[data-level="department"]:visible')).toHaveCount(1);
  await expect(employees).toHaveCount(2);
  await expect(employees.getByText('Sarah Chen', { exact: true })).toBeVisible();
  await expect(employees.getByText('Alex Morgan', { exact: true })).toBeVisible();
  await expect(report).not.toContainText('Water Section');
  await expect(report).not.toContainText('Emily Davis');
});

test('an empty custom department shows an empty organization chart', async ({ page }) => {
  const department = 'Future Projects';
  await createDepartment(page, department);
  await page.goto('/#/organization/hierarchy');
  await previewChartDepartment(page, department);
  const report = page.locator('section.org-chart-report');
  const emptyDepartment = chartCard(chartScreen(page), 'department', department);
  await expect(emptyDepartment).toBeVisible();
  await expect(emptyDepartment).not.toHaveAttribute('aria-expanded');
  await expect(report.locator('.org-chart-empty')).toBeVisible();
  await expect(report.locator('.org-chart-empty')).toContainText(/employee|staff/i);
  await expect(report.locator('li[data-level="employee"]')).toHaveCount(0);
  await expect(report.locator('li[data-level="team"]')).toHaveCount(0);
  await expect(report.locator('li[data-level="position"]')).toHaveCount(0);
});

test('organization chart shows every employee on screen and when printed', async ({ page }) => {
  const department = 'Chart Full Department Fixture';
  await page.goto('/#/organization');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(name => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.organization.push({ name, description: 'Isolated fixture for full chart and printing.' });
    data.employees.push(...Array.from({ length: 8 }, (_, index) => ({
      ...data.employees[0],
      id: `EMP-CHART-${index + 1}`,
      name: `Chart Person ${index + 1}`,
      email: `chart.person.${index + 1}@studio.demo`,
      department: name,
      role: 'Chart Analyst',
    })));
    localStorage.setItem(key, JSON.stringify(data));
  }, department);
  await page.reload();
  await page.goto('/#/organization/hierarchy');
  await previewChartDepartment(page, department);
  const report = page.locator('section.org-chart-report');
  const pagination = page.getByRole('group', { name: 'Pagination', exact: true });
  const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true });
  const visibleEmployees = report.locator('li[data-level="employee"]:visible');
  for (const view of ['Tree', 'Org chart']) {
    await page.getByRole('button', { name: view, exact: true }).click();
    await expect(pagination).toHaveCount(0);
    if (view === 'Org chart') {
      await expect(chartCard(chartScreen(page), 'department', department)).toHaveAttribute('aria-expanded', 'false');
      await expandChartBranches(chartScreen(page));
      await zoomIn.click();
    } else {
      await expect(zoomIn).toHaveCount(0);
    }
    await expect(visibleEmployees).toHaveCount(8);
    await expect(visibleEmployees.getByText('Chart Person 1', { exact: true })).toBeVisible();
    await expect(visibleEmployees.getByText('Chart Person 8', { exact: true })).toBeVisible();

    await page.emulateMedia({ media: 'print' });
    await expect(report).toBeVisible();
    await expect(zoomIn).toHaveCount(0);
    await expect(visibleEmployees).toHaveCount(8);
    await expect(visibleEmployees.getByText('Chart Person 1', { exact: true })).toBeVisible();
    await expect(visibleEmployees.getByText('Chart Person 8', { exact: true })).toBeVisible();
    await page.emulateMedia({ media: 'screen' });
    await expect(pagination).toHaveCount(0);
    await expect(visibleEmployees).toHaveCount(8);
  }
});

test('reports catalog opens the filtered organization chart and its export formats', async ({ page }) => {
  const department = 'Finance & Account Dept';
  await page.goto('/#/reports');
  await page.getByRole('combobox', { name: 'Report department', exact: true }).selectOption(department);
  const catalogCard = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Organization Chart Report', exact: true }) });
  await catalogCard.getByRole('link', { name: 'View report', exact: true }).click();
  await expect(page).toHaveURL(/#\/organization\/hierarchy\?/);
  const selected = new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('department');
  expect(selected).toBe(department);
  expect(new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('view')).toBeNull();
  await expect(page.getByRole('button', { name: 'Org chart', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('combobox', { name: 'Report department', exact: true })).toHaveValue(department);
  const screen = chartScreen(page);
  await expect(chartCard(screen, 'department').filter({ visible: true })).toHaveCount(1);
  await expect(chartCard(screen, 'department', department)).toHaveAttribute('aria-expanded', 'false');
  await expandChartBranches(screen);
  await expect(screen.getByText('Daniel Lee', { exact: true })).toBeVisible();
  await expect(screen.getByText('Nathan Reed', { exact: true })).toBeVisible();
  await expect(screen).not.toContainText('Alex Morgan');
  await expect(screen).not.toContainText('HR Team');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Excel', 'PDF', 'Word']);
});

test('organization chart defaults, shared background, and view links survive reload and history', async ({ page }) => {
  await page.goto('/#/organization/hierarchy');
  const tree = page.getByRole('button', { name: 'Tree', exact: true });
  const diagram = page.getByRole('button', { name: 'Org chart', exact: true });
  const department = page.getByRole('combobox', { name: 'Report department', exact: true });
  const report = page.locator('section.org-chart-report');
  const query = () => new URLSearchParams(new URL(page.url()).hash.split('?')[1]);
  const background = () => report.evaluate(element => {
    const style = getComputedStyle(element);
    return { image: style.backgroundImage, size: style.backgroundSize, color: style.backgroundColor };
  });
  await expect(diagram).toHaveAttribute('aria-pressed', 'true');
  await expect(tree).toHaveAttribute('aria-pressed', 'false');
  await expect(report).toBeVisible();
  await expect(chartCard(chartScreen(page), 'company', 'ACE')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Print report', exact: true })).toHaveCount(0);
  await previewChartDepartment(page, 'Water Section');
  await expect(report).toHaveClass(/org-chart-diagram/);
  const diagramBackground = await background();
  expect(diagramBackground.image).toContain('radial-gradient(');
  await expect(diagram).toHaveAttribute('aria-pressed', 'true');
  await expect(department).toHaveValue('Water Section');
  expect(query().get('view')).toBeNull();
  await tree.click();
  await expect(tree).toHaveAttribute('aria-pressed', 'true');
  expect(query().get('view')).toBe('tree');
  await expect.poll(background).toEqual(diagramBackground);
  await chooseComboboxOption(page.getByRole('form', { name: 'Organization chart filters', exact: true }), 'Report department', 'Finance & Account Dept');
  await expect(report).toHaveCount(0);
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(tree).toHaveAttribute('aria-pressed', 'true');
  expect(query().get('department')).toBe('Finance & Account Dept');
  expect(query().get('view')).toBe('tree');
  await page.reload();
  await expect(tree).toHaveAttribute('aria-pressed', 'true');
  await expect(department).toHaveValue('Finance & Account Dept');
  await diagram.click();
  await expect(diagram).toHaveAttribute('aria-pressed', 'true');
  await expect(department).toHaveValue('Finance & Account Dept');
  expect(query().get('view')).toBeNull();
  await page.goBack();
  await expect(tree).toHaveAttribute('aria-pressed', 'true');
  await expect(department).toHaveValue('Finance & Account Dept');
  await page.goForward();
  await expect(diagram).toHaveAttribute('aria-pressed', 'true');
  await expect(department).toHaveValue('Finance & Account Dept');
  await page.goto('/#/organization/hierarchy?department=HR%20Team');
  await expect(diagram).toHaveAttribute('aria-pressed', 'true');
  await expect(department).toHaveValue('HR Team');
  await page.reload();
  await expect(diagram).toHaveAttribute('aria-pressed', 'true');
  await expect(department).toHaveValue('HR Team');
  await page.goto('/#/organization/hierarchy?department=HR%20Team&view=chart');
  await expect(diagram).toHaveAttribute('aria-pressed', 'true');
  await expect(department).toHaveValue('HR Team');
  const screen = chartScreen(page);
  await expect(chartCard(screen, 'company', 'ACE')).toHaveAttribute('aria-expanded', 'true');
  await expect(chartCard(screen, 'department', 'HR Team')).toHaveAttribute('aria-expanded', 'false');
  await expect(chartCard(screen, 'employee').filter({ visible: true })).toHaveCount(0);
  await expect(chartCard(screen, 'department', 'Finance & Account Dept')).toBeHidden();
  await page.goto('/#/organization/hierarchy?department=Water%20Section&view=tree');
  await expect(tree).toHaveAttribute('aria-pressed', 'true');
  await expect(department).toHaveValue('Water Section');
  await expect(report).toHaveClass(/org-chart-tree/);
  await expect.poll(background).toEqual(diagramBackground);
  await page.reload();
  await expect(tree).toHaveAttribute('aria-pressed', 'true');
  await expect(department).toHaveValue('Water Section');
});

test('mobile org chart zooms and scrolls inside its own viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/organization/hierarchy');
  await expect(page.getByRole('button', { name: 'Org chart', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => document.fonts.ready);
  const viewport = page.locator('.org-diagram-viewport');
  await expect(viewport).toBeVisible();
  const screen = chartScreen(page);
  const rootCard = chartCard(screen, 'company', 'ACE');
  await expect(rootCard).toBeInViewport({ ratio: 1 });
  const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true });
  const zoomOut = page.getByRole('button', { name: 'Zoom out', exact: true });
  const reset = page.getByRole('button', { name: 'Reset zoom', exact: true });
  const cardWidth = () => rootCard.evaluate(element => element.getBoundingClientRect().width);
  await expect(reset).toHaveText('100%');
  const initialWidth = await cardWidth();
  await zoomOut.click();
  await expect(reset).toHaveText('90%');
  await expect.poll(cardWidth).toBeLessThan(initialWidth);
  await zoomIn.click();
  await zoomIn.click();
  await expect(reset).toHaveText('110%');
  await expect.poll(cardWidth).toBeGreaterThan(initialWidth);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await reset.click();
  await expect(reset).toHaveText('100%');
  await expect.poll(cardWidth).toBeCloseTo(initialWidth);
  await rootCard.click();
  await expect.poll(() => viewport.evaluate(element => element.scrollWidth - element.clientWidth)).toBeGreaterThan(0);
  const department = chartCard(screen, 'department', 'Admin Team');
  const canvas = viewport.locator('.org-diagram-canvas');
  const canvasHeight = () => canvas.evaluate(element => element.clientHeight);
  const beforeExpansion = await canvasHeight();
  await department.scrollIntoViewIfNeeded();
  await department.click();
  await expect(department).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(canvasHeight).toBeGreaterThan(beforeExpansion);
  await expect(department).toBeInViewport({ ratio: 1 });
  const layout = await viewport.evaluate(element => ({
    documentWidth: document.documentElement.scrollWidth,
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
    right: element.getBoundingClientRect().right,
    overflow: getComputedStyle(element).overflowX,
  }));
  expect(layout.documentWidth).toBeLessThanOrEqual(390);
  expect(layout.right).toBeLessThanOrEqual(390);
  expect(['auto', 'scroll']).toContain(layout.overflow);
  expect(layout.scrollWidth).toBeGreaterThan(layout.clientWidth);
  const scrolled = await viewport.evaluate(element => {
    element.scrollLeft = element.scrollWidth;
    return element.scrollLeft;
  });
  expect(scrolled).toBeGreaterThan(0);
});

test('organization monthly report gates its tables and branded Excel PDF and Word exports behind Preview', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/#/organization/monthly');
  const main = page.getByRole('main');
  const report = main.getByRole('region', { name: 'Monthly report preview', exact: true });
  const exportButton = main.getByRole('button', { name: 'Export', exact: true });
  await expect(report).toHaveCount(0);
  await expect(exportButton).toHaveCount(0);
  await chooseComboboxOption(main, 'Payroll Month', 'November 2026');
  await expect(main.getByLabel('From Date', { exact: true })).toHaveValue('2026-11-01');
  await expect(main.getByLabel('To Date', { exact: true })).toHaveValue('2026-11-30');
  await expect(report).toHaveCount(0);
  await main.getByRole('button', { name: 'Preview', exact: true }).click();
  const companyName = 'ACE';
  await expect(report.getByText(companyName, { exact: true })).toBeVisible();
  await expect(report.getByRole('img', { name: 'Company logo', exact: true })).toHaveAttribute('src', '/ace-app-logo.png');
  await expect(report.getByRole('table').first()).toBeVisible();
  await expect(report.getByRole('heading', { name: /summary of manpower/i })).toBeVisible();
  await expect(report.getByRole('heading', { name: /recruitment & selection/i })).toBeVisible();

  for (const [format, extension] of [['Excel', '.xlsx'], ['PDF', '.pdf'], ['Word', '.docx']]) {
    await exportButton.click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: new RegExp(`^${format}\\b`) }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename().endsWith(extension)).toBe(true);
    const path = (await download.path())!;
    const bytes = await readFile(path);
    if (format === 'Excel') {
      const rows = await readSheet(path);
      expect(rows.flat()).toContain(companyName);
      expect(rows.flat().some(cell => /summary of manpower/i.test(String(cell)))).toBe(true);
      expect(bytes.includes('xl/media/')).toBe(true);
    } else if (format === 'Word') {
      expect(bytes.subarray(0, 2).toString()).toBe('PK');
      expect(bytes.includes('word/media/')).toBe(true);
    } else {
      expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
      expect(bytes.toString('latin1')).toMatch(/\/Subtype\s*\/Image/);
    }
  }

  await chooseComboboxOption(main, 'Payroll Month', 'April 2026');
  await expect(main.getByLabel('From Date', { exact: true })).toHaveValue('2026-04-01');
  await expect(main.getByLabel('To Date', { exact: true })).toHaveValue('2026-04-30');
  await expect(report).toHaveCount(0);
  await expect(exportButton).toHaveCount(0);
});

test('HR admin can submit an attendance request for an employee and review it after reload', async ({ page }) => {
  await page.goto('/#/attendance/requests');
  const status = page.getByRole('combobox', { name: 'Filter attendance requests by status', exact: true });
  await status.selectOption('Approved');
  await page.getByRole('button', { name: 'Add attendance request', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Add attendance request', exact: true });
  const employee = form.getByRole('combobox', { name: 'Employee', exact: true });
  await employee.fill('mia parker');
  await expect(page.getByRole('option', { name: /Mia Parker.*EMP-0302/ })).toBeVisible();
  await expect(page.getByRole('option', { name: /Sarah Chen/ })).toHaveCount(0);
  await employee.press('Escape');
  await expect(form).toBeVisible();
  await expect(employee).toHaveAttribute('aria-expanded', 'false');
  await employee.fill('mia parker');
  await employee.press('ArrowDown');
  await employee.press('Enter');
  await expect(employee).toHaveValue(/Mia Parker/);
  await form.getByRole('combobox', { name: 'Request type', exact: true }).fill('out');
  const checkOut = page.getByRole('option', { name: 'Check-out', exact: true });
  await expect(checkOut).toBeVisible();
  await expect(page.getByRole('option', { name: 'Check-in', exact: true })).toHaveCount(0);
  await checkOut.click();
  await form.getByLabel('Date', { exact: true }).fill('2026-11-17');
  await form.getByLabel('Time', { exact: true }).fill('18:13');
  const location = 'Admin office reception';
  const reason = 'Employee reported a missing check-out after working offsite.';
  await form.getByLabel('Location', { exact: true }).fill(location);
  await form.getByRole('textbox', { name: /^Reason/ }).fill(reason);
  await form.getByRole('button', { name: 'Submit request', exact: true }).click();
  await expect(form).not.toBeVisible();
  await expect(status).toHaveValue('Pending');

  const newRequest = page.getByRole('row').filter({ hasText: 'Mia Parker' });
  await expect(newRequest).toContainText('Pending');
  await expect(newRequest).toContainText('18:13');
  await page.reload();
  await expect(newRequest).toContainText('Pending');

  await navigateTo(page, 'overview');
  const review = page.getByRole('link', { name: "Review Mia Parker's attendance request", exact: true });
  await review.click();
  const details = page.getByRole('dialog', { name: 'Attendance request details', exact: true });
  await expect(details.getByText('Free check-out', { exact: true })).toBeVisible();
  await expect(details.getByText('17 November 2026', { exact: true })).toBeVisible();
  await expect(details.getByText(location, { exact: true })).toBeVisible();
  await expect(details.getByText(reason, { exact: true })).toBeVisible();
  for (const label of ['Assigned approver', 'Submitted by']) {
    const field = details.locator('dl > div').filter({ has: page.getByText(label, { exact: true }) });
    await expect(field.locator('dd')).toHaveText('Sarah Chen');
  }
  await details.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(details.getByText('Approved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(details.getByText('Approved', { exact: true })).toBeVisible();
});

test('HR admin assigns another reviewer to their own attendance request on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/#/attendance/requests');
  await page.getByRole('button', { name: 'Add attendance request', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Add attendance request', exact: true });
  await form.getByRole('combobox', { name: 'Employee', exact: true }).fill('EMP-0102');
  await page.getByRole('option', { name: /Sarah Chen.*EMP-0102/ }).click();
  await form.getByRole('combobox', { name: 'Request type', exact: true }).fill('out');
  await page.getByRole('option', { name: 'Check-out', exact: true }).click();
  await form.getByLabel('Time', { exact: true }).fill('18:07');
  await form.getByLabel('Location', { exact: true }).fill('HR office');
  const approver = form.getByRole('combobox', { name: 'Assigned approver', exact: true });
  await expect(approver).toHaveValue('');
  const submit = form.getByRole('button', { name: 'Submit request', exact: true });
  await submit.click();
  await expect(form).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await approver.fill('EMP');
  const daniel = page.getByRole('option', { name: /Daniel Lee.*EMP-0115/ });
  await expect(daniel).toBeVisible();
  await expect(page.getByRole('option', { name: /Sarah Chen/ })).toHaveCount(0);
  await approver.fill('daniel');
  await expect(page.getByRole('option')).toHaveCount(1);
  await daniel.click();
  await submit.click();
  await expect(form).not.toBeVisible();
  const request = page.getByRole('list', { name: 'Attendance requests', exact: true })
    .getByRole('listitem').filter({ hasText: 'Sarah Chen' });
  await expect(request).toContainText('Pending');
  await request.getByRole('button', { name: /^View attendance request / }).click();
  const details = page.getByRole('dialog', { name: 'Attendance request details', exact: true });
  await expect(details.getByText('Daniel Lee', { exact: true })).toBeVisible();
  await expect(details.getByRole('button', { name: /^(Approve|Reject)$/ })).toHaveCount(0);
  await expect(details.getByText('You cannot review your own request.', { exact: true })).toBeVisible();
});

test('attendance request approval persists and updates overview queues', async ({ page }) => {
  await page.goto('/#/overview');
  const attendance = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Pending attendance requests', exact: true }) });
  const beforeAttendance = Number(await attendance.locator('.count-pill').innerText());
  const pendingMetric = page.locator('.stat-card').filter({ hasText: 'Pending requests' }).locator('.stat-value');
  const beforePending = Number(await pendingMetric.innerText());
  await attendance.getByRole('link', { name: /Review Alex Morgan.*attendance request/i }).click();
  await expect(page.locator('main h1')).toHaveText('Attendance requests');
  await expect(page).toHaveURL(/#\/attendance\/requests\?request=AR-0101$/);
  const dialog = page.getByRole('dialog', { name: 'Attendance request details', exact: true });
  await expect(dialog).toContainText('Alex Morgan');
  await dialog.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(dialog.getByText('Approved', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
  await page.reload();
  await expect(dialog.getByText('Approved', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await page.getByRole('combobox', { name: 'Filter attendance requests by status', exact: true }).selectOption('Approved');
  await page.getByRole('textbox', { name: 'Search attendance requests', exact: true }).fill('AR-0101');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Approved');
  await expect(page.getByRole('button', { name: 'View attendance request AR-0101', exact: true })).toBeVisible();
  await navigateTo(page, 'overview');
  await expect(attendance.locator('.count-pill')).toHaveText(String(beforeAttendance - 1));
  await expect(pendingMetric).toHaveText(String(beforePending - 1));
  await expect(attendance.getByRole('link', { name: /Review Alex Morgan.*attendance request/i })).toHaveCount(0);
  await attendance.getByRole('link', { name: 'View all', exact: true }).click();
  await expect(page).toHaveURL(/#\/attendance\/requests$/);
  await expect(page.locator('main h1')).toHaveText('Attendance requests');
  await page.goto('/#/attendance/attendance-approvals');
  await expect(page.locator('main h1')).toHaveText('Attendance approvals');
  await expect(page.getByRole('columnheader', { name: 'Recorded hours', exact: true })).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Department', exact: true }).click();
  await page.getByRole('option', { name: 'All departments', exact: true }).click();
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await expect(page.getByRole('columnheader', { name: 'Recorded hours', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Filter day-end status', exact: true })).toBeVisible();
});

test('attendance request rejection requires a reason and persists through direct links', async ({ page }) => {
  await page.goto('/#/overview');
  const attendance = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Pending attendance requests', exact: true }) });
  const beforeAttendance = Number(await attendance.locator('.count-pill').innerText());
  await page.goto('/#/attendance/requests?request=AR-0106');
  const dialog = page.getByRole('dialog', { name: 'Attendance request details', exact: true });
  await expect(dialog).toContainText('Nathan Reed');
  await page.reload();
  await expect(dialog).toContainText('Nathan Reed');
  await dialog.getByRole('button', { name: 'Reject', exact: true }).click();
  const reason = dialog.getByRole('textbox', { name: 'Reason for rejection', exact: true });
  await reason.fill('   ');
  await dialog.getByRole('button', { name: 'Confirm rejection', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Enter a reason');
  await expect(dialog.getByText('Pending', { exact: true })).toBeVisible();
  const explanation = 'Requested time needs supporting evidence.';
  await reason.fill(explanation);
  await dialog.getByRole('button', { name: 'Confirm rejection', exact: true }).click();
  await expect(dialog.getByText('Rejected', { exact: true })).toBeVisible();
  await expect(dialog.getByText(explanation, { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Confirm rejection', exact: true })).toHaveCount(0);
  await page.reload();
  await expect(dialog.getByText('Rejected', { exact: true })).toBeVisible();
  await expect(dialog.getByText(explanation, { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await page.getByRole('combobox', { name: 'Filter attendance requests by status', exact: true }).selectOption('Rejected');
  await page.getByRole('textbox', { name: 'Search attendance requests', exact: true }).fill('AR-0106');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Rejected');
  await navigateTo(page, 'overview');
  await expect(attendance.locator('.count-pill')).toHaveText(String(beforeAttendance - 1));
});

test('mobile attendance requests remain readable without page overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/overview');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const attendance = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Pending attendance requests', exact: true }) });
  await attendance.getByRole('link', { name: /Review Alex Morgan.*attendance request/i }).click();
  await expect(page.locator('main h1')).toHaveText('Attendance requests');
  const dialog = page.getByRole('dialog', { name: 'Attendance request details', exact: true });
  await expect(dialog).toContainText('Alex Morgan');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await dialog.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Attendance requests', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Review attendance request/ }).first()).toBeVisible();
  await page.getByRole('combobox', { name: 'Filter attendance requests by status', exact: true }).selectOption('All statuses');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('overview attendance shows a labeled status pie with counts and roster percentages', async ({ page }) => {
  await page.goto('/#/attendance');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  const statuses: string[] = [];
  const nextPage = page.getByRole('button', { name: 'Next page', exact: true });
  do {
    const cells = page.locator('tbody tr td:last-child');
    await expect(cells.first()).toBeVisible();
    statuses.push(...await cells.allInnerTexts());
    if (await nextPage.isDisabled()) break;
    await nextPage.click();
  } while (true);
  expect(statuses).toContain('Late');

  await page.goto('/#/overview');
  const panel = page.getByRole('group', { name: 'Attendance by status', exact: true });
  const chart = panel.locator('[data-slot="chart"]');
  const breakdown = panel.getByRole('table', { name: 'Attendance breakdown', exact: true });
  const categories = ['Present', 'On leave', 'Absent'];

  async function expectBreakdown(counts: number[]) {
    const total = counts.reduce((sum, count) => sum + count, 0);
    await expect(breakdown.getByRole('rowheader')).toHaveText(categories);
    const rows = breakdown.locator('tbody tr');
    for (const [index, count] of counts.entries()) {
      const share = total ? Math.round(100 * count / total) : 0;
      const cells = rows.nth(index).getByRole('cell');
      await expect(cells).toHaveText([String(count), `${share}%`]);
      await expect(cells.first()).toBeVisible();
      await expect(cells.last()).toBeVisible();
    }
  }

  const counts = categories.map(category => statuses.filter(status => status === category || (category === 'Present' && status === 'Late')).length);
  expect(counts.reduce((sum, count) => sum + count, 0)).toBe(statuses.length);
  await expectBreakdown(counts);
  const slices = chart.locator('.recharts-pie-sector path');
  await expect(slices).toHaveCount(3);
  const sliceLabels = chart.locator('.recharts-label-list text');
  await expect(sliceLabels).toHaveText(categories);
  for (const label of await sliceLabels.all()) await expect(label).toBeVisible();
  const colors = await breakdown.locator('.attendance-status-dot').evaluateAll(dots => dots.map(dot => getComputedStyle(dot).backgroundColor));
  for (const [index, color] of colors.entries()) {
    await expect(slices.nth(index)).toBeVisible();
    await expect(slices.nth(index)).toHaveCSS('fill', color);
  }

  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await panel.scrollIntoViewIfNeeded();
    await expect.poll(async () => {
      const [plot, table] = await Promise.all([chart.boundingBox(), breakdown.boundingBox()]);
      return Boolean(plot && table && plot.x + plot.width <= table.x + 1 && table.x + table.width <= width && table.y < plot.y + plot.height);
    }).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }

  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.employees = data.employees.filter((employee: { id: string }) => ['EMP-0301', 'EMP-0302'].includes(employee.id))
      .map((employee: object) => ({ ...employee, status: 'Absent', checkIn: '—', checkOut: '—' }));
    data.leaves = [];
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await expectBreakdown([0, 0, 2]);
  await expect(slices).toHaveCount(1);
  await expect(slices.first()).toHaveCSS('fill', colors[2]);
  await expect(sliceLabels).toHaveText(['Absent']);
  await page.locator('.attendance-panel').getByRole('button', { name: 'View details', exact: true }).click();
  await expect(page).toHaveURL(/#\/attendance$/);
  await expectDailyAttendanceDateHeading(page);
});
