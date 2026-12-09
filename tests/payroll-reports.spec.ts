import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { readSheet } from 'read-excel-file/node';
import { calculateMyanmarFinalPayTax, payrollTaxSettlement } from '../src/payrollTax';
import { buildPayrollBonusRecords } from '../src/payrollBonus';
import { initialEmployees, type PayrollGeneratedRow, type PayrollGroup } from '../src/data';
import { createPasswordCredential } from '../src/accessControl';

async function choose(page: Page, form: Locator, label: string, value: string) {
  const input = form.getByRole('combobox', { name: label, exact: true });
  await input.click();
  await input.fill(value);
  await page.getByRole('option', { name: value, exact: true }).click();
}

const detailColumns = [
  'Sr No', 'Staff No', 'Staff Name', 'Position', 'Basic Pay', 'Actual Pay', 'Allowance (Transportation)', 'Allowance (Travel)',
  'Retroactive pay for allowance (Travel)', 'Allowance (Shift Leader)', 'Remuneration Allowance', 'Enchashment for earn leave',
  'Overtime', 'Bonus (Myanmar New Year /Evalulation)', 'Retroactive pay for OT+Basic Pay', 'Income Tax', 'SSB', 'Deduction', 'Insurance', 'Net Salary (Kyats)',
];

test('Payroll Detail previews a generated department with the legacy headers and branded exports', async ({ page }) => {
  await page.goto('/#/overview');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.payrollGroups.push({
      id: 'PG-REPORT-001', ownerId: 'workspace-admin', name: 'November payroll', notes: '', period: '2026-11',
      from: '2026-11-01', to: '2026-11-30', employeeIds: ['EMP-0248', 'EMP-0302'], status: 'Generated',
      generatedAt: '2026-11-30T11:00:00.000Z', rows: [
        { employeeId: 'EMP-0248', staffNo: '248', name: 'Alex Morgan', department: 'HR Team', role: 'HR Executive',
          salary: 850000, allowance: 75000, allowanceItems: [{ name: 'Travel Allowance', amount: 75000 }],
          deduction: 20000, lateDeduction: 5000, unpaidLeaveDeduction: 10000,
          overtimePay: 0, bonus: 850000, grossPay: 1775000, incomeTax: 30000,
          ssbEmployee: 6000, ssbEmployer: 9000, netPay: 1719000, payType: 'Permanent' },
        { employeeId: 'EMP-0302', name: 'Mia Parker', department: 'Admin Team', role: 'Housekeeper',
          salary: 560000, allowance: 0, deduction: 0, grossPay: 560000, incomeTax: 0, netPay: 560000, payType: 'Permanent' },
      ],
    });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.goto('/#/payroll/reports/detail');
  await page.reload();

  const form = page.getByRole('form', { name: 'Payroll report filters' });
  const report = page.getByRole('region', { name: 'Payroll report preview' });
  await expect(report).toHaveCount(0);
  await choose(page, form, 'Department', 'HR Team');
  await choose(page, form, 'Payroll Month', 'November 2026');
  await choose(page, form, 'Pay Type', 'Permanent Staff');
  await form.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(report.getByRole('columnheader')).toHaveText(detailColumns);
  await expect(report.getByRole('img', { name: 'Company logo', exact: true })).toBeVisible();
  const row = report.getByRole('row', { name: /Alex Morgan/ });
  await expect(row.getByRole('cell').nth(detailColumns.indexOf('Actual Pay'))).toHaveText('850000');
  await expect(row.getByRole('cell').nth(detailColumns.indexOf('Allowance (Travel)'))).toHaveText('75000');
  await expect(row.getByRole('cell').nth(detailColumns.indexOf('SSB'))).toHaveText('6000');
  await expect(row.getByRole('cell').nth(detailColumns.indexOf('Deduction'))).toHaveText('20000');
  await expect(row.getByRole('cell').nth(detailColumns.indexOf('Net Salary (Kyats)'))).toHaveText('1719000');
  await expect(report.getByRole('row', { name: /Mia Parker/ })).toHaveCount(0);

  for (const [format, extension] of [['Excel', '.xlsx'], ['PDF', '.pdf'], ['Word', '.docx']]) {
    await report.getByRole('button', { name: 'Export', exact: true }).click();
    const downloading = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: format, exact: true }).click();
    const file = await downloading;
    expect(file.suggestedFilename()).toBe(`payroll-detail-2026-11-01-2026-11-30${extension}`);
    if (format === 'Excel') {
      const cells = (await readSheet((await file.path())!)).flat();
      expect(cells).toEqual(expect.arrayContaining(['ACE', 'Alex Morgan', 75000, 6000, 20000, 1719000, ...detailColumns]));
      expect(cells).not.toContain('Mia Parker');
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(report).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await form.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(report).toHaveCount(0);
});

