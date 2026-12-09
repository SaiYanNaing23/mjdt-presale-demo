import { readFile } from 'node:fs/promises';
import { expect, test, type Locator } from '@playwright/test';

async function choose(form: Locator, field: string, name: string) {
  const input = form.getByRole('combobox', { name: field, exact: true });
  await input.fill(name);
  await form.getByRole('option', { name: new RegExp(name, 'i') }).click();
}

test('presale leave registers reveal populated sample cells after selecting their sample date', async ({ page }) => {
  await page.goto('/#/settings/leave');
  const types = page.getByRole('table', { name: 'Leave types', exact: true });
  await expect(types).toHaveCount(0);
  await page.getByRole('button', { name: 'Use sample filters', exact: true }).click();
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const casual = types.getByRole('row', { name: /Casual Leave/ });
  await expect(casual).toContainText('26/09/2012');
  await expect(casual).toContainText('01/04/2022');
  await expect(casual.getByRole('cell', { name: /^[—–-]$/ })).toHaveCount(0);

  await page.goto('/#/leave');
  const requests = page.getByRole('table', { name: 'Leave Request Listing', exact: true });
  const alex = requests.getByRole('row', { name: /Alex Morgan/ });
  await expect(alex).toContainText('Day');
  await expect(alex.getByRole('button', { name: 'Download certificate for LR-0101', exact: true })).toBeVisible();
  await expect(alex.getByRole('cell', { name: /^[—–-]$/ })).toHaveCount(0);
});

test('Leave Request Listing displays the legacy columns and preserves the certificate when edited', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date('2026-12-01T04:31:00Z'));
  await page.goto('/#/leave');
  const table = page.getByRole('table', { name: 'Leave Request Listing', exact: true });
  await expect(table.getByRole('columnheader')).toHaveText([
    'Staff No', 'Staff Name', 'Position', 'Leave Type', 'Shift', 'From Date', 'To Date', 'Half Or Full', 'No Of Day',
    'Reason', 'Certify letter attachment', 'Created Date', 'Updated Date', 'Actions',
  ]);

  await page.getByRole('button', { name: 'Request leave', exact: true }).click();
  const request = page.getByRole('dialog', { name: 'Request time off', exact: true });
  await choose(request, 'Employee', 'Alex Morgan');
  await choose(request, 'Handover person', 'Sarah Chen');
  await request.getByLabel('From date', { exact: true }).fill('2026-12-10');
  await request.getByLabel('To date', { exact: true }).fill('2026-12-11');
  const originalReason = 'Scheduled leave with certificate.';
  await request.getByLabel('Reason & handover notes', { exact: true }).fill(originalReason);
  const bytes = Buffer.from('%PDF-1.7\nDemo leave certificate\n%%EOF');
  await request.getByLabel('Certify letter attachment', { exact: true }).setInputFiles({
    name: 'leave-certificate.pdf', mimeType: 'application/pdf', buffer: bytes,
  });
  await request.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(request).toBeHidden();

  const createdRow = table.getByRole('row').filter({ hasText: originalReason });
  await expect(createdRow.getByRole('cell', { name: 'EMP-0248', exact: true })).toBeVisible();
  await expect(createdRow).toContainText('HR Executive');
  await expect(createdRow.getByRole('cell', { name: 'Full', exact: true })).toBeVisible();
  await expect(createdRow.getByRole('cell', { name: '2.00', exact: true })).toBeVisible();
  await expect(createdRow.getByRole('cell', { name: '10/12/2026', exact: true })).toBeVisible();
  await expect(createdRow.getByRole('cell', { name: '11/12/2026', exact: true })).toBeVisible();
  const createdAt = '01/12/2026 11:01:00 AM';
  await expect(createdRow.getByRole('cell', { name: createdAt, exact: true })).toBeVisible();
  await expect(createdRow.getByRole('cell').nth(12)).toHaveText('Unchanged');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.clock.setFixedTime(new Date('2026-12-01T04:40:00Z'));
  await createdRow.getByRole('button', { name: /^Edit LR-/ }).click();
  const edit = page.getByRole('dialog', { name: 'Edit leave request', exact: true });
  const reason = edit.getByRole('textbox', { name: 'Reason & handover notes', exact: true });
  await expect(reason).toHaveValue(originalReason);
  await reason.fill('Updated certificate-backed request.');
  await edit.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(edit).toBeHidden();

  await page.reload();
  const updatedRow = table.getByRole('row').filter({ hasText: 'Updated certificate-backed request.' });
  await expect(updatedRow.getByRole('cell', { name: createdAt, exact: true })).toBeVisible();
  await expect(updatedRow.getByRole('cell', { name: '01/12/2026 11:10:00 AM', exact: true })).toBeVisible();
  const nextDownload = page.waitForEvent('download');
  await updatedRow.getByRole('button', { name: /^Download certificate for LR-/ }).click();
  const download = await nextDownload;
  expect(download.suggestedFilename()).toBe('leave-certificate.pdf');
  expect(await readFile((await download.path())!)).toEqual(bytes);

  await updatedRow.getByRole('button', { name: /^Approve LR-/ }).click();
  await page.getByRole('button', { name: /^Approved\b/ }).click();
  await expect(updatedRow.getByText('Approved', { exact: true })).toBeVisible();
  await expect(updatedRow.getByRole('button', { name: /^Edit LR-/ })).toHaveCount(0);
});
