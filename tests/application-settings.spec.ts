import { expect, test, type Locator } from '@playwright/test';

const listingPath = '/#/settings/system-admin/application-settings';
const listingTitle = 'Application Setting Listing';
const entryTitle = 'Application Setting Entry';

function action(main: Locator, name: string) {
  return main.getByRole('button', { name, exact: true }).or(main.getByRole('link', { name, exact: true }));
}

async function openFilter(main: Locator) {
  const filter = main.getByRole('button', { name: 'Filter', exact: true });
  if (await filter.getAttribute('aria-expanded') !== 'true') await filter.click();
  await expect(filter).toHaveAttribute('aria-expanded', 'true');
  return filter;
}

async function searchSettings(main: Locator, value: string) {
  await main.getByLabel('Search text', { exact: true }).fill(value);
  await main.getByRole('button', { name: 'Search', exact: true }).click();
}

test('Application Setting Listing filters key names and values and resets pagination', async ({ page }) => {
  await page.goto(listingPath);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: listingTitle, exact: true })).toBeVisible();
  const table = main.getByRole('table', { name: 'Application settings', exact: true });
  const rows = table.locator('tbody').getByRole('row');
  await expect(rows).toHaveCount(10);
  const first = rows.first();
  const seedKey = (await first.getByRole('cell').nth(0).innerText()).trim();
  const seedValue = (await first.getByRole('cell').nth(1).innerText()).trim();
  await expect(first.getByRole('cell').nth(2)).toHaveText('19-10-2017');

  const pagination = main.getByRole('group', { name: 'Pagination', exact: true });
  const firstPage = pagination.getByRole('button', { name: 'Page 1', exact: true });
  const secondPage = pagination.getByRole('button', { name: 'Page 2', exact: true });
  await secondPage.click();
  await expect(secondPage).toHaveAttribute('aria-current', 'page');
  await expect(table.getByRole('row', { name: new RegExp(seedKey) })).toHaveCount(0);

  const filter = await openFilter(main);
  await expect(main.getByRole('radio', { name: 'Full Text', exact: true })).toBeChecked();
  await searchSettings(main, seedKey.slice(0, -2));
  await expect(main.getByText(/No (application )?settings found/i)).toBeVisible();

  await main.getByRole('radio', { name: 'Contains', exact: true }).check();
  await searchSettings(main, seedKey.slice(0, -2));
  await expect(rows.first().getByRole('cell').nth(0)).toHaveText(seedKey);

  await main.getByRole('radio', { name: 'Full Text', exact: true }).check();
  const field = main.getByRole('combobox', { name: 'Search field', exact: true });
  await field.click();
  await field.fill('Key Value');
  await main.getByRole('option', { name: /^Key Value$/i }).click();
  await searchSettings(main, seedValue);
  await expect(table.getByRole('cell', { name: seedKey, exact: true })).toBeVisible();

  await field.click();
  await field.fill('Created Date');
  await main.getByRole('option', { name: /^Created Date$/i }).click();
  await searchSettings(main, '19-10-2017');
  await expect(table.getByRole('cell', { name: seedKey, exact: true })).toBeVisible();

  await main.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(rows).toHaveCount(10);
  await expect(firstPage).toHaveAttribute('aria-current', 'page');
  await filter.click();
  await expect(filter).toHaveAttribute('aria-expanded', 'false');
  await expect(main.getByLabel('Search text', { exact: true })).toBeHidden();

  const keyColumn = table.getByRole('columnheader', { name: 'Key Name', exact: true });
  await expect(keyColumn).toHaveAttribute('aria-sort', 'ascending');
  await secondPage.click();
  await keyColumn.getByRole('button').click();
  await expect(firstPage).toHaveAttribute('aria-current', 'page');
  await expect(keyColumn).toHaveAttribute('aria-sort', 'descending');
  await expect(first.getByRole('cell').nth(0)).not.toHaveText(seedKey);
});