test('New Year Bonus processes Basic Pay once per employee and previews the persisted listing', async ({ page }) => {
  await page.goto('/#/payroll/bonus');
  const process = page.getByRole('form', { name: 'New Year Bonus Process', exact: true });
  await choose(page, process, 'Department', 'HR Team');
  await process.getByLabel('Service Month', { exact: true }).fill('11/2026');
  const submit = process.getByRole('button', { name: 'Process', exact: true });
  await submit.click();
  await expect(process.getByRole('status')).toContainText('New Year Bonus Process Is Successful');
  await submit.click();
  await expect(process.getByRole('status')).toContainText('New Year Bonus Process Is Successful');
  await process.getByRole('link', { name: 'View listing', exact: true }).click();
  await page.reload();

  const filters = page.getByRole('form', { name: 'New Year Bonus Listing', exact: true });
  await expect(filters.getByLabel('For Month/Year', { exact: true })).toHaveValue('11/2026');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  const report = page.getByRole('region', { name: 'New Year Bonus Listing preview', exact: true });
  await expect(report.getByRole('columnheader')).toHaveText([
    'Serial No', 'Staff No', 'Staff Name', 'Position', 'Basic Pay', 'Appointment Date', 'Service Year', 'Bonus Amount',
  ]);
  const alex = report.getByRole('row', { name: /Alex Morgan/ });
  await expect(alex).toHaveCount(1);
  await expect(alex.getByRole('cell').nth(4)).toHaveText('850000');
  await expect(alex.getByRole('cell').nth(7)).toHaveText('850000');
  await expect(report.getByRole('row', { name: /Mia Parker/ })).toHaveCount(0);

  await page.goto('/#/payroll/process');
  const payroll = page.getByRole('form', { name: 'Payroll process', exact: true });
  await payroll.getByRole('checkbox', { name: 'HR Team', exact: true }).check();
  await choose(page, payroll, 'Payroll Month', 'November 2026');
  await choose(page, payroll, 'Pay Type', 'Permanent Staff · PERMANENT');
  await payroll.getByRole('button', { name: 'Confirm', exact: true }).click();
  await payroll.getByRole('button', { name: 'Process', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Payroll process result' })).toBeVisible();

  await page.goto('/#/payroll/reports/detail');
  const payrollReport = page.getByRole('form', { name: 'Payroll report filters' });
  await choose(page, payrollReport, 'Department', 'HR Team');
  await choose(page, payrollReport, 'Payroll Month', 'November 2026');
  await choose(page, payrollReport, 'Pay Type', 'Permanent Staff');
  await payrollReport.getByRole('button', { name: 'Preview', exact: true }).click();
  const payrollRow = page.getByRole('region', { name: 'Payroll report preview' }).getByRole('row', { name: /Alex Morgan/ });
  await expect(payrollRow.getByRole('cell').nth(detailColumns.indexOf('Bonus (Myanmar New Year /Evalulation)'))).toHaveText('850000');
});

test('New Year Bonus previews before processing and honors the payroll month setup', async ({ page }) => {
  await page.goto('/#/payroll/bonus-listing');
  const listing = page.getByRole('form', { name: 'New Year Bonus Listing', exact: true });
  await choose(page, listing, 'Department', 'HR Team');
  await listing.getByLabel('For Month/Year', { exact: true }).fill('11/2026');
  await listing.getByRole('button', { name: 'Preview', exact: true }).click();
  const preview = page.getByRole('region', { name: 'New Year Bonus Listing preview', exact: true });
  await expect(preview).toContainText('Includes estimated bonus before payroll processing');
  await expect(preview.getByRole('row', { name: /Alex Morgan/ })).toContainText('850000');

  const setting = async (payout: string) => {
    await page.goto('/#/payroll/bonus-setup');
    const form = page.getByRole('form', { name: 'New Year Bonus Setup', exact: true });
    await choose(page, form, 'Payroll Month', 'November 2026');
    await choose(page, form, 'New Year Bonus', payout);
    await form.getByRole('button', { name: 'Save setup', exact: true }).click();
    await expect(page.getByRole('row', { name: /November 2026/ })).toContainText(payout);
  };
  const process = async () => {
    await page.goto('/#/payroll/process');
    const form = page.getByRole('form', { name: 'Payroll process', exact: true });
    await form.getByRole('checkbox', { name: 'HR Team', exact: true }).check();
    await choose(page, form, 'Payroll Month', 'November 2026');
    await choose(page, form, 'Pay Type', 'Permanent Staff · PERMANENT');
    await form.getByRole('button', { name: 'Confirm', exact: true }).click();
    await form.getByRole('button', { name: 'Process', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Payroll process result' })).toBeVisible();
    return page.evaluate(() => {
      const data = JSON.parse(localStorage.getItem('people-hr-dashboard-v1')!);
      return data.payrollGroups[0].rows.find((row: { employeeId: string }) => row.employeeId === 'EMP-0248').bonus;
    });
  };

  await setting('Include in Payroll Process');
  expect(await process()).toBe(850_000);
  await setting('Do not pay');
  expect(await process()).toBe(0);
  await page.goto('/#/payroll/bonus-listing');
  await choose(page, listing, 'Department', 'HR Team');
  await listing.getByLabel('For Month/Year', { exact: true }).fill('11/2026');
  await listing.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview).toContainText('Payout disabled for this payroll month');
  await expect(preview.getByRole('row', { name: /Alex Morgan/ })).toHaveCount(0);
  expect(buildPayrollBonusRecords([{ ...initialEmployees[0], salary: 850_000.5 }], '2026-11')[0].amount).toBe(850_001);
});

test('Final payroll tax uses actual earnings and withholding from completed periods', () => {
  const history: PayrollGroup[] = [{
    id: 'October final pay fixture', name: 'October', notes: '', ownerId: 'workspace-admin',
    employeeIds: ['EMP-0248'], period: '2026-10', status: 'Published',
    generatedAt: '2026-10-31T01:00:00Z', publishedAt: '2026-10-31T02:00:00Z',
    rows: [{ employeeId: 'EMP-0248', name: 'Alex Morgan', department: 'HR Team', role: 'HR Executive',
      salary: 6_000_000, actualPay: 6_000_000, allowance: 0, deduction: 0, grossPay: 6_000_000, incomeTax: 50_000,
      netPay: 5_950_000, ssbEmployee: 0 }],
  }];
  const inputs = payrollTaxSettlement(history, 'EMP-0248', '2026-11', '2026-11-01', '2026-10-01');
  expect(inputs).toEqual({ priorEarnings: 6_000_000, priorSsb: 0, priorInsuranceRelief: 0, priorWithholding: 50_000 });
  const result = calculateMyanmarFinalPayTax(1_000_000, inputs!, 0, 0);
  expect(result.annualSalary).toBe(7_000_000);
  expect(result.monthlyTax).toBe(130_000);
  expect(payrollTaxSettlement([], 'EMP-0248', '2026-11', '2026-11-01', '2026-10-01')).toBeNull();
});

test('Employee can open own published tax detail while staff tax reports stay restricted', async ({ page }) => {
  await page.goto('/#/overview');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(credential => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.userAccountOverrides['EMP-0248'] = { credential,
      dataAccessPolicy: { showSalary: false, authorizedApprove: false, restrictedPayrollPositions: [] } };
    data.payrollGroups = [{
      id: 'approved-own-slip', name: 'Employee tax detail test', notes: '', ownerId: 'workspace-admin',
      employeeIds: ['EMP-0248', 'EMP-0102'], period: '2026-11', status: 'Published',
      generatedAt: '2026-11-30T01:00:00Z', publishedAt: '2026-11-30T02:00:00Z',
      rows: [
        { employeeId: 'EMP-0248', name: 'Alex Morgan', department: 'HR Team', role: 'HR Executive',
          salary: 850_000, actualPay: 850_000, allowance: 80_000, deduction: 25_000, grossPay: 930_000,
          incomeTax: 28_867, netPay: 876_133, overtimePay: 0 },
        { employeeId: 'EMP-0102', name: 'Sarah Chen', department: 'HR Team', role: 'HR Manager',
          salary: 1_000_000, actualPay: 1_000_000, allowance: 50_000, deduction: 25_000, grossPay: 1_050_000,
          incomeTax: 34_000, netPay: 991_000, overtimePay: 0 },
      ],
    }];
    localStorage.setItem(key, JSON.stringify(data));
    sessionStorage.setItem('people-hr-demo-session', 'EMP-0248');
  }, await createPasswordCredential('Payroll tax report demo password'));
  await page.goto('/#/payslips');
  await page.reload();
  await page.getByRole('button', { name: 'View Employee tax detail test payslip', exact: true }).click();
  const slip = page.getByRole('dialog', { name: 'Payslip', exact: true });
  await slip.getByRole('button', { name: 'Show tax calculation', exact: true }).click();
  const tax = page.getByRole('dialog', { name: 'Myanmar income tax', exact: true });
  await expect(tax).toContainText('Alex Morgan');
  await expect(tax).toContainText('28,867 MMK');
  await expect(tax).not.toContainText('Sarah Chen');
  await tax.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(slip.getByRole('button', { name: 'Show tax calculation', exact: true })).toBeFocused();

  await page.goto('/#/payroll/reports/monthly-tax');
  await expect(page.getByRole('heading', { name: 'Access restricted', exact: true })).toBeVisible();
  await page.goto('/#/payroll/reports/insurance-deduction');
  await expect(page.getByRole('heading', { name: 'Access restricted', exact: true })).toBeVisible();
});

test('staff tax and payroll export hide restricted positions and respect the summary program permission', async ({ page }) => {
  await page.goto('/#/overview');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(credential => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.accessRoles.push({ id: 'payroll-auditor', name: 'Payroll test auditor', administrator: true, modules: ['payroll', 'reports'] });
    data.userAccountOverrides['EMP-0248'] = { credential, roleIds: ['payroll-auditor'], scope: { mode: 'all' }, scopeAssigned: true,
      dataAccessPolicy: { showSalary: true, authorizedApprove: false, restrictedPayrollPositions: ['position-name:hr manager'] } };
    const sarah = data.employees.find((employee: { id: string }) => employee.id === 'EMP-0102');
    sarah.role = 'Finance Manager';
    delete sarah.positionCodeId;
    const pay = { department: 'HR Team', salary: 850000, allowance: 0, deduction: 0, grossPay: 850000, incomeTax: 25000,
      netPay: 825000, ssbEmployee: 6000, ssbEmployer: 9000 };
    data.payrollGroups = [{ id: 'payroll-position-export-fixture', ownerId: 'EMP-0248', period: '2026-11', name: 'Payroll position visibility test',
      notes: '', from: '2026-10-21', to: '2026-11-20', employeeIds: ['EMP-0248', 'EMP-0102'], status: 'Published',
      generatedAt: '2026-11-20T01:00:00Z', publishedAt: '2026-11-20T02:00:00Z',
      rows: [{ ...pay, employeeId: 'EMP-0248', staffNo: '248', name: 'Alex Morgan', role: 'HR Executive' },
        { ...pay, employeeId: 'EMP-0102', staffNo: '102', name: 'Sarah Chen', role: 'HR Manager', incomeTax: 94000 }],
    }];
    localStorage.setItem(key, JSON.stringify(data));
    sessionStorage.setItem('people-hr-demo-session', 'EMP-0248');
  }, await createPasswordCredential('Payroll tax position visibility test'));

  async function expectScopedCsv(button: Locator) {
    const downloading = page.waitForEvent('download');
    await button.click();
    const download = await downloading;
    const csv = await readFile((await download.path())!, 'utf8');
    expect(csv).toContain('Alex Morgan');
    expect(csv).not.toContain('Sarah Chen');
    expect(csv).not.toContain('94000');
  }

  await page.goto('/#/payroll/tax');
  await page.reload();
  await expect(page.getByRole('row', { name: /Alex Morgan/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Sarah Chen/ })).toHaveCount(0);
  await expectScopedCsv(page.getByRole('button', { name: 'Export CSV', exact: true }));

  await page.goto('/#/payroll/reports/tax-listing');
  const filters = page.getByRole('form', { name: 'Payroll report filters' });
  await choose(page, filters, 'Department', 'HR Team');
  await choose(page, filters, 'Payroll Date', '21/10/2026 – 20/11/2026');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  const preview = page.getByRole('region', { name: 'Payroll report preview' });
  await expect(preview.getByRole('row', { name: /Alex Morgan/ })).toBeVisible();
  await expect(preview.getByRole('row', { name: /Sarah Chen/ })).toHaveCount(0);

  await page.goto('/#/payroll/reports/ssc-listing');
  await choose(page, filters, 'Department', 'HR Team');
  await choose(page, filters, 'Payroll Date', '21/10/2026 – 20/11/2026');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.getByRole('row', { name: /Alex Morgan/ })).toBeVisible();
  await expect(preview.getByRole('row', { name: /Sarah Chen/ })).toHaveCount(0);

  await page.goto('/#/reports?report=payroll');
  const summaryExport = page.getByRole('button', { name: 'Export Payroll Summary Report', exact: true });
  await expectScopedCsv(summaryExport);
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const role = data.accessRoles.find((item: { id: string }) => item.id === 'payroll-auditor');
    const hidden = { view: false, add: false, update: false, delete: false };
    role.programPermissions = { 'payroll/reports/summary': hidden, 'payroll/reports/ssc-listing': hidden };
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Reports', exact: true })).toBeVisible();
  await expect(summaryExport).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('button', { name: 'Payroll', exact: true })).toHaveCount(0);
  await page.goto('/#/payroll/reports/ssc-listing');
  await expect(page.getByRole('heading', { name: 'Access restricted', exact: true })).toBeVisible();
});

