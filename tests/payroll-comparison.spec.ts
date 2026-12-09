import { expect, test } from '@playwright/test';

test('compares the published payroll of selected financial years by department', async ({ page }) => {
  await page.goto('/#/payroll/reports/financial-year-comparison');
  await expect(page.getByRole('heading', { name: 'Payroll Report Comparison By Financial Year', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Payroll report preview' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Use sample filters', exact: true }).click();
  const selected = page.getByRole('group', { name: 'Financial years' });
  await expect(selected.getByRole('checkbox', { name: /01\/04\/2025/ })).toBeChecked();
  await expect(selected.getByRole('checkbox', { name: /01\/04\/2026/ })).toBeChecked();
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const preview = page.getByRole('region', { name: 'Payroll report preview' });
  await expect(preview.getByRole('columnheader')).toHaveText(['Department', 'Financial Year', 'Currency', 'Basic Pay', 'Actual Pay', 'Net Pay']);
  await expect(preview.getByRole('row', { name: /HR Team.*01\/04\/2025.*MMK/ })).toBeVisible();
  await expect(preview.getByRole('row', { name: /HR Team.*01\/04\/2026.*MMK/ })).toBeVisible();
  await expect(preview.getByText('Net Pay (MMK)', { exact: true })).toBeVisible();
  const download = page.waitForEvent('download');
  await preview.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Excel', exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/^payroll-financial-year-comparison.*\.xlsx$/);

  await selected.getByRole('checkbox', { name: /01\/04\/2025/ }).uncheck();
  await expect(preview).toHaveCount(0);
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.getByRole('row', { name: /HR Team.*01\/04\/2025.*MMK/ })).toHaveCount(0);
  await expect(preview.getByRole('row', { name: /HR Team.*01\/04\/2026.*MMK/ })).toBeVisible();
});
