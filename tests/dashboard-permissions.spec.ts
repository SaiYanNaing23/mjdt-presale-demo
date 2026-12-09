import { expect, test, type Page } from '@playwright/test';
import { ADMINISTRATOR_ROLE_ID, createPasswordCredential, type DataAccessScope } from '../src/accessControl';

async function signInToDashboard(page: Page, employeeId: string, scope: DataAccessScope, roleIds?: string[]) {
  const password = 'Demo-Dashboard-Access-2026';
  const credential = await createPasswordCredential(password);
  await page.goto('/#/overview');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(({ employeeId, scope, roleIds, credential }) => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.userAccountOverrides[employeeId] = { credential, scope, scopeAssigned: true, roleIds };
    localStorage.setItem(key, JSON.stringify(data));
    sessionStorage.setItem('people-hr-demo-session', '');
  }, { employeeId, scope, roleIds, credential });
  await page.reload();
  await page.getByLabel('Username', { exact: true }).fill(employeeId.toLowerCase());
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Quick Access', exact: true })).toBeVisible();
}

test('the workspace administrator sees approvals, workforce activity and announcement controls', async ({ page }) => {
  await page.goto('/#/overview');
  const dashboard = page.getByRole('main');
  for (const title of ['Pending leave requests', 'Pending attendance requests', 'Overtime approvals', 'Manpower Listing', 'Current Month Information']) {
    await expect(dashboard.getByRole('heading', { name: title, exact: true })).toBeVisible();
  }
  await expect(dashboard.getByRole('button', { name: 'Create announcement', exact: true })).toBeVisible();
  await expect(dashboard.getByText('November payroll reminder', { exact: true })).toBeVisible();
  await expect(dashboard.getByRole('region', { name: 'Employee dashboard', exact: true })).toHaveCount(0);
  await dashboard.getByRole('button', { name: /Review Alex Morgan.*leave request/ }).click();
  await expect(page).toHaveURL(/#\/leave\/approve\?request=/);
  await expect(page.getByRole('dialog', { name: 'Leave request details' })).toContainText('Alex Morgan');
});

test('the employee dashboard displays personal records even with workspace-wide data access', async ({ page }) => {
  await signInToDashboard(page, 'EMP-0248', { mode: 'all', departments: [], teams: [], positions: [], employeeIds: [] });
  const dashboard = page.getByRole('main');
  const personal = dashboard.getByRole('region', { name: 'Employee dashboard', exact: true });
  const profile = personal.getByRole('region', { name: 'My profile', exact: true });
  await expect(profile).toContainText('Alex Morgan');
  await expect(profile).toContainText('HR Executive');
  await expect(profile.getByRole('link', { name: 'View profile' })).toHaveAttribute('href', '#/employees/profile/EMP-0248');
  await expect(personal.getByRole('heading', { name: 'My shift', exact: true })).toBeVisible();
  await expect(personal.getByRole('table', { name: 'Leave balance', exact: true })).toBeVisible();

  await personal.getByRole('tab', { name: 'Leave taken', exact: true }).click();
  const leave = personal.getByRole('table', { name: 'Leave taken', exact: true });
  await expect(leave.getByRole('row')).toHaveCount(2);
  await expect(leave.getByRole('row').nth(1)).toContainText('23 Nov 2026');

  await personal.getByRole('tab', { name: 'Attendance', exact: true }).click();
  const attendance = personal.getByRole('table', { name: 'Attendance', exact: true });
  await expect(attendance.getByRole('cell', { name: '08:52', exact: true }).first()).toBeVisible();
  await expect(attendance.getByRole('cell', { name: '08:45', exact: true })).toHaveCount(0);
  await expect(personal.getByRole('tab', { name: 'Overtime', exact: true })).toHaveCount(0);
  await expect(dashboard.getByRole('link', { name: 'My payslips', exact: true })).toBeVisible();
  await expect(dashboard.getByRole('link', { name: 'Overtime Request', exact: true })).toHaveCount(0);
  for (const title of ['Pending leave requests', 'Pending attendance requests', 'Overtime approvals', 'Manpower Listing', 'Current Month Information']) {
    await expect(dashboard.getByRole('heading', { name: title, exact: true })).toHaveCount(0);
  }
  await expect(dashboard.getByRole('button', { name: 'Create announcement', exact: true })).toHaveCount(0);
  await expect(dashboard.getByText('November payroll reminder', { exact: true })).toHaveCount(0);
});

test('a department administrator sees management widgets scoped to their department', async ({ page }) => {
  await signInToDashboard(page, 'EMP-0102', {
    mode: 'selected', departments: ['HR Team'], teams: [], positions: [], employeeIds: [],
  }, [ADMINISTRATOR_ROLE_ID]);
  const dashboard = page.getByRole('main');
  const departments = dashboard.getByRole('list', { name: 'Employee counts by department', exact: true });
  await expect(departments.getByRole('listitem')).toHaveCount(1);
  await expect(departments.getByRole('listitem')).toContainText('HR Team');
  await expect(dashboard.getByRole('row', { name: /Alex Morgan/ })).toBeVisible();
  await expect(dashboard.getByRole('row', { name: /Chloe Bennett|Olivia Tan/ })).toHaveCount(0);
  await expect(dashboard.getByRole('region', { name: 'Employee dashboard', exact: true })).toHaveCount(0);
  await expect(dashboard.getByRole('button', { name: 'Create announcement', exact: true })).toHaveCount(0);
});

test('the dashboard calendar is near the heading on desktop and mobile', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 1, 12));
  await page.goto('/#/overview');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.attendanceHolidays = [{ id: 'DEMO-HOLIDAY', name: 'Demo holiday', date: '2026-12-05' }];
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();

  const calendar = page.getByRole('region', { name: 'Calendar', exact: true });
  const quickAccess = page.getByRole('region', { name: 'Quick Access', exact: true });
  const demoHoliday = calendar.getByText('Demo holiday', { exact: true });
  await expect(calendar).toHaveCount(1);
  await expect(calendar).toBeInViewport();
  const desktopCalendar = (await calendar.boundingBox())!;
  const desktopShortcuts = (await quickAccess.boundingBox())!;
  expect(desktopCalendar.x + desktopCalendar.width).toBeLessThan(desktopShortcuts.x);
  expect(desktopCalendar.y).toBeCloseTo(desktopShortcuts.y);
  await expect(demoHoliday).toBeVisible();

  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(calendar).toBeInViewport();
    const stackedCalendar = (await calendar.boundingBox())!;
    const stackedShortcuts = (await quickAccess.boundingBox())!;
    expect(stackedCalendar.y + stackedCalendar.height).toBeLessThan(stackedShortcuts.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await calendar.getByRole('button', { name: 'Go to the Next Month', exact: true }).click();
  await expect(demoHoliday).toHaveCount(0);
  await calendar.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(demoHoliday).toBeVisible();
});