test('scoped tax readers can preview a different owner’s published payroll without acquiring run access', async ({ page }) => {
  await page.goto('/#/overview');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(credential => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const employeeId = 'EMP-0248';
    const roleId = 'payroll-tax-reviewer';
    data.accessRoles.push({ id: roleId, name: 'Payroll report test reviewer', administrator: true, modules: ['payroll', 'reports'] });
    data.userAccountOverrides[employeeId] = { credential, roleIds: [roleId], scopeAssigned: true,
      scope: { mode: 'selected', departments: ['HR Team'], teams: [], positions: [], employeeIds: [] },
      dataAccessPolicy: { showSalary: true, authorizedApprove: false, restrictedPayrollPositions: [] },
    };
    const template = { ownerId: 'workspace-admin', period: '2026-11', from: '2026-11-01', to: '2026-11-30', notes: '',
      payTypeId: 'permanent', payType: 'Permanent Staff', departments: ['HR Team', 'Admin Team'],
      generatedAt: '2026-11-30T01:00:00Z', publishedAt: '2026-11-30T02:00:00Z' };
    const amounts = { salary: 850000, allowance: 0, deduction: 0, grossPay: 850000, incomeTax: 22000, netPay: 828000 };
    const hr = { ...amounts, employeeId: 'EMP-0102', name: 'Sarah Chen', department: 'HR Team', role: 'HR Manager', insurance: 1800 };
    const outOfScope = { ...hr, employeeId: 'EMP-0302', name: 'Mia Parker', department: 'Admin Team', role: 'Housekeeper', incomeTax: 73000, insurance: 8300 };
    const self = { ...hr, employeeId, name: 'Alex Morgan', role: 'HR Executive' };
    data.payrollGroups = [
      { ...template, id: 'own-payroll-visibility-preview', name: 'Own generated payroll', ownerId: employeeId,
        employeeIds: [employeeId], status: 'Generated', rows: [self] },
      { ...template, id: 'foreign-published-payroll', name: 'Other owner published payroll', source: 'payroll-process',
        employeeIds: [hr.employeeId, outOfScope.employeeId], status: 'Published', rows: [hr, outOfScope] },
      { ...template, id: 'foreign-generated-payroll', name: 'Other owner unpublished payroll', employeeIds: [hr.employeeId],
        status: 'Generated', rows: [{ ...hr, incomeTax: 97000 }] },
      { ...template, id: 'foreign-draft-payroll', name: 'Other owner payroll draft', employeeIds: [hr.employeeId], status: 'Draft' },
    ];
    localStorage.setItem(key, JSON.stringify(data));
    sessionStorage.setItem('people-hr-demo-session', employeeId);
  }, await createPasswordCredential('Scoped payroll report test password'));
  await page.goto('/#/payroll/reports/tax-listing');
  await page.reload();
  const filters = page.getByRole('form', { name: 'Payroll report filters' });
  const preview = page.getByRole('region', { name: 'Payroll report preview' });
  await choose(page, filters, 'Department', 'HR Team');
  await choose(page, filters, 'Payroll Date', '01/11/2026 – 30/11/2026');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.getByRole('row', { name: /Sarah Chen/ }).getByRole('cell', { name: '22000', exact: true })).toBeVisible();
  await expect(preview.getByRole('row', { name: /Mia Parker|Alex Morgan/ })).toHaveCount(0);

  await page.goto('/#/payroll/reports/insurance-deduction');
  await choose(page, filters, 'Department', 'HR Team');
  await choose(page, filters, 'From Month/Year', 'November 2026');
  await choose(page, filters, 'To Month/Year', 'November 2026');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.getByRole('row', { name: /Sarah Chen/ }).getByRole('cell', { name: '1800', exact: true })).toBeVisible();
  await expect(preview.getByRole('row', { name: /Mia Parker|Alex Morgan|8300/ })).toHaveCount(0);

  await page.goto('/#/payroll/tax');
  await expect(page.getByRole('row', { name: /Other owner published payroll.+Sarah Chen/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Own generated payroll.+Alex Morgan/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Other owner unpublished payroll|Mia Parker|Other owner payroll draft/ })).toHaveCount(0);

  await page.goto('/#/reports?report=payroll');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Payroll Summary Report', exact: true }).click();
  const download = await downloading;
  const csv = await readFile((await download.path())!, 'utf8');
  expect(csv).toContain('Other owner published payroll');
  expect(csv).not.toMatch(/Mia Parker|Other owner unpublished payroll|Other owner payroll draft/);

  await page.goto('/#/payroll?group=foreign-published-payroll');
  await expect(page.getByRole('main').getByText('Own generated payroll', { exact: true })).toBeVisible();
  await expect(page.getByRole('main').getByText('Other owner published payroll', { exact: true })).toHaveCount(0);

  await page.goto('/#/payroll/process');
  const process = page.getByRole('form', { name: 'Payroll process', exact: true });
  await process.getByRole('checkbox', { name: 'HR Team', exact: true }).check();
  await choose(page, process, 'Payroll Month', 'November 2026');
  await choose(page, process, 'Pay Type', 'Permanent Staff · PERMANENT');
  await process.getByRole('button', { name: 'Confirm', exact: true }).click();
  await process.getByRole('button', { name: 'Process', exact: true }).click();
  await expect(process.getByRole('alert')).toContainText('Payslips have already been issued');

  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const role = data.accessRoles.find((item: { id: string }) => item.id === 'payroll-tax-reviewer');
    role.administrator = false;
    role.modules = [];
    role.programPermissions = { 'payroll/reports/tax-listing': { view: true, add: false, update: false, delete: false } };
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.goto('/#/payroll/reports/tax-listing');
  await page.reload();
  await choose(page, filters, 'Department', 'HR Team');
  await choose(page, filters, 'Payroll Date', '01/11/2026 – 30/11/2026');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.getByRole('row', { name: /Sarah Chen/ })).toBeVisible();
  await page.goto('/#/payroll');
  await expect(page.getByRole('heading', { name: 'Access restricted', exact: true })).toBeVisible();
});

