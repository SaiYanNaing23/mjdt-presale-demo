import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('organization chart entry migrates the old company profile and saves peer companies and branches', async ({ page }) => {
  const legacyName = 'Legacy Primary Ltd';
  const legacyDocument = Buffer.from('%PDF-1.4\nLegacy company profile\n%%EOF\n');
  const peerDocument = Buffer.from('%PDF-1.4\nPeer company profile\n%%EOF\n');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/overview');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  const logos = await page.evaluate(({ legacyName, document }) => {
    function logo(color: string) {
      const canvas = window.document.createElement('canvas');
      canvas.width = 4;
      canvas.height = 2;
      const context = canvas.getContext('2d')!;
      context.fillStyle = color;
      context.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/png');
    }
    const legacy = logo('#176747');
    const peer = logo('#92400e');
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    delete data.organizationGroups;
    data.settings.company = legacyName;
    data.settings.companyProfile = {
      contactAddress: 'Legacy Main Road', email: 'profile@example.test', phone: '+95 1 555 0100', fax: '', logo: legacy,
      aboutCompany: { name: 'legacy-overview.pdf', base64: document },
    };
    localStorage.setItem(key, JSON.stringify(data));
    return { legacy, peer };
  }, { legacyName, document: legacyDocument.toString('base64') });
  await page.reload();
  await page.goto('/#/settings');

  const tree = page.getByRole('region', { name: 'Organization tree', exact: true });
  const entry = page.getByRole('form', { name: 'Organization entry', exact: true });
  const primary = tree.getByRole('button', { name: legacyName, exact: true });
  const peer = tree.getByRole('button', { name: 'Peer-Co', exact: true });
  const branch = tree.getByRole('button', { name: 'Peer Branch', exact: true });
  const department = tree.getByRole('button', { name: 'Peer Services', exact: true });
  const fileInputs = entry.locator('input[type="file"]');
  const ssbNumber = entry.getByLabel('SSB No', { exact: true });
  const fax = entry.getByLabel('Fax', { exact: true });
  const logo = entry.getByRole('img', { name: /^company logo$/i });
  const download = entry.getByRole('button', { name: 'Download About Company', exact: true });
  const save = entry.getByRole('button', { name: 'Save', exact: true });

  await expect(page.getByRole('heading', { name: 'Organization Chart Entry', exact: true })).toBeVisible();
  await primary.click();
  await expect(ssbNumber).toHaveCount(0);
  await expect(fax).toHaveCount(0);
  await expect(logo).toHaveAttribute('src', logos.legacy);
  const legacyDownloadEvent = page.waitForEvent('download');
  await download.click();
  const legacyDownload = await legacyDownloadEvent;
  expect(legacyDownload.suggestedFilename()).toBe('legacy-overview.pdf');
  expect(await readFile((await legacyDownload.path())!)).toEqual(legacyDocument);

  await tree.getByRole('button', { name: 'Add same level', exact: true }).click();
  await expect(ssbNumber).toHaveCount(0);
  await expect(fax).toHaveCount(0);
  await entry.getByLabel('Company Code', { exact: true }).fill('Peer-Co');
  await entry.getByLabel('Company Description', { exact: true }).fill('Peer Manufacturing');
  await entry.getByLabel('Serial No', { exact: true }).fill('2');
  await entry.getByLabel('Company Logo', { exact: true }).setInputFiles({
    name: 'peer-logo.png', mimeType: 'image/png', buffer: Buffer.from(logos.peer.split(',')[1], 'base64'),
  });
  await expect(logo).toBeVisible();
  await entry.getByLabel('About Company', { exact: true }).setInputFiles({
    name: 'peer-overview.pdf', mimeType: 'application/pdf', buffer: peerDocument,
  });
  await expect(download).toBeVisible();
  await save.click();
  await expect(peer).toHaveAttribute('aria-pressed', 'true');
  await expect(primary).toBeVisible();

  await tree.getByRole('button', { name: 'Add child', exact: true }).click();
  await expect(fileInputs).toHaveCount(0);
  await entry.getByLabel('Organization Code', { exact: true }).fill('Peer Branch');
  await entry.getByLabel('Branch Description', { exact: true }).fill('Peer branch');
  await save.click();
  await expect(branch).toHaveAttribute('aria-pressed', 'true');

  await tree.getByRole('button', { name: 'Add child', exact: true }).click();
  await expect(fileInputs).toHaveCount(0);
  await entry.getByLabel('Department Code', { exact: true }).fill('Peer Services');
  await entry.getByLabel('Department Description', { exact: true }).fill('Services based at the peer branch.');
  await entry.getByLabel('Department Description (Myanmar)', { exact: true }).fill('ဝန်ဆောင်မှုဌာန');
  await expect(ssbNumber).toHaveCount(0);
  await expect(fax).toHaveCount(0);
  await save.click();
  await expect(department).toHaveAttribute('aria-pressed', 'true');

  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const workspace = JSON.parse(localStorage.getItem(key)!);
    const company = workspace.organizationGroups.find((group: { name: string }) => group.name === 'Peer-Co');
    company.ssbNumber = 'LEGACY-001';
    company.profile.fax = '01 555 0120';
    workspace.organization.find((unit: { name: string }) => unit.name === 'Peer Services').ssbNumber = 'DEPT-001';
    localStorage.setItem(key, JSON.stringify(workspace));
  });
  await page.reload();
  await peer.click();
  await expect(ssbNumber).toHaveCount(0);
  await expect(fax).toHaveCount(0);
  await entry.getByRole('button', { name: 'Update', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Organization entry updated.');
  const legacyCompanyFields = await page.evaluate(() => {
    const workspace = JSON.parse(localStorage.getItem('people-hr-dashboard-v1')!);
    const company = workspace.organizationGroups.find((group: { name: string }) => group.name === 'Peer-Co');
    return { ssbNumber: company.ssbNumber, fax: company.profile.fax };
  });
  expect(legacyCompanyFields).toEqual({ ssbNumber: 'LEGACY-001', fax: '01 555 0120' });
  await expect(logo).toBeVisible();
  await expect(logo).not.toHaveAttribute('src', logos.legacy);
  const peerDownloadEvent = page.waitForEvent('download');
  await download.click();
  const peerDownload = await peerDownloadEvent;
  expect(peerDownload.suggestedFilename()).toBe('peer-overview.pdf');
  expect(await readFile((await peerDownload.path())!)).toEqual(peerDocument);
  if (!(await branch.isVisible())) await tree.getByRole('button', { name: 'Expand Peer-Co', exact: true }).click();
  if (!(await department.isVisible())) await tree.getByRole('button', { name: 'Expand Peer Branch', exact: true }).click();
  await department.click();
  await expect(fileInputs).toHaveCount(0);
  await expect(entry.getByLabel('Department Code', { exact: true })).toHaveValue('Peer Services');
  await expect(ssbNumber).toHaveCount(0);
  await entry.getByRole('textbox', { name: 'Department Description', exact: true }).fill('Updated branch services');
  await entry.getByRole('button', { name: 'Update', exact: true }).click();
  await expect.poll(() => page.evaluate(() => {
    const workspace = JSON.parse(localStorage.getItem('people-hr-dashboard-v1')!);
    const unit = workspace.organization.find((unit: { name: string }) => unit.name === 'Peer Services');
    return { description: unit.description, ssbNumber: unit.ssbNumber };
  })).toEqual({ description: 'Updated branch services', ssbNumber: 'DEPT-001' });
  await tree.getByRole('button', { name: 'Add same level', exact: true }).click();
  await expect(entry.getByRole('heading', { name: 'Add department', exact: true })).toBeVisible();
  await expect(ssbNumber).toHaveCount(0);
  await entry.getByRole('button', { name: 'Cancel', exact: true }).click();
  await primary.click();
  await expect(logo).toHaveAttribute('src', logos.legacy);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.goto('/#/organization/hierarchy?department=Peer%20Services');
  const companyFilter = page.getByRole('combobox', { name: 'Company', exact: true });
  await expect(companyFilter).toHaveValue('Peer Manufacturing');
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('heading', { name: 'Peer Manufacturing · Peer Services', exact: true })).toBeVisible();

  await page.emulateMedia({ media: null });
  await companyFilter.fill(legacyName);
  await page.getByRole('option', { name: legacyName, exact: true }).click();
  await expect(page.getByRole('region', { name: 'Organization chart for Peer Services', exact: true })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Report department', exact: true })).toHaveValue('');
  await page.getByRole('button', { name: 'Show report department options', exact: true }).click();
  await expect(page.getByRole('option', { name: 'Peer Services', exact: true })).toHaveCount(0);
  await page.getByRole('option', { name: 'HR Team', exact: true }).click();
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Organization chart for HR Team', exact: true })).toBeVisible();

  await page.goto('/#/organization/strength/organization');
  await companyFilter.fill('Peer Manufacturing');
  await page.getByRole('option', { name: 'Peer Manufacturing', exact: true }).click();
  const organizationFilter = page.getByRole('combobox', { name: 'Organization', exact: true });
  await organizationFilter.click();
  await organizationFilter.fill('Peer branch');
  await page.getByRole('option', { name: 'Peer branch · Peer Manufacturing', exact: true }).click();
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const strengthReport = page.getByRole('region', { name: 'Staff strength table', exact: true });
  await expect(strengthReport.locator('tbody tr')).toHaveCount(1);
  await expect(strengthReport.locator('tbody tr')).toContainText('Peer Services');

  await page.goto('/#/organization/listing');
  const departmentFilter = page.getByRole('combobox', { name: 'Department', exact: true });
  await companyFilter.fill('Peer Manufacturing');
  await page.getByRole('option', { name: 'Peer Manufacturing', exact: true }).click();
  await page.getByRole('button', { name: 'Show department options', exact: true }).click();
  await expect(page.getByRole('option', { name: 'HR Team', exact: true })).toHaveCount(0);
  await page.getByRole('option', { name: 'Peer Services', exact: true }).click();
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const listing = page.getByRole('region', { name: 'Organization units', exact: true });
  await expect(listing.getByRole('img', { name: 'Company logo', exact: true })).toBeVisible();
  await expect(listing.getByRole('img', { name: 'Company logo', exact: true })).not.toHaveAttribute('src', logos.legacy);
  await expect(listing.getByRole('table')).toContainText('Peer Services');
  await expect(listing.getByRole('table')).not.toContainText('HR Team');
  await companyFilter.fill(legacyName);
  await page.getByRole('option', { name: legacyName, exact: true }).click();
  await expect(departmentFilter).toHaveValue('All departments');
  await expect(listing).toHaveCount(0);

  await page.goto('/#/organization/departments');
  const cards = page.getByRole('article');
  await expect(companyFilter).toHaveValue(legacyName);
  await companyFilter.fill('Peer Manufacturing');
  await page.getByRole('option', { name: 'Peer Manufacturing', exact: true }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('Peer Services');
  await page.getByRole('button', { name: 'Show department options', exact: true }).click();
  await expect(page.getByRole('option', { name: 'HR Team', exact: true })).toHaveCount(0);
  await page.getByRole('option', { name: 'Peer Services', exact: true }).click();
  await expect(departmentFilter).toHaveValue('Peer Services');
  await companyFilter.fill(legacyName);
  await page.getByRole('option', { name: legacyName, exact: true }).click();
  await expect(departmentFilter).toHaveValue('All departments');
  await expect(cards.filter({ hasText: 'Peer Services' })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Search departments', exact: true }).fill('HR Team');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('HR Team');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