test('leave by department and monthly information share a row when space allows', async ({ page }) => {
  await page.goto('/#/overview');
  const leavePanel = page.getByRole('region', { name: 'Leave Taken By Department', exact: true });
  const monthPanel = page.getByRole('region', { name: 'Current Month Information', exact: true });
  await expect(leavePanel).toBeVisible();
  await expect(monthPanel).toBeVisible();

  const wideLeave = (await leavePanel.boundingBox())!;
  const wideMonth = (await monthPanel.boundingBox())!;
  expect(wideLeave.x + wideLeave.width).toBeLessThan(wideMonth.x);
  expect(wideLeave.y).toBeCloseTo(wideMonth.y);

  await page.setViewportSize({ width: 390, height: 844 });
  const narrowLeave = (await leavePanel.boundingBox())!;
  const narrowMonth = (await monthPanel.boundingBox())!;
  expect(narrowLeave.x).toBeCloseTo(narrowMonth.x);
  expect(narrowLeave.y + narrowLeave.height).toBeLessThan(narrowMonth.y);

  await leavePanel.locator('summary').click();
  await expect(leavePanel.getByRole('table', { name: 'Leave Taken By Department data' })).toBeVisible();
  await monthPanel.getByText('Termination', { exact: true }).click();
  await expect(monthPanel.locator('details[open]')).toContainText('Termination');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
