import { expect, test } from '@playwright/test';

test('Leave Type uses legacy setup fields and displays the listing only after Search', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/settings/leave');
  const table = page.getByRole('table', { name: 'Leave types', exact: true });
  const filters = page.getByRole('form', { name: 'Filter records', exact: true });
  const search = filters.getByRole('button', { name: 'Search', exact: true });
  await expect(table).toHaveCount(0);
  await search.click();
  await expect(table.getByRole('columnheader')).toHaveText([
    'Leave Type Code', 'Leave Type Description', 'Max Days Per Budget Year', 'Entitle Status', 'Entitle Month(s)',
    'Entitle Day(s)', 'Deduct Day(s)', 'Is Half Status?', 'Gender', 'Not Exceed', 'Is Carry to Next Year?',
    'Is Pay Leave', 'Created Date', 'Updated Date', 'Actions',
  ]);
  await expect(table.getByRole('row', { name: /Compensatory \(Matrix\) Leave/ })).toBeVisible();
  await expect(table.getByRole('row', { name: /Annual Leave.*26\/09\/2012/ })).toBeVisible();
  await filters.getByRole('combobox', { name: 'Filter by', exact: true }).fill('Created Date');
  await filters.getByRole('option', { name: 'Created Date', exact: true }).click();
  await expect(table).toHaveCount(0);
  await filters.getByLabel('Created Date', { exact: true }).fill('2012-09-26');
  await search.click();
  await expect(table.getByRole('row')).toHaveCount(3);
  await filters.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(table).toHaveCount(0);

  await page.getByRole('button', { name: 'Add leave type', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add leave type', exact: true });
  await add.getByLabel('Leave Type Code', { exact: true }).fill('DEMO-FAMILY');
  await add.getByLabel('Leave Type Description', { exact: true }).fill('Demo family leave');
  await add.getByRole('spinbutton', { name: 'Max Allow Day(s)', exact: true }).fill('5');
  await add.getByLabel('Entitle Month(s)', { exact: true }).fill('3');
  await add.getByLabel('Entitle Day(s)', { exact: true }).fill('4');
  await add.getByRole('radio', { name: 'No', exact: true }).check();
  await expect(add.getByLabel('Entitle Month(s)', { exact: true })).toBeDisabled();
  await expect(add.getByLabel('Entitle Day(s)', { exact: true })).toHaveValue('');
  await add.getByLabel('Deduct Day(s)', { exact: true }).fill('1');
  await add.getByRole('checkbox', { name: 'Is Half Status?', exact: true }).uncheck();
  const gender = add.getByRole('combobox', { name: 'Gender Allowance', exact: true });
  await gender.click();
  await gender.fill('F');
  await add.getByRole('option', { name: 'F', exact: true }).click();
  await add.getByRole('spinbutton', { name: 'Not Exceed', exact: true }).fill('2');
  await add.getByRole('checkbox', { name: 'Is Pay Leave', exact: true }).check();
  await add.getByRole('button', { name: 'Save leave type', exact: true }).click();
  await expect(add).toBeHidden();
  await page.reload();

  await filters.getByRole('searchbox').fill('DEMO-FAMILY');
  await expect(table).toHaveCount(0);
  await search.click();
  const row = table.getByRole('row', { name: /DEMO-FAMILY/ });
  const cells = row.getByRole('cell');
  expect((await cells.allTextContents()).slice(0, 12)).toEqual([
    'DEMO-FAMILY', 'Demo family leave', '5', 'N', '0', '0', '1', 'N', 'F', '2', 'N', 'Y',
  ]);
  await expect(cells.nth(12)).toHaveText(/\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2} [AP]M/);
  const created = await cells.nth(12).textContent();
  await expect(cells.nth(13)).toHaveText('Not recorded');
  await row.getByRole('button', { name: 'Edit leave type: Demo family leave', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit leave type', exact: true });
  await edit.getByRole('spinbutton', { name: 'Not Exceed', exact: true }).fill('3');
  await edit.getByRole('button', { name: 'Save leave type', exact: true }).click();
  await expect(edit).toBeHidden();
  await expect(cells.nth(9)).toHaveText('3');
  await expect(cells.nth(12)).toHaveText(created!);
  await expect(cells.nth(13)).toHaveText(/\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2} [AP]M/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
