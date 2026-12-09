import { expect, test } from '@playwright/test';

test('Attendance Period previews the financial-year cutoffs and retains saved periods', async ({ page }) => {
  await page.goto('/#/attendance/periods');
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1'));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const workspace = JSON.parse(localStorage.getItem(key)!);
    workspace.attendanceSetup.periods = [{ id: 'earlier-period', startDate: '2025-09-21', endDate: '2025-10-20', createdAt: '2025-09-14' }];
    localStorage.setItem(key, JSON.stringify(workspace));
  });
  await page.reload();
  const setup = page.getByRole('form', { name: 'Financial Year Set Up', exact: true });
  const start = setup.getByLabel('Start Date', { exact: true });
  const end = setup.getByLabel('End Date', { exact: true });
  const table = page.getByRole('table', { name: 'Attendance Period', exact: true });
  await expect(start).toHaveAttribute('type', 'date');
  await expect(end).toHaveAttribute('type', 'date');
  await expect(table).toHaveCount(0);

  await start.fill('2026-03-21');
  await end.fill('2027-03-20');
  await setup.getByRole('button', { name: 'Preview' }).click();
  await expect(table.getByRole('columnheader')).toHaveText(['Payroll Month', 'Start Date', 'End Date']);
  await expect(table.locator('tbody tr')).toHaveCount(12);
  await expect(table.locator('tbody tr').first().getByRole('cell')).toHaveText(['April', '21/03/2026', '20/04/2026']);
  await expect(table.locator('tbody tr').last().getByRole('cell')).toHaveText(['March', '21/02/2027', '20/03/2027']);

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saving Successful.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => page.evaluate(() => {
    const { periods } = JSON.parse(localStorage.getItem('people-hr-dashboard-v1')!).attendanceSetup;
    return { total: periods.length, keptEarlierPeriod: periods.some((period: { id: string }) => period.id === 'earlier-period') };
  })).toEqual({ total: 13, keptEarlierPeriod: true });
  await page.reload();
  await expect(start).toHaveValue('2026-03-21');
  await expect(end).toHaveValue('2027-03-20');
  await expect(table).toHaveCount(0);

  await start.fill('2028-01-01');
  await end.fill('2028-03-31');
  await setup.getByRole('button', { name: 'Preview' }).click();
  await expect(table.locator('tbody tr')).toHaveCount(3);
  await expect(table.locator('tbody tr').nth(1).getByRole('cell')).toHaveText(['February', '01/02/2028', '29/02/2028']);
});

test('Attendance Rule shows legacy columns after search and still lets users edit thresholds', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/attendance/rules');
  const filter = page.getByRole('form', { name: 'Attendance Rule filters', exact: true });
  const table = page.getByRole('table', { name: 'Attendance Rule', exact: true });
  await expect(table).toHaveCount(0);
  await page.getByRole('button', { name: 'Add rule', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add attendance rule' });
  await add.getByRole('combobox', { name: 'Shift Code', exact: true }).fill('Day');
  await page.getByRole('option', { name: 'Day · Day', exact: true }).click();
  await expect(add.getByText('Arrival Time', { exact: true })).toBeVisible();
  await add.getByLabel('Late Arrival After', { exact: true }).fill('09:10');
  await add.getByRole('button', { name: 'Save rule', exact: true }).click();
  await expect(add).toHaveCount(0);
  await expect(table).toHaveCount(0);

  await filter.getByRole('searchbox', { name: 'Search term' }).fill('Day');
  await filter.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(table.getByRole('columnheader')).toHaveText([
    'Shift Code', 'Shift Description', 'Late Arrival After', 'Early Departure Before', 'Half Day Absent After',
    'Half Day Absent Before', 'Full Day Absent After', 'Full Day Absent Before', 'Created Date', 'Updated Date', '',
  ]);
  await expect(table.getByRole('cell', { name: '09:10', exact: true })).toBeVisible();
  await table.getByRole('button', { name: 'Edit', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit attendance rule' });
  await expect(edit.getByLabel('Late Arrival After', { exact: true })).toHaveValue('09:10');
  await edit.getByLabel('Late Arrival After', { exact: true }).fill('09:15');
  await edit.getByRole('button', { name: 'Save rule', exact: true }).click();
  await expect(table.getByRole('cell', { name: '09:15', exact: true })).toBeVisible();
  await filter.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(table).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