test('Payroll History previews the chosen legacy fields from a published period', async ({ page }) => {
  await page.goto('/#/overview');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.payrollGroups.push({
      id: 'PG-HISTORY-001', ownerId: 'workspace-admin', name: 'November history', notes: '', period: '2026-11',
      from: '2026-11-01', to: '2026-11-30', employeeIds: ['EMP-0248'], status: 'Published',
      generatedAt: '2026-11-30T11:00:00.000Z', publishedAt: '2026-11-30T12:00:00.000Z',
      rows: [{ employeeId: 'EMP-0248', staffNo: '248', name: 'Alex Morgan', department: 'HR Team', role: 'HR Executive',
        salary: 850000, allowance: 75000, deduction: 20000, grossPay: 925000, incomeTax: 30000,
        ssbEmployee: 6000, ssbEmployer: 9000, netPay: 869000 }],
    });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.goto('/#/payroll/reports/history');
  await page.reload();
  const form = page.getByRole('form', { name: 'Payroll report filters' });
  await choose(page, form, 'Department', 'HR Team');
  await choose(page, form, 'Payroll Date', '01/11/2026 – 30/11/2026');
  await choose(page, form, 'Pay Type', 'Permanent Staff');
  await form.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(form.getByRole('alert')).toContainText('Choose at least one field');
  for (const name of ['StaffNo', 'StaffName', 'SSC', 'SSCForEmployer', 'NetPay']) await form.getByRole('checkbox', { name, exact: true }).check();
  await form.getByRole('button', { name: 'Preview', exact: true }).click();
  const preview = page.getByRole('region', { name: 'Payroll report preview' });
  await expect(preview.getByRole('columnheader')).toHaveText(['StaffNo', 'StaffName', 'SSC', 'SSCForEmployer', 'NetPay']);
  await expect(preview.getByRole('row', { name: /Alex Morgan/ }).getByRole('cell')).toHaveText(['248', 'Alex Morgan', '6000', '9000', '869000']);
  await choose(page, form, 'Choose Report Format as', 'Payslip');
  await expect(preview).toHaveCount(0);
  await form.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.getByRole('heading', { name: 'Alex Morgan · 248', exact: true })).toBeVisible();
});

