import { expect, test } from '@playwright/test';

for (const catalog of [{ slug: 'grade', label: 'Grade', valueLabel: 'Grade description' },
  { slug: 'race', label: 'Race', valueLabel: 'Race name' }]) {
  test(`${catalog.label} records preserve the created date and record the edit date`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const itemLabel = catalog.label.toLowerCase();
    await page.clock.setFixedTime(new Date('2026-12-01T02:30:00Z'));
    await page.goto(`/#/employees/code-setup/${catalog.slug}`);
    const table = page.getByRole('table', { name: `${catalog.label} catalog`, exact: true });
    await expect(table.getByRole('columnheader')).toHaveText([
      `${catalog.label} Code`, `${catalog.label} Description`, 'Created Date', 'Updated Date', 'Actions',
    ]);
    await page.getByRole('button', { name: `Add ${itemLabel}`, exact: true }).click();
    const add = page.getByRole('dialog', { name: `Add ${itemLabel}`, exact: true });
    await add.getByRole('textbox', { name: `${catalog.label} code`, exact: true }).fill('QA-DATES');
    await add.getByRole('textbox', { name: catalog.valueLabel, exact: true }).fill('Timestamp fixture');
    await add.getByRole('button', { name: `Save ${itemLabel}`, exact: true }).click();
    await expect(add).toBeHidden();
    const original = table.getByRole('row', { name: /Timestamp fixture/ });
    await expect(original.getByRole('cell').nth(-3)).toHaveText('01/12/2026 09:00:00 AM');
    await expect(original.getByRole('cell').nth(-2)).toHaveText('Never updated');

    await page.clock.setFixedTime(new Date('2026-12-01T03:45:00Z'));
    await original.getByRole('button', { name: `Edit ${itemLabel}: Timestamp fixture`, exact: true }).click();
    const edit = page.getByRole('dialog', { name: `Edit ${itemLabel}`, exact: true });
    await edit.getByRole('textbox', { name: catalog.valueLabel, exact: true }).fill('Edited fixture');
    await edit.getByRole('button', { name: `Save ${itemLabel}`, exact: true }).click();
    await expect(edit).toBeHidden();
    await page.reload();
    await page.getByRole('textbox', { name: `Search ${itemLabel}`, exact: true }).fill('QA-DATES');
    const changed = table.getByRole('row', { name: /Edited fixture/ });
    await expect(changed.getByRole('cell').nth(-3)).toHaveText('01/12/2026 09:00:00 AM');
    await expect(changed.getByRole('cell').nth(-2)).toHaveText('01/12/2026 10:15:00 AM');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
}

test('Employee Code Setup uses name-only bank records and preserves a branch link', async ({ page }) => {
  await page.goto('/#/employees/code-setup/bank');
  const bankName = 'Example Payroll Bank';
  await expect(page.getByRole('table', { name: 'Bank catalog', exact: true }).getByRole('columnheader')).toHaveText([
    'Bank Name', 'Created Date', 'Updated Date', 'Actions',
  ]);
  await page.getByRole('button', { name: 'Add bank', exact: true }).click();
  const bank = page.getByRole('dialog', { name: 'Add bank', exact: true });
  await expect(bank.getByRole('textbox', { name: 'Bank code', exact: true })).toHaveCount(0);
  await bank.getByRole('textbox', { name: 'Bank Name', exact: true }).fill(bankName);
  await bank.getByRole('button', { name: 'Save bank', exact: true }).click();
  await expect(bank).toBeHidden();

  await page.goto('/#/employees/code-setup/bank-branches');
  const branchTable = page.getByRole('table', { name: 'Bank Branches catalog', exact: true });
  await expect(branchTable.getByRole('columnheader')).toHaveText([
    'Branch Code', 'Branch Description', 'Created Date', 'Updated Date', 'Actions',
  ]);
  await page.getByRole('button', { name: 'Add bank branch', exact: true }).click();
  const branch = page.getByRole('dialog', { name: 'Add bank branch', exact: true });
  await branch.getByRole('textbox', { name: 'Bank branch code', exact: true }).fill('QA-BRANCH');
  await branch.getByRole('textbox', { name: 'Bank branch description', exact: true }).fill('Example Branch');
  await branch.getByRole('combobox', { name: 'Bank', exact: true }).fill(bankName);
  await page.getByRole('option', { name: bankName, exact: true }).click();
  await branch.getByRole('button', { name: 'Save bank branch', exact: true }).click();
  await expect(branch).toBeHidden();

  await page.reload();
  await page.getByRole('textbox', { name: 'Search bank branches', exact: true }).fill('QA-BRANCH');
  await branchTable.getByRole('button', { name: 'Edit bank branch: Example Branch', exact: true }).click();
  const updatedBranch = page.getByRole('dialog', { name: 'Edit bank branch', exact: true });
  await expect(updatedBranch.getByRole('combobox', { name: 'Bank', exact: true })).toHaveValue(bankName);
});

test('Employee Code Setup saves and searches the course outline', async ({ page }) => {
  await page.goto('/#/employees/code-setup/course');
  const table = page.getByRole('table', { name: 'Course catalog', exact: true });
  await expect(table.getByRole('columnheader')).toHaveText([
    'Course Code', 'Course Description', 'Course Outline', 'Created Date', 'Updated Date', 'Actions',
  ]);
  await page.getByRole('button', { name: 'Add course', exact: true }).click();
  const entry = page.getByRole('dialog', { name: 'Add course', exact: true });
  await entry.getByRole('textbox', { name: 'Course code', exact: true }).fill('QA-COURSE');
  await entry.getByRole('textbox', { name: 'Course description', exact: true }).fill('QA Workshop');
  await entry.getByRole('textbox', { name: 'Course Outline', exact: true }).fill('Ticket review and follow-up');
  await entry.getByRole('button', { name: 'Save course', exact: true }).click();
  await expect(entry).toBeHidden();
  await page.reload();
  await page.getByRole('textbox', { name: 'Search course', exact: true }).fill('ticket review');
  await expect(table.getByRole('row', { name: /QA-COURSE/ })).toContainText('Ticket review and follow-up');

  await page.goto('/#/employees/training');
  await page.getByRole('button', { name: 'Add training record', exact: true }).click();
  const training = page.getByRole('dialog', { name: 'Add training record', exact: true });
  await training.getByRole('combobox', { name: 'Employee', exact: true }).fill('Alex Morgan');
  await page.getByRole('option', { name: /Alex Morgan/ }).click();
  await training.getByRole('combobox', { name: 'Course from Code Setup', exact: true }).fill('QA-COURSE');
  await page.getByRole('option', { name: 'QA Workshop · QA-COURSE', exact: true }).click();
  await training.getByRole('combobox', { name: 'Training type', exact: true }).fill('Internal');
  await page.getByRole('option', { name: 'Internal', exact: true }).click();
  await training.getByRole('button', { name: 'Save training record', exact: true }).click();
  await expect(training).toBeHidden();
  await page.reload();
  const records = page.getByRole('table', { name: 'Training records', exact: true });
  await expect(records.getByRole('row', { name: /QA Workshop/ })).toContainText('Alex Morgan');
});

test('Employee Code Setup loads sample dates and paginates by ten records', async ({ page }) => {
  await page.goto('/#/employees/code-setup/country');
  const country = page.getByRole('table', { name: 'Country catalog', exact: true });
  await expect(country.getByRole('columnheader')).toHaveText([
    'Country Code', 'Country Description', 'Created Date', 'Updated Date', 'Actions',
  ]);
  await expect(country.getByRole('row', { name: /Japan/ }).getByRole('cell').nth(2))
    .toHaveText('08/02/2019 10:54:04 AM');
  await expect(country.getByRole('row', { name: /Japan/ }).getByRole('cell').nth(3))
    .toHaveText('28/02/2019 11:58:29 AM');

  await page.goto('/#/employees/code-setup/level');
  const level = page.getByRole('table', { name: 'Level catalog', exact: true });
  await expect(level.getByRole('columnheader')).toHaveText([
    'Level Code', 'Level Description', 'Created Date', 'Updated Date', 'Actions',
  ]);
  await expect(level.locator('tbody tr')).toHaveCount(10);
  await expect(level.getByRole('row', { name: /E5-Manager/ }).getByRole('cell').nth(2))
    .toHaveText('16/10/2025 04:52:50 PM');

  await page.getByRole('button', { name: 'Add level', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Add level', exact: true });
  await form.getByRole('textbox', { name: 'Level code', exact: true }).fill('QA-LEVEL');
  await form.getByRole('textbox', { name: 'Level description', exact: true }).fill('Eleventh Level');
  await form.getByRole('button', { name: 'Save level', exact: true }).click();
  await expect(form).toBeHidden();
  const search = page.getByRole('textbox', { name: 'Search level', exact: true });
  await search.clear();
  await expect(level.locator('tbody tr')).toHaveCount(10);
  await page.getByRole('button', { name: 'Page 2', exact: true }).click();
  await expect(level.locator('tbody tr')).toHaveCount(1);
  await search.fill('E5-Manager');
  await expect(page.getByRole('button', { name: 'Page 1', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(level.getByRole('row', { name: /E5-Manager/ })).toBeVisible();
});

test('Employee Code Setup adds samples once while preserving saved catalog relationships', async ({ page }) => {
  await page.goto('/#/employees/code-setup/level');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const workspace = JSON.parse(localStorage.getItem(key)!);
    delete workspace.employeeCodeSampleVersion;
    workspace.employeeCodeRecords.level = [{ id: 'saved-level', code: 'E5-Manager', name: 'Saved office band' }];
    workspace.employeeCodeRecords.position = [{
      id: 'saved-position', code: 'QA-SAVED-POS', name: 'Saved office lead', levelId: 'saved-level', basicPay: 450000,
    }];
    workspace.employeeCodeRecords.country = [];
    localStorage.setItem(key, JSON.stringify(workspace));
  });
  await page.reload();
  const levels = page.getByRole('table', { name: 'Level catalog', exact: true });
  await expect(levels.getByRole('row', { name: /E5-Manager/ })).toHaveCount(1);
  await expect(levels.getByRole('row', { name: /E5-Manager/ })).toContainText('Saved office band');
  await expect(levels.locator('tbody tr')).toHaveCount(10);

  await page.goto('/#/employees/code-setup/position');
  await page.getByRole('textbox', { name: 'Search position', exact: true }).fill('QA-SAVED-POS');
  await expect(page.getByRole('row', { name: /QA-SAVED-POS/ })).toContainText('Saved office band');

  await page.goto('/#/employees/code-setup/country');
  const countries = page.getByRole('table', { name: 'Country catalog', exact: true });
  await countries.getByRole('button', { name: 'Remove country: Japan', exact: true }).click();
  const confirmRemoval = page.getByRole('dialog', { name: 'Remove country', exact: true });
  await confirmRemoval.getByRole('button', { name: 'Remove country', exact: true }).click();
  await expect(confirmRemoval).toBeHidden();
  await page.reload();
  await expect(countries.getByRole('row', { name: /Japan/ })).toHaveCount(0);
  await expect(countries.getByRole('row', { name: /Myanmar/ })).toBeVisible();
});

test('Position sample details fill an already seeded workspace once and preserve saved edits', async ({ page }) => {
  await page.goto('/#/employees/code-setup/position');
  const key = 'people-hr-dashboard-v1';
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), key);
  await page.evaluate(key => {
    const workspace = JSON.parse(localStorage.getItem(key)!);
    workspace.presaleSamplesVersion = 1;
    workspace.employeeCodeDetailsVersion = 1;
    workspace.employeeCodeRecords.position = [
      { id: 'position:accountant', code: 'POS-001', name: 'Accountant' },
      { id: 'position:admin assistant', code: 'POS-002', name: 'Admin Assistant',
        basicPay: 620_000, allowIncrement: false, updatedAt: '2026-11-25T02:00:00Z' },
      { id: 'custom-position', code: 'CP-01', name: 'Custom position', basicPay: 0 },
    ];
    localStorage.setItem(key, JSON.stringify(workspace));
  }, key);
  await page.reload();

  const positions = page.getByRole('table', { name: 'Position catalog', exact: true });
  const accountant = positions.getByRole('row', { name: /POS-001/ });
  await expect(accountant.getByRole('cell')).toContainText([
    'POS-001', 'Accountant', '800,000', '900,000', '25,000', '12', '4', 'E1',
    '01/10/2026 09:00:00 AM', '16/11/2026 02:00:00 PM',
  ]);
  await expect(positions.getByRole('row', { name: /POS-002/ })).toContainText('620,000');
  await expect(positions.getByRole('row', { name: /POS-002/ })).toContainText('No increments');
  await expect(positions.getByRole('row', { name: /CP-01/ }).getByRole('cell').nth(2)).toHaveText('0');
  await expect(positions.locator('tbody tr')).toHaveCount(3);
  await page.reload();
  await expect(accountant.getByRole('cell', { name: '900,000', exact: true })).toBeVisible();
  await expect(positions.locator('tbody tr')).toHaveCount(3);
});
