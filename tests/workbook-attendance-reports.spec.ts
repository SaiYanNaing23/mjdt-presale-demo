import { expect, test } from '@playwright/test';

for (const { path, title, heading } of [
  { path: 'attendance/reports?report=late-staff', title: 'Late Staff Listing By Month', heading: 'Late Min' },
  { path: 'attendance/reports?report=missing-punch', title: 'Missing Punch Report', heading: 'Missing Punch' },
  { path: 'attendance/reports?report=early-out', title: 'Early Out Report', heading: 'Early Min' },
  { path: 'leave/reports?report=monthly-leave', title: 'Monthly Leave Report', heading: 'No Of Day' },
  { path: 'overtime/reports?report=overtime-plan', title: 'Overtime Plan Report', heading: 'Planned Hours' },
  { path: 'overtime/reports?report=overtime-detail', title: 'Overtime Detail Report', heading: 'Actual Hours' },
]) {
  test(`${title} previews the rows for the selected workbook filters`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#/' + path);
    await expect(page.getByRole('heading', { name: title, exact: true, level: 1 })).toBeVisible();
    const table = page.getByRole('region', { name: title, exact: true }).getByRole('table');
    await expect(table).toHaveCount(0);
    await page.getByRole('button', { name: 'Use sample filters', exact: true }).click();
    await expect(table).toHaveCount(0);
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await expect(table.getByRole('columnheader', { name: heading, exact: true })).toBeVisible();
    await expect(table.locator('tbody tr').first()).toBeVisible();
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    for (const format of ['Excel', 'PDF', 'Word']) {
      await expect(page.getByRole('menuitem', { name: format, exact: true })).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
}