test('Bank Information For Payroll uses processed net pay for a same-period termination', async ({ page }) => {
  await page.goto('/#/overview');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const alex = data.employees.find((employee: { id: string }) => employee.id === 'EMP-0248');
    const sarah = data.employees.find((employee: { id: string }) => employee.id === 'EMP-0102');
    Object.assign(alex, {
      employmentEndedOn: '2026-11-12', salary: 825000, allowance: 61500, deduction: 17250,
      allowanceAssignments: [], deductionAssignments: [],
      bankAccount: { bankName: 'Harbor Payroll Bank', accountReference: 'DEMO-FINAL-248' },
    });
    sarah.bankAccount = { bankName: 'Riverside Payroll Bank', accountReference: 'DEMO-ACTIVE-102' };
    data.payrollFormulas.permanent = { allowance: true, deduction: true, bonus: false, overtime: false,
      attendanceDeduction: false, leaveDeduction: false, tax: false };
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.goto('/#/payroll/process');
  await page.reload();
  const payroll = page.getByRole('form', { name: 'Payroll process', exact: true });
  await payroll.getByRole('checkbox', { name: 'HR Team', exact: true }).check();
  await choose(page, payroll, 'Payroll Month', 'November 2026');
  await choose(page, payroll, 'Pay Type', 'Permanent Staff · PERMANENT');
  await payroll.getByRole('button', { name: 'Confirm', exact: true }).click();
  await payroll.getByRole('button', { name: 'Process', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Payroll process result' })).toBeVisible();

  await page.goto('/#/payroll/reports/bank-payroll');
  const filters = page.getByRole('form', { name: 'Payroll report filters' });
  const preview = page.getByRole('region', { name: 'Payroll report preview' });
  await choose(page, filters, 'Department', 'HR Team');
  await choose(page, filters, 'Payroll Month', 'November 2026');
  await choose(page, filters, 'Bank Name', 'Harbor Payroll Bank');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  const alex = preview.getByRole('row', { name: /Alex Morgan/ });
  await expect(alex.getByRole('cell', { name: 'DEMO-FINAL-248', exact: true })).toBeVisible();
  await expect(alex.getByRole('cell', { name: '397821', exact: true })).toBeVisible();
  await expect(preview.getByRole('row', { name: /Sarah Chen/ })).toHaveCount(0);
  await choose(page, filters, 'Bank Name', 'Riverside Payroll Bank');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.getByRole('row', { name: /Sarah Chen/ })).toContainText('DEMO-ACTIVE-102');
  await expect(alex).toHaveCount(0);
});

test('a resignation notice estimates remaining withholding and reconciles at actual employment end', async ({ page }) => {
  test.setTimeout(90_000);
  const employeeId = 'EMP-0248';
  const storageKey = 'people-hr-dashboard-v1';
  await page.goto('/#/overview');
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), storageKey);
  await page.evaluate(({ employeeId, storageKey }) => {
    const data = JSON.parse(localStorage.getItem(storageKey)!);
    const employee = data.employees.find((person: { id: string }) => person.id === employeeId);
    Object.assign(employee, { salary: 850000, allowance: 80000, allowanceAssignments: [] });
    const periodEnds = { '2026-04': '30', '2026-05': '31', '2026-06': '30' };
    data.payrollGroups = Object.entries(periodEnds).map(([period, end]) => ({
      id: `notice-history-${period}`, ownerId: 'workspace-admin', name: 'Recorded payroll', notes: '',
      period, from: `${period}-01`, to: `${period}-${end}`, employeeIds: [employeeId], status: 'Published',
      generatedAt: `${period}-${end}T08:00:00.000Z`, publishedAt: `${period}-${end}T09:00:00.000Z`,
      rows: [{ employeeId, name: 'Alex Morgan', department: 'HR Team', role: 'HR Executive', salary: 1500000,
        allowance: 0, deduction: 0, grossPay: 1500000, incomeTax: 10000, netPay: 1490000 }],
    }));
    data.payrollFormulas.permanent = { allowance: true, deduction: false, bonus: false, overtime: false, ssb: false, insurance: false,
      attendanceDeduction: false, leaveDeduction: false, tax: true };
    data.payrollTaxAdjustments = [];
    localStorage.setItem(storageKey, JSON.stringify(data));
  }, { employeeId, storageKey });
  await page.goto('/#/employees/movement/termination');
  await page.reload();
  await page.getByRole('button', { name: 'Record resignation notice', exact: true }).click();
  const notice = page.getByRole('dialog', { name: 'Record resignation notice', exact: true });
  async function selectStaff(form: Locator) {
    await form.getByRole('combobox', { name: 'Employee', exact: true }).fill('Alex Morgan');
    await form.getByRole('option', { name: /^Alex Morgan/ }).click();
  }
  await selectStaff(notice);
  await notice.getByLabel('Notice submission date', { exact: true }).fill('2026-07-01');
  await notice.getByLabel('Expected last working day', { exact: true }).fill('2026-10-31');
  await notice.getByRole('button', { name: 'Save resignation notice', exact: true }).click();
  await expect(notice).toBeHidden();
  await expect(page.getByRole('region', { name: 'Payroll resignation notices' }).getByRole('row', { name: /Alex Morgan/ })).toBeVisible();
  expect(await page.evaluate(({ employeeId, storageKey }) => {
    const employee = JSON.parse(localStorage.getItem(storageKey)!).employees.find((person: { id: string }) => person.id === employeeId);
    return employee.employmentEndedOn;
  }, { employeeId, storageKey })).toBeUndefined();

  async function process(month: string, period: string, view = false): Promise<PayrollGeneratedRow> {
    await page.goto('/#/payroll/process');
    await page.reload();
    const form = page.getByRole('form', { name: 'Payroll process', exact: true });
    await form.getByRole('checkbox', { name: 'HR Team', exact: true }).check();
    await choose(page, form, 'Payroll Month', month);
    await choose(page, form, 'Pay Type', 'Permanent Staff · PERMANENT');
    await form.getByRole('button', { name: 'Confirm', exact: true }).click();
    await form.getByRole('button', { name: 'Process', exact: true }).click();
    const result = page.getByRole('region', { name: 'Payroll process result' });
    await expect(result).toBeVisible();
    if (view) await result.getByRole('link', { name: 'View processed payroll', exact: true }).click();
    return page.evaluate(({ employeeId, period, storageKey }) => {
      const groups: PayrollGroup[] = JSON.parse(localStorage.getItem(storageKey)!).payrollGroups;
      const batch = groups.find(group => group.period === period && group.source === 'payroll-process');
      if (!batch || batch.status === 'Draft') throw new Error('Missing payroll snapshot');
      return batch.rows.find(row => row.employeeId === employeeId)!;
    }, { employeeId, period, storageKey });
  }

  const july = await process('July 2026', '2026-07', true);
  expect(july.taxNoticeProjection).toMatchObject({ remainingPeriods: 4, futureEarnings: 2790000, employmentEnd: '2026-10-31' });
  expect(july.taxSettlement).toMatchObject({ priorEarnings: 4500000, priorWithholding: 30000 });
  expect(july.incomeTax).toBe(49700);
  await page.getByRole('button', { name: /^View income tax details for Alex Morgan/ }).click();
  await expect(page.getByRole('dialog', { name: 'Myanmar income tax', exact: true })).toContainText('Remaining payroll periods, including this one');
  expect((await process('August 2026', '2026-08')).incomeTax).toBe(49700);
  expect((await process('September 2026', '2026-09')).incomeTax).toBe(49700);

  const pending = await process('October 2026', '2026-10');
  expect(pending.taxNoticeProjection).toBeNull();
  expect(pending.incomeTax).toBeNull();
  await page.goto('/#/employees/movement/termination');
  await page.getByRole('button', { name: 'Record movement', exact: true }).click();
  const movement = page.getByRole('dialog', { name: /^Record .*Termination/ });
  await selectStaff(movement);
  await movement.getByLabel('Effective date', { exact: true }).fill('2026-10-16');
  await movement.getByRole('button', { name: 'Save movement', exact: true }).click();
  await expect(movement).toBeHidden();

  const final = await process('October 2026', '2026-10');
  expect(final.taxNoticeProjection).toBeUndefined();
  expect(final.actualPay).toBeLessThan(850000);
  expect(final.taxSettlement).toMatchObject({ priorEarnings: 7290000, priorWithholding: 179100 });
  expect(final.incomeTax).toBe(Math.round(((7290000 + final.grossPay!) * 0.8 - 2000000) * 0.05 - 179100));

  await page.evaluate(storageKey => {
    const data = JSON.parse(localStorage.getItem(storageKey)!);
    data.payrollGroups = data.payrollGroups.filter((group: PayrollGroup) => group.period !== '2026-07');
    localStorage.setItem(storageKey, JSON.stringify(data));
  }, storageKey);
  const incomplete = await process('October 2026', '2026-10');
  expect(incomplete.taxSettlement).toBeNull();
  expect(incomplete.incomeTax).toBeNull();

  await page.evaluate(({ employeeId, storageKey }) => {
    const data = JSON.parse(localStorage.getItem(storageKey)!);
    data.payrollTaxAdjustments.push({ employeeId, from: '2026-10-01', to: '2026-10-31', amount: 18500, remark: 'Reviewed final tax' });
    localStorage.setItem(storageKey, JSON.stringify(data));
  }, { employeeId, storageKey });
  expect(await process('October 2026', '2026-10')).toMatchObject({ taxAdjusted: true, incomeTax: 18500 });
});

