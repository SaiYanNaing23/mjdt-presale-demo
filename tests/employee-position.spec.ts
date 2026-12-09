import { expect, test } from '@playwright/test';

test('older demo positions recover pay and dates after reopening the workspace', async ({ page }) => {
  const key = 'people-hr-dashboard-v1';
  await page.goto('/#/employees/code-setup/position');
  await page.waitForFunction(key => !!localStorage.getItem(key), key);
  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key)!);
    saved.employeeCodeDetailsVersion = 2;
    saved.employeeCodeRecords.position = [
      { id: 'position:accountant', code: 'POS-001', name: 'Accountant' },
      { id: 'position:admin assistant', code: 'POS-002', name: 'Admin Assistant',
        updatedAt: '2026-11-20T11:30:00+06:30' },
      { id: 'position:finance manager', code: 'POS-006', name: 'Finance Manager', basicPay: 2_000_000,
        allowIncrement: false, createdAt: '2026-11-01T09:00:00+06:30', updatedAt: '2026-11-20T11:30:00+06:30' },
      { id: 'position:office coordinator', code: 'POS-015', name: 'Office Coordinator' },
      { id: 'custom-position', code: 'CUSTOM', name: 'Custom Reviewer', basicPay: 987_654, allowIncrement: false },
    ];
    localStorage.setItem(key, JSON.stringify(saved));
  }, key);
  await page.reload();

  const table = page.getByRole('table', { name: 'Position catalog' });
  for (const [code, pay, finalPay, level] of [
    ['POS-001', '800,000', '900,000', 'E1'],
    ['POS-002', '600,000', '700,000', 'E1'],
    ['POS-015', '750,000', '850,000', 'S9'],
  ]) {
    await expect(table.getByRole('row', { name: new RegExp(code) }).getByRole('cell')).toHaveText([
      code, /.+/, pay, finalPay, '25,000', '12', '4', level,
      '01/10/2026 09:00:00 AM', /^\d{2}\/11\/2026 /, 'EditRemove',
    ]);
  }
  await expect(table.getByRole('row', { name: /POS-002/ })).toContainText('20/11/2026 11:30:00 AM');
  await expect(table.getByRole('row', { name: /POS-006/ })).toContainText('2,000,000');
  await expect(table.getByRole('row', { name: /CUSTOM/ })).toContainText('987,654');
  await page.reload();
  await expect(table.getByRole('row', { name: /POS-001/ })).toContainText('900,000');
  await expect(table.getByRole('row', { name: /POS-006/ }).getByText('No increments', { exact: true })).toHaveCount(2);
});

test('position setup validates and calculates legacy pay increments', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/employees/code-setup/position');
  await page.getByRole('button', { name: 'Add position', exact: true }).click();
  const entry = page.getByRole('dialog', { name: 'Add position', exact: true });
  await entry.getByRole('textbox', { name: 'Position code', exact: true }).fill('QA-SCHEDULE');
  await entry.getByRole('textbox', { name: 'Position description', exact: true }).fill('Senior Office Coordinator');
  await entry.getByRole('spinbutton', { name: 'Basic pay (MMK)', exact: true }).fill('950000.10');
  const incrementToggle = entry.getByRole('checkbox', { name: 'Allow increment', exact: true });
  const incrementAmount = entry.getByRole('spinbutton', { name: 'Increment amount (MMK)', exact: true });
  await expect(incrementAmount).toHaveCount(0);
  await incrementToggle.check();
  await incrementAmount.fill('100000.15');
  await entry.getByRole('spinbutton', { name: 'Period interval (months)', exact: true }).fill('12');
  const finalPay = entry.getByRole('spinbutton', { name: 'Final pay (MMK)', exact: true });
  await finalPay.fill('950000.10');
  const save = entry.getByRole('button', { name: 'Save position', exact: true });
  await save.click();
  await expect(entry.getByRole('alert')).toHaveText('Enter a final pay greater than basic pay.');
  await finalPay.fill('1250000.55');
  await expect(entry.getByLabel('Increment times', { exact: true })).toHaveText('3');
  await save.click();
  await expect(entry).toBeHidden();

  await page.reload();
  await page.getByRole('textbox', { name: 'Search position', exact: true }).fill('QA-SCHEDULE');
  const row = page.getByRole('row', { name: /QA-SCHEDULE/ });
  await expect(row).toContainText('100,000.15');
  await row.getByRole('button', { name: 'Edit position: Senior Office Coordinator', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit position', exact: true });
  await expect(edit.getByLabel('Increment times', { exact: true })).toHaveText('3');
  await edit.getByRole('checkbox', { name: 'Allow increment', exact: true }).uncheck();
  await expect(edit.getByRole('spinbutton', { name: 'Increment amount (MMK)', exact: true })).toHaveCount(0);
  await edit.getByRole('button', { name: 'Save position', exact: true }).click();
  await expect(edit).toBeHidden();
  await expect(row).not.toContainText('100,000.15');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
