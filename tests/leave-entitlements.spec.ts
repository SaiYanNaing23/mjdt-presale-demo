import { expect, test, type Locator } from '@playwright/test';

async function choose(scope: Locator, label: string, query: string, result: string | RegExp = query) {
  await scope.getByRole('combobox', { name: label, exact: true }).fill(query);
  await scope.getByRole('option', { name: result, exact: typeof result === 'string' }).click();
}

test('Leave Balance Listing filters, edits, and deletes entitlement records on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/leave/entitlements');
  const main = page.getByRole('main');
  const listing = main.getByRole('table', { name: 'Leave Balance Listing' });
  await expect(main.getByRole('heading', { name: 'Leave Balance Listing', exact: true })).toBeVisible();
  const headers = await listing.getByRole('columnheader').allTextContents();
  expect(headers.slice(1, -1)).toEqual(['Staff No', 'Staff Name', 'Department', 'Position', 'Leave Type',
    'Entitle Start Date', 'Entitle End Date', 'Created Date', 'Updated Date']);
  const daniel = listing.getByRole('row', { name: /Daniel Lee/ });
  await expect(daniel).toContainText('01/04/2026');
  await expect(daniel).toContainText('31/03/2026 03:44:00 PM');

  await main.getByRole('button', { name: 'Filter', exact: true }).click();
  const filters = main.getByRole('form', { name: 'Filter leave entitlements' });
  await choose(filters, 'Filter by', 'Staff Name');
  await choose(filters, 'Match', 'Contains');
  await filters.getByRole('searchbox', { name: 'Search text' }).fill('daniel');
  await filters.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(listing.locator('tbody tr')).toHaveCount(1);
  await expect(daniel).toBeVisible();
  await filters.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(listing.locator('tbody tr')).toHaveCount(3);
  await choose(filters, 'Filter by', 'Created Date');
  await filters.getByLabel('Created Date', { exact: true }).fill('2026-03-30');
  await filters.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(main.getByText('No leave entitlements found')).toBeVisible();
  await filters.getByLabel('Created Date', { exact: true }).fill('2026-03-31');
  await filters.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(listing.locator('tbody tr')).toHaveCount(3);
  await filters.getByRole('button', { name: 'Clear', exact: true }).click();

  const add = main.getByRole('button', { name: 'Add entitlement', exact: true });
  await add.click();
  const form = page.getByRole('dialog', { name: 'Add leave entitlement' });
  await choose(form, 'Staff No', 'Alex Morgan', /Alex Morgan.*EMP-0248/);
  await expect(form.getByText('HR Team', { exact: true })).toBeVisible();
  await choose(form, 'Leave Type', 'Annual leave', /Annual leave/i);
  const days = form.getByRole('spinbutton', { name: 'Entitle Day(s)' });
  await expect(days).not.toHaveValue('');
  await days.fill('7.5');
  await form.getByLabel('Entitle Start Date', { exact: true }).fill('2026-04-01');
  await form.getByLabel('Entitle End Date', { exact: true }).fill('2027-03-31');
  await form.getByRole('button', { name: 'Save entitlement' }).click();
  await expect(form).toHaveCount(0);

  const alex = listing.getByRole('row', { name: /Alex Morgan/ });
  await expect(alex).toContainText('31/03/2027');
  const edit = alex.getByRole('button', { name: /Edit .* entitlement for Alex Morgan/ });
  await edit.click();
  const editor = page.getByRole('dialog', { name: 'Edit leave entitlement' });
  await expect(editor.getByText('EMP-0248', { exact: true })).toBeVisible();
  await expect(editor.getByRole('combobox', { name: 'Staff No' })).toHaveCount(0);
  const editedDays = editor.getByRole('spinbutton', { name: 'Entitle Day(s)' });
  await expect(editedDays).toHaveValue('7.5');
  await editedDays.fill('8.5');
  await editor.getByLabel('Entitle End Date', { exact: true }).fill('2027-03-30');
  await editor.getByRole('button', { name: 'Update entitlement' }).click();
  await expect(editor).toHaveCount(0);
  await expect(alex).toContainText('30/03/2027');
  await expect(alex.getByRole('cell').nth(9)).toHaveText(/\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2} (AM|PM)/);

  await page.reload();
  await edit.click();
  await expect(editedDays).toHaveValue('8.5');
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await alex.getByRole('checkbox').check();
  await daniel.getByRole('checkbox').check();
  await main.getByRole('button', { name: 'Delete selected (2)', exact: true }).click();
  await page.getByRole('dialog', { name: 'Delete leave entitlements' }).getByRole('button', { name: 'Delete entitlements', exact: true }).click();
  await expect(alex).toHaveCount(0);
  await expect(daniel).toHaveCount(0);
  await expect(listing.locator('tbody tr')).toHaveCount(2);
});