async function seedAnnualReports(page: Page) {
  await page.goto('/#/overview');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const alex = data.employees.find((person: { id: string }) => person.id === 'EMP-0248');
    alex.staffNo = '248';
    const salaryRow: PayrollGeneratedRow = {
      employeeId: alex.id, staffNo: '248', name: 'Alex Morgan', department: 'HR Team', role: 'HR Executive', shiftCode: 'Day',
      currency: 'MMK', payType: 'Permanent Staff', salary: 850000, actualPay: 725000, workingDays: 14, allowance: 80000,
      deduction: 25000, lateDeduction: 0, unpaidLeaveDeduction: 0, grossPay: 805000, incomeTax: 1200, netPay: 769800,
      overtimePay: 0, ssbEmployee: 6000, saving: 3000,
    };
    const otherStaff = { ...salaryRow, employeeId: 'EMP-0102', staffNo: '102', name: 'Sarah Chen', incomeTax: null };
    const unrelated = { ...salaryRow, employeeId: 'EMP-0302', staffNo: '302', name: 'Mia Parker', department: 'Admin Team', incomeTax: 5000 };
    const periods = [
      { period: '2026-08', end: '31', status: 'Published', rows: [salaryRow, unrelated] },
      { period: '2026-09', end: '30', status: 'Published', rows: [
        { ...salaryRow, actualPay: 850000, workingDays: 22, grossPay: 930000, incomeTax: 2000, netPay: 894000 }, otherStaff,
      ] },
      { period: '2026-10', end: '31', status: 'Generated', rows: [{ ...salaryRow, incomeTax: 99000 }] },
    ];
    data.payrollGroups = periods.map(({ period, end, status, rows }) => ({
      id: `annual-test-${period}`, period, status, ownerId: 'workspace-admin', name: 'Annual report test payroll', notes: '',
      from: `${period}-01`, to: `${period}-${end}`, generatedAt: `${period}-${end}T09:00:00Z`,
      ...(status === 'Published' ? { publishedAt: `${period}-${end}T10:00:00Z` } : {}),
      employeeIds: rows.map(row => row.employeeId), rows,
    }));
    localStorage.setItem(key, JSON.stringify(data));
  });
}

