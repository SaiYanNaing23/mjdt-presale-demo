import { expect, test } from '@playwright/test';

test('Organization currency and monthly exchange rates preserve related records on a failed batch delete', async ({ page }) => {
  await page.goto('/#/organization/currencies');
  const entry = page.getByRole('region', { name: 'Currency entry', exact: true });
  const register = page.getByRole('region', { name: 'Currency register', exact: true });
  const code = entry.getByRole('textbox', { name: 'Currency code', exact: true });
  const description = entry.getByRole('textbox', { name: 'Currency description', exact: true });
  for (const [currencyCode, currencyDescription] of [['USD-NOTE', 'US dollar note'], ['SGD', 'Singapore dollar']]) {
    await code.fill(currencyCode);
    await description.fill(currencyDescription);
    await entry.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(register.getByRole('cell', { name: currencyCode, exact: true })).toBeVisible();
  }
  await register.getByRole('button', { name: 'Edit currency USD-NOTE', exact: true }).click();
  await description.fill('Discard this edit');
  await entry.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(description).toHaveValue('US dollar note');
  await description.fill('US dollar cash note');
  await entry.getByRole('button', { name: 'Update', exact: true }).click();
  await expect(register.getByRole('cell', { name: 'US dollar cash note', exact: true })).toBeVisible();

  await page.goto('/#/organization/exchange-rates');
  const rate = page.getByRole('spinbutton', { name: 'USD-NOTE exchange rate for 2026-01', exact: true });
  const saveRates = page.getByRole('button', { name: 'Save exchange rates', exact: true });
  await rate.fill('0.0008');
  await saveRates.click();
  await expect(saveRates).toBeDisabled();
  await page.reload();
  await expect(rate).toHaveValue('0.0008');

  await page.goto('/#/organization/currencies');
  await register.getByRole('button', { name: 'Filter', exact: true }).click();
  await register.getByRole('radio', { name: 'Contains', exact: true }).check();
  const field = register.getByRole('combobox', { name: 'Filter field', exact: true });
  await field.click();
  await field.fill('description');
  await page.getByRole('option', { name: 'Currency description', exact: true }).click();
  await register.getByRole('textbox', { name: 'Filter value', exact: true }).fill('dollar');
  await register.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(register.getByRole('cell', { name: 'MMK', exact: true })).toHaveCount(0);

  await register.getByRole('checkbox', { name: 'Select currencies on this page', exact: true }).check();
  const remove = page.getByRole('dialog', { name: 'Delete currencies', exact: true });
  await register.getByRole('button', { name: 'Delete selected (2)', exact: true }).click();
  await remove.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(remove.getByRole('alert')).toHaveText('Remove the exchange rates using this currency first.');
  await remove.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(register.getByRole('cell', { name: 'SGD', exact: true })).toBeVisible();
  await expect(register.getByRole('cell', { name: 'USD-NOTE', exact: true })).toBeVisible();

  await page.goto('/#/organization/exchange-rates');
  await rate.fill('');
  await saveRates.click();
  await expect(saveRates).toBeDisabled();
  await page.goto('/#/organization/currencies');
  await register.getByRole('checkbox', { name: 'Select USD-NOTE', exact: true }).check();
  await register.getByRole('checkbox', { name: 'Select SGD', exact: true }).check();
  await register.getByRole('button', { name: 'Delete selected (2)', exact: true }).click();
  await remove.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(remove).toBeHidden();
  await page.reload();
  await expect(register.getByRole('cell', { name: 'MMK', exact: true })).toBeVisible();
  await expect(register.getByRole('cell', { name: 'SGD', exact: true })).toHaveCount(0);
  await expect(register.getByRole('cell', { name: 'USD-NOTE', exact: true })).toHaveCount(0);
});

test('Organization Year End processes and undoes the selected financial year independently', async ({ page }) => {
  await page.goto('/#/organization/year-end');
  const process = page.getByRole('button', { name: 'Process', exact: true });
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  const year = page.getByRole('combobox', { name: 'Financial year', exact: true });
  const calendar = page.getByRole('dialog', { name: 'Financial year', exact: true });
  const firstPeriod = /1 Apr 2025.*31 Mar 2026/;
  const secondPeriod = /1 Apr 2026.*31 Mar 2027/;
  await expect(process).toBeDisabled();
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(25);

  await page.getByRole('button', { name: 'Set financial year', exact: true }).click();
  await calendar.getByLabel('Start date', { exact: true }).fill('2025-04-01');
  await calendar.getByLabel('End date', { exact: true }).fill('2026-03-31');
  await calendar.getByRole('button', { name: 'Save financial year', exact: true }).click();
  await expect(year).toHaveValue(firstPeriod);
  await process.click();
  await expect(undo).toBeVisible();
  await page.reload();
  await expect(undo).toBeVisible();

  await page.getByRole('button', { name: 'Edit financial year', exact: true }).click();
  await calendar.getByLabel('Start date', { exact: true }).fill('2026-04-01');
  await calendar.getByLabel('End date', { exact: true }).fill('2027-03-31');
  await calendar.getByRole('button', { name: 'Save financial year', exact: true }).click();
  await expect(year).toHaveValue(secondPeriod);
  await expect(process).toBeVisible();

  await year.click();
  await year.fill('2025');
  await page.getByRole('option', { name: firstPeriod }).click();
  await undo.click();
  await expect(process).toBeVisible();
  await expect(year).toHaveValue(firstPeriod);
  await page.reload();
  await expect(year).toHaveValue(secondPeriod);
  await year.click();
  await year.fill('2025');
  await page.getByRole('option', { name: firstPeriod }).click();
  await expect(process).toBeEnabled();
});