test('Application Setting Entry handles both save actions, cancellation, and reload on mobile', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(listingPath);
  const main = page.getByRole('main');
  const heading = (name: string) => page.getByRole('heading', { name, exact: true });
  const keyName = page.getByRole('textbox', { name: /^Key Name$/i });
  const keyValue = page.getByRole('textbox', { name: /^Key Value$/i });
  const saveAndAdd = page.getByRole('button', { name: 'Save & Add Another', exact: true });
  const saveAndView = page.getByRole('button', { name: 'Save & View List', exact: true });
  const firstKey = 'AA_DemoPayrollMode';
  const secondKey = 'AB_DemoPayrollPeriod';

  await action(main, 'Add').click();
  await expect(heading(entryTitle)).toBeVisible();
  await keyName.fill(firstKey);
  await keyValue.fill('Monthly demo');
  await saveAndAdd.click();
  await expect(heading(entryTitle)).toBeVisible();
  await expect(keyName).toBeEmpty();
  await expect(keyValue).toBeEmpty();
  await keyName.fill(secondKey);
  await keyValue.fill('End of month');
  await saveAndView.click();
  await expect(heading(listingTitle)).toBeVisible();

  await action(main, 'Add').click();
  await keyName.fill(firstKey.toLowerCase());
  await keyValue.fill('Duplicate demo');
  await saveAndView.click();
  await expect(main.getByRole('alert')).toHaveText('This key name already exists.');
  await expect(keyValue).toHaveValue('Duplicate demo');
  await keyName.fill('AC_CancelledPayrollSetting');
  await keyValue.fill('Unsaved demo');
  await action(page.getByRole('main'), 'Cancel').click();
  await expect(heading(listingTitle)).toBeVisible();

  await page.reload();
  await openFilter(main);
  await searchSettings(main, firstKey);
  const row = main.getByRole('row', { name: /AA_DemoPayrollMode/ });
  await expect(row.getByRole('cell').nth(1)).toHaveText('Monthly demo');
  await expect(row.getByRole('cell').nth(2)).toHaveText(/^\d{2}-\d{2}-\d{4}$/);
  await searchSettings(main, secondKey);
  await expect(main.getByRole('row', { name: /AB_DemoPayrollPeriod/ })).toContainText('End of month');
  await searchSettings(main, 'AC_CancelledPayrollSetting');
  await expect(main.getByText(/No (application )?settings found/i)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('Application Setting Entry masks demo encrypted values and records the last update', async ({ page }) => {
  await page.goto(listingPath);
  const main = page.getByRole('main');
  const name = 'AA_DemoEncryptedSetting';
  const enteredValue = 'Fictional value for masking verification';
  const keyName = main.getByRole('textbox', { name: /^Key Name$/i });
  const keyValue = main.getByRole('textbox', { name: /^Key Value$/i });
  const encrypt = main.getByRole('checkbox', { name: 'Encrypt', exact: true });
  const row = main.getByRole('row', { name: new RegExp(name) });

  await action(main, 'Add').click();
  await keyName.fill(name);
  await keyValue.fill(enteredValue);
  await encrypt.click();
  await expect(encrypt).toBeChecked();
  await main.getByRole('button', { name: 'Save & View List', exact: true }).click();
  await expect(row.getByRole('cell').nth(1)).toHaveText('Masked');
  const createdDate = await row.getByRole('cell').nth(2).innerText();
  expect(createdDate).toMatch(/^\d{2}-\d{2}-\d{4}$/);
  await expect(row.getByRole('cell').nth(3)).toBeEmpty();

  await page.reload();
  await expect(row.getByRole('cell').nth(1)).toHaveText('Masked');
  expect(await page.evaluate(value => localStorage.getItem('people-hr-dashboard-v1')?.includes(value), enteredValue)).toBe(false);
  await row.getByRole('link', { name, exact: true }).click();
  await expect(keyName).toHaveValue(name);
  await expect(keyName).toHaveJSProperty('readOnly', true);
  await expect(keyValue).toBeEmpty();
  await expect(encrypt).toBeChecked();
  await encrypt.click();
  await keyValue.fill('Fictional replacement value');
  await main.getByRole('button', { name: 'Update', exact: true }).click();
  await expect(row.getByRole('cell').nth(1)).toHaveText('Fictional replacement value');
  await expect(row.getByRole('cell').nth(2)).toHaveText(createdDate);
  await expect(row.getByRole('cell').nth(3)).toHaveText(/^\d{2}-\d{2}-\d{4}$/);
});