test('Tax Report By Financial Year previews the legacy tax matrix and monthly tax graph from published payroll', async ({ page }) => {
  await seedAnnualReports(page);
  await page.goto('/#/payroll/reports/tax-financial-year');
  await page.reload();
  const filters = page.getByRole('form', { name: 'Payroll report filters' });
  const preview = page.getByRole('region', { name: 'Payroll report preview', exact: true });
  await expect(preview).toHaveCount(0);
  await choose(page, filters, 'Department', 'HR Team');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.getByRole('img', { name: 'Company logo' })).toBeVisible();
  await expect(preview.getByRole('columnheader')).toHaveText(['Staff No', 'Full Name', 'Department', 'August 2026', 'September 2026', 'Total']);
  await expect(preview.getByRole('row', { name: /Alex Morgan/ }).getByRole('cell')).toHaveText(['248', 'Alex Morgan', 'HR Team', '1200', '2000', '3200']);
  await expect(preview.getByRole('row', { name: /Sarah Chen/ })).toContainText('Needs review');
  await expect(preview.getByRole('row', { name: /Mia Parker/ })).toHaveCount(0);
  await expect(preview.getByRole('row', { name: /^Total/ })).toContainText('1200');

  await choose(page, filters, 'View By', 'Graph');
  await expect(preview).toHaveCount(0);
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.locator('[aria-label="Tax by Payroll Month"]')).toBeVisible();
  await expect(preview.getByRole('columnheader')).toHaveText(['Payroll Month', 'Tax']);
  await expect(preview.getByRole('row', { name: /August 2026/ })).toContainText('1200');
  await expect(preview.getByRole('row', { name: /September 2026/ })).toContainText('Needs review');
});

test('Payslip For Whole Year filters published staff history by month range and exports the matching totals', async ({ page }) => {
  await seedAnnualReports(page);
  await page.goto('/#/payroll/reports/payslip-whole-year');
  await page.reload();
  const filters = page.getByRole('form', { name: 'Payroll report filters' });
  const preview = page.getByRole('region', { name: 'Payroll report preview', exact: true });
  await expect(preview).toHaveCount(0);
  await choose(page, filters, 'Department', 'HR Team');
  await choose(page, filters, 'From Payroll Month', 'August 2026');
  await choose(page, filters, 'To Payroll Month', 'October 2026');
  await choose(page, filters, 'Pay Type', 'Permanent Staff');
  await choose(page, filters, 'Currency', 'MMK');
  await choose(page, filters, 'From Staff No', '248 · Alex Morgan');
  await choose(page, filters, 'To Staff No', '248 · Alex Morgan');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.getByRole('heading', { name: 'Alex Morgan · 248', exact: true })).toBeVisible();
  await expect(preview.getByRole('heading', { name: /Sarah Chen/ })).toHaveCount(0);
  await expect(preview.getByRole('row', { name: /01\/10\/2026/ })).toHaveCount(0);
  const totals = preview.getByRole('row', { name: /^Total/ });
  await expect(totals.getByRole('cell', { name: '1575000', exact: true })).toBeVisible();
  await expect(totals.getByRole('cell', { name: '3200', exact: true })).toBeVisible();
  await expect(totals.getByRole('cell', { name: '1669800', exact: true })).toBeVisible();

  for (const [format, extension] of [['Excel', '.xlsx'], ['PDF', '.pdf'], ['Word', '.docx']]) {
    await preview.getByRole('button', { name: 'Export', exact: true }).click();
    const downloading = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: format, exact: true }).click();
    const file = await downloading;
    expect(file.suggestedFilename()).toBe(`payroll-payslip-whole-year-2026-08-01-2026-10-31${extension}`);
    if (format === 'Excel') {
      const cells = (await readSheet((await file.path())!)).flat();
      expect(cells).toEqual(expect.arrayContaining(['ACE', 'Alex Morgan · 248', 'Basic Pay', 'Actual Pay', 1575000, 3200, 1669800]));
      expect(cells).not.toContain('Sarah Chen');
    }
  }
});

test('SSC Listing uses scoped published contribution snapshots and exports the same totals', async ({ page }) => {
  await page.goto('/#/overview');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const company = data.organizationGroups.find((group: { kind: string }) => group.kind === 'company');
    const secondCompany = 'ssc-sample-company';
    data.organizationGroups.push({ ...company, id: secondCompany, name: 'RIV', description: 'Riverstone Demo' });
    data.organization.push({ name: 'Riverstone Warehouse', description: 'Riverstone Warehouse', parentId: secondCompany });
    const group = data.payrollGroups.find((entry: { id: string }) => entry.id === 'demo-payroll-2026-09');
    const row = group.rows[0];
    const worker = { ...row, employeeId: 'ssc-worker', staffNo: '45', name: 'Morgan Reed', department: 'Riverstone Warehouse',
      role: 'Warehouse Associate', ssbNumber: 'DEMO-SSC-045', ssbEmployee: 4900, ssbEmployer: 7350 };
    data.payrollGroups.push({ ...group, id: 'ssc-sample-riverstone-payroll', name: 'Riverstone September Payroll',
      employeeIds: ['ssc-worker', 'ssc-worker-unrecorded'], departments: ['Riverstone Warehouse'], rows: [worker,
        { ...worker, employeeId: 'ssc-worker-unrecorded', staffNo: '46', name: 'Dana George', ssbEmployee: null, ssbEmployer: null }],
    });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();

  const sidebar = page.getByRole('navigation', { name: 'Workspace modules' });
  await sidebar.getByRole('button', { name: 'Payroll', exact: true }).click();
  await sidebar.getByRole('button', { name: 'Payroll Report', exact: true }).click();
  await sidebar.getByRole('link', { name: 'SSC Listing', exact: true }).click();
  const filters = page.getByRole('form', { name: 'Payroll report filters' });
  const preview = page.getByRole('region', { name: 'Payroll report preview', exact: true });
  await expect(preview).toHaveCount(0);
  await expect(filters.getByText('Sample data')).toBeVisible();
  await choose(page, filters, 'Company', 'ACE');
  await choose(page, filters, 'Department', 'HR Team');
  await choose(page, filters, 'Payroll Date', '01/09/2026 – 30/09/2026');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.getByRole('img', { name: 'Company logo' })).toBeVisible();
  await expect(preview.getByRole('columnheader')).toHaveText(['Staff No', 'Staff Name', 'Department', 'Position', 'SSC No', 'Gross Pay', 'Employee', 'Employer', 'Total Contribution']);
  const employee = preview.getByRole('row', { name: /Sarah Chen/ });
  await expect(employee).toContainText('DEMO-SSC-101');
  await expect(employee.getByRole('cell', { name: '6000', exact: true })).toBeVisible();
  await expect(employee.getByRole('cell', { name: '9000', exact: true })).toBeVisible();
  await expect(preview.getByRole('row', { name: /^Total/ }).getByRole('cell', { name: '15000', exact: true })).toBeVisible();
  await expect(preview.getByRole('row', { name: /Morgan Reed|Mia Parker/ })).toHaveCount(0);

  for (const [format, extension] of [['Excel', '.xlsx'], ['PDF', '.pdf'], ['Word', '.docx']]) {
    await preview.getByRole('button', { name: 'Export', exact: true }).click();
    const downloading = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: format, exact: true }).click();
    const file = await downloading;
    expect(file.suggestedFilename()).toBe(`payroll-ssc-listing-2026-09-01-2026-09-30${extension}`);
    if (format === 'Excel') {
      const cells = (await readSheet((await file.path())!)).flat();
      expect(cells).toEqual(expect.arrayContaining(['ACE', 'DEMO-SSC-101', 6000, 9000, 15000]));
      expect(cells).not.toContain('Morgan Reed');
    }
  }

  await choose(page, filters, 'Company', 'Riverstone Demo');
  await expect(preview).toHaveCount(0);
  await choose(page, filters, 'Department', 'Riverstone Warehouse');
  await choose(page, filters, 'Payroll Date', '01/09/2026 – 30/09/2026');
  await filters.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.getByRole('row', { name: /Morgan Reed/ })).toContainText('12250');
  await expect(preview.getByRole('row', { name: /Sarah Chen|Dana George/ })).toHaveCount(0);
});

