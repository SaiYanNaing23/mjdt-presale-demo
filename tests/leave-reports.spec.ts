import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { readSheet } from 'read-excel-file/node';

async function choose(page: Page, filters: Locator, label: string, query: string, option: string | RegExp = query) {
  const control = filters.getByRole('combobox', { name: label, exact: true });
  await control.click();
  await control.fill(query);
  await page.getByRole('option', { name: option, exact: typeof option === 'string' }).click();
}

const reportQuery = '/#/leave/reports?report=';
const legacyDepartmentColumns = ['Staff No', 'Staff Name', 'Position', 'Is Approve', 'From Date', 'To Date', 'No Of Day'];

test('Leave by Department previews scoped overlapping requests and exports the branded report in all three formats', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${reportQuery}leave-by-department`);
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.organizationGroups.push(
      { id: 'harbor-company', kind: 'company', name: 'Harbor', description: 'Harbor Demo Co', serialNumber: '2', profile: { logo: '/ace-app-logo.png' } },
      { id: 'harbor-branch', kind: 'branch', parentId: 'harbor-company', name: 'Harbor Branch', description: 'Harbor Branch' },
    );
    data.organization.find((unit: { name: string }) => unit.name === 'Locator Relation Team').parentId = 'harbor-branch';
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();

  const filters = page.getByRole('form', { name: 'Leave report filters', exact: true });
  const results = page.getByRole('region', { name: 'Leave report preview', exact: true });
  const exportButton = results.getByRole('button', { name: 'Export', exact: true });
  const preview = filters.getByRole('button', { name: 'Preview', exact: true });
  await expect(results).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toHaveCount(0);

  await choose(page, filters, 'Company', 'Harbor Demo Co');
  const department = filters.getByRole('combobox', { name: 'Department', exact: true });
  await department.fill('HR Team');
  await expect(page.getByRole('option', { name: 'HR Team', exact: true })).toHaveCount(0);
  await department.press('Escape');
  await choose(page, filters, 'Department', 'Locator Relation Team');
  await choose(page, filters, 'Leave Type', 'Annual', /Annual leave/i);
  await filters.getByLabel('From Date', { exact: true }).fill('2026-11-19');
  await filters.getByLabel('To Date', { exact: true }).fill('2026-11-19');
  await preview.click();
  await expect(results.getByRole('heading', { name: 'Leave Information By Leave Type', exact: true })).toBeVisible();
  await expect(results.getByText('Harbor Demo Co', { exact: true })).toBeVisible();
  await expect(results.getByRole('img', { name: 'Company logo', exact: true })).toHaveAttribute('src', '/ace-app-logo.png');
  await expect(results.getByRole('columnheader')).toHaveText(legacyDepartmentColumns);
  const row = results.getByRole('row', { name: /James Park/ });
  await expect(row.getByRole('cell', { name: 'A', exact: true })).toBeVisible();
  await expect(row.getByRole('cell', { name: '18/11/2026', exact: true })).toBeVisible();
  await expect(row.getByRole('cell', { name: '19/11/2026', exact: true })).toBeVisible();
  await expect(row.getByRole('cell', { name: /^2(\.00)?$/ })).toBeVisible();
  await expect(results.getByRole('row', { name: /Alex Morgan/ })).toHaveCount(0);

  for (const [format, extension] of [['Excel', '.xlsx'], ['PDF', '.pdf'], ['Word', '.docx']]) {
    await exportButton.click();
    const pending = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: format, exact: true }).click();
    const file = await pending;
    expect(file.suggestedFilename().endsWith(extension)).toBe(true);
    const path = (await file.path())!;
    const bytes = await readFile(path);
    if (format === 'Excel') {
      const cells = (await readSheet(path)).flat();
      expect(cells).toEqual(expect.arrayContaining(['Harbor Demo Co', 'James Park', ...legacyDepartmentColumns]));
      expect(cells).not.toContain('Alex Morgan');
      expect(bytes.includes('xl/media/')).toBe(true);
    } else if (format === 'Word') {
      const entries = unzipSync(bytes);
      expect(entries['word/media/company-logo.png']).toBeDefined();
      const content = strFromU8(entries['word/document.xml']);
      expect(content).toContain('James Park');
      expect(content).toContain('Harbor Demo Co');
      expect(content).not.toContain('Alex Morgan');
    } else {
      const content = bytes.toString('latin1');
      expect(content).toMatch(/^%PDF-/);
      expect(content).toMatch(/\/Subtype\s*\/Image/);
    }
  }

  await filters.getByLabel('To Date', { exact: true }).fill('2026-11-20');
  await expect(results).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toHaveCount(0);
  await preview.click();
  await expect(row).toBeVisible();
  await filters.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(results).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('Other Leave Report tabs use their own filters before previewing records', async ({ page }) => {
  const filters = page.getByRole('form', { name: 'Leave report filters', exact: true });
  const results = page.getByRole('region', { name: 'Leave report preview', exact: true });
  const preview = filters.getByRole('button', { name: 'Preview', exact: true });
  const james = results.getByRole('row', { name: /James Park/ });

  await page.goto('/#/overview');
  const navigation = page.getByRole('navigation', { name: 'Workspace modules', exact: true });
  for (const label of ['Attendance', 'Leave Report']) {
    const group = navigation.getByRole('button', { name: label, exact: true });
    if (await group.getAttribute('aria-expanded') !== 'true') await group.click();
  }
  const sidebarReports = [
    ['Daily Leave Report', 'daily-leave'], ['By Staff No.', 'leave-by-staff'], ['By Department', 'leave-by-department'],
    ['Leave Balance Listing', 'leave-balance'], ['Leave Summary List', 'leave-summary'],
  ];
  for (const [label, id] of sidebarReports) {
    await expect(navigation.getByRole('link', { name: label, exact: true })).toHaveAttribute('href', `#/leave/reports?report=${id}`);
  }
  await navigation.getByRole('link', { name: 'Daily Leave Report', exact: true }).click();
  await expect(results).toHaveCount(0);
  await choose(page, filters, 'Department', 'Locator Relation Team');
  await filters.getByLabel('Date', { exact: true }).fill('2026-11-18');
  await preview.click();
  await expect(james).toBeVisible();
  await expect(results.getByRole('button', { name: 'Export', exact: true })).toBeVisible();

  await choose(page, filters, 'Report', 'Staff', /Staff No/);
  await expect(results).toHaveCount(0);
  await expect(filters.getByRole('combobox', { name: 'Leave Information For', exact: true })).toHaveValue('Active Staff');
  await choose(page, filters, 'From Staff No', 'James Park', /James Park/);
  await choose(page, filters, 'To Staff No', 'James Park', /James Park/);
  await preview.click();
  await expect(james).toBeVisible();
  await expect(results.getByRole('row', { name: /Alex Morgan/ })).toHaveCount(0);

  await page.goto(`${reportQuery}leave-balance`);
  await expect(results).toHaveCount(0);
  await choose(page, filters, 'Department', 'Locator Relation Team');
  await choose(page, filters, 'Leave Type', 'Annual', /Annual leave/i);
  await preview.click();
  await expect(james).toBeVisible();
  await expect(results.getByRole('row', { name: /Alex Morgan/ })).toHaveCount(0);

  await page.goto(`${reportQuery}leave-summary`);
  await expect(results).toHaveCount(0);
  await choose(page, filters, 'Department', 'Locator Relation Team');
  await expect(filters.getByRole('combobox', { name: 'Financial Year', exact: true })).toBeVisible();
  await preview.click();
  await expect(james).toBeVisible();
  await expect(results.getByRole('row', { name: /Alex Morgan/ })).toHaveCount(0);
});