test('Insurance Deduction Listing groups saved amounts and keeps untyped history out of type-filtered exports', async ({ page }) => {
  await page.goto('/#/payroll/reports/insurance-deduction');
  const filters = page.getByRole('form', { name: 'Payroll report filters' });
  const preview = page.getByRole('region', { name: 'Payroll report preview', exact: true });
  const run = () => filters.getByRole('button', { name: 'Preview', exact: true }).click();
  const sample = () => filters.getByRole('button', { name: 'Use sample filters', exact: true }).click();
  await expect(preview).toHaveCount(0);
  await sample();
  await expect(filters.getByRole('combobox', { name: 'From Month/Year', exact: true })).toHaveValue('August 2026');
  await run();
  const columns = ['Staff No', 'Staff Name', 'Position', 'Grade', 'Level Description', 'Insurance Type Description', 'Total Amount'];
  await expect(preview.getByRole('columnheader')).toHaveText(columns);
  await expect(preview.getByRole('row', { name: /Sarah Chen/ })).toContainText('Life Insurance');
  await expect(preview.getByRole('row', { name: /Sarah Chen/ }).getByRole('cell', { name: '19100', exact: true })).toBeVisible();

  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const sample = data.payrollGroups.find((group: PayrollGroup) => group.id === 'demo-payroll-insurance-2026-08');
    const salary = data.employees.find((employee: { id: string }) => employee.id === 'EMP-0102');
    salary.salary = 4000000;
    salary.role = 'Current HR Director';
    data.payrollInsuranceTypes.find((type: { id: string }) => type.id === 'life-insurance').name = 'Current Insurance Label';
    const { insuranceItems: _breakdown, ...row } = sample.rows[0];
    const legacy = { ...row, employeeId: 'EMP-0248', staffNo: '248', name: 'Alex Morgan', role: 'HR Executive',
      grade: 'Grade as of September', insurance: 7654 };
    const outOfScope = { ...legacy, employeeId: 'EMP-0302', staffNo: '302', name: 'Mia Parker', department: 'Admin Team', insurance: 9167 };
    const historical = { ...sample, id: 'insurance-aggregate-history', period: '2026-09', from: '2026-09-01', to: '2026-09-30',
      departments: ['HR Team', 'Admin Team'], employeeIds: [legacy.employeeId, outOfScope.employeeId], rows: [legacy, outOfScope] };
    data.payrollGroups.push(historical, { ...historical, id: 'insurance-unpublished', status: 'Generated',
      employeeIds: ['EMP-0102'], rows: [{ ...sample.rows[0], insuranceItems: undefined, insurance: 98765 }] });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await choose(page, filters, 'Department', 'HR Team');
  await choose(page, filters, 'From Month/Year', 'August 2026');
  await choose(page, filters, 'To Month/Year', 'September 2026');
  await run();
  await expect(preview.getByText('August 2026 · MMK', { exact: true })).toBeVisible();
  await expect(preview.getByText('September 2026 · MMK', { exact: true })).toBeVisible();
  await expect(preview.getByRole('row', { name: /Sarah Chen/ })).toContainText('HR Manager');
  const legacyRow = preview.getByRole('row', { name: /Alex Morgan/ });
  await expect(legacyRow).toContainText('Combined insurance deduction (breakdown unavailable)');
  await expect(legacyRow.getByRole('cell', { name: '7654', exact: true })).toBeVisible();
  await expect(preview.getByRole('row', { name: /Mia Parker|98765/ })).toHaveCount(0);

  await choose(page, filters, 'Grade', 'Grade as of September');
  await run();
  await expect(legacyRow).toBeVisible();
  await expect(preview.getByRole('row', { name: /Sarah Chen/ })).toHaveCount(0);
  await choose(page, filters, 'Grade', 'All grades');
  await choose(page, filters, 'Insurance Type', 'Life Insurance');
  await run();
  await expect(legacyRow).toHaveCount(0);
  await choose(page, filters, 'Currency', 'MMK');
  await choose(page, filters, 'Position', 'HR Manager');
  await run();
  await expect(preview.getByRole('row', { name: /Sarah Chen/ }).getByRole('cell', { name: '19100', exact: true })).toBeVisible();
  await expect(legacyRow).toHaveCount(0);

  for (const [format, extension] of [['Excel', '.xlsx'], ['PDF', '.pdf'], ['Word', '.docx']]) {
    await preview.getByRole('button', { name: 'Export', exact: true }).click();
    const downloading = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: format, exact: true }).click();
    const file = await downloading;
    expect(file.suggestedFilename()).toBe(`payroll-insurance-deduction-2026-08-01-2026-09-30${extension}`);
    if (format === 'Excel') {
      const cells = (await readSheet((await file.path())!)).flat();
      expect(cells).toEqual(expect.arrayContaining(['ACE', ...columns, 'Sarah Chen', 'Life Insurance', 19100]));
      for (const excluded of ['Alex Morgan', 'Mia Parker', 'Current Insurance Label', 7654, 98765]) expect(cells).not.toContain(excluded);
    }
  }

  await choose(page, filters, 'Insurance Type', 'All insurance types');
  await choose(page, filters, 'Position', 'All positions');
  await choose(page, filters, 'From Staff No', '248 · Alex Morgan');
  await choose(page, filters, 'To Staff No', '248 · Alex Morgan');
  await run();
  await expect(legacyRow).toBeVisible();
  await expect(preview.getByRole('row', { name: /Sarah Chen/ })).toHaveCount(0);
});
