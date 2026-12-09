import { expect, test, type Page } from '@playwright/test';

async function chooseReportOption(page: Page, label: string, option: string) {
  const field = page.getByRole('combobox', { name: label, exact: true });
  await field.click();
  await field.fill(option);
  await page.getByRole('option', { name: option, exact: true }).click();
}

test('organization reports show saved contacts and preview dated staffing from recorded transfers', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const main = page.getByRole('main');
  await page.goto('/#/organization/listing');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const hr = data.organization.find((unit: { name: string }) => unit.name === 'HR Team');
    Object.assign(hr, { phone: '+95 1 555 0199', extension: '202', address: 'Building A' });
    const alex = data.employees.find((employee: { id: string }) => employee.id === 'EMP-0248');
    const sarah = data.employees.find((employee: { id: string }) => employee.id === 'EMP-0102');
    const before = { department: alex.department, role: alex.role, salary: alex.salary };
    alex.department = 'Water Section';
    alex.gender = 'Male';
    sarah.gender = 'Female';
    data.staffMovements.push({ id: 'report-transfer-alex', kind: 'transfer', employeeId: alex.id, date: '2026-11-15',
      order: '', notes: '', before, after: { ...before, department: alex.department } });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  const preview = main.getByRole('button', { name: 'Preview', exact: true });
  const exportButton = main.getByRole('button', { name: 'Export', exact: true });
  await expect(main.getByRole('table')).toHaveCount(0);
  await expect(exportButton).toHaveCount(0);
  await main.getByRole('searchbox', { name: 'Search organization units' }).fill('HR Team');
  await preview.click();
  await expect(main.getByRole('columnheader')).toHaveText(['Code', 'Description', 'Phone No', 'Auto Dial', 'Address']);
  await expect(main.getByRole('img', { name: 'Company logo', exact: true })).toHaveAttribute('src', '/ace-app-logo.png');
  await expect(main.getByText('ACE', { exact: true })).toBeVisible();
  const contact = main.getByRole('row', { name: /^HR Team / });
  await expect(contact).toContainText('+95 1 555 0199');
  await expect(contact).toContainText('202');
  await expect(contact).toContainText('Building A');
  await main.getByRole('searchbox', { name: 'Search organization units' }).fill('Admin Team');
  await expect(main.getByRole('table')).toHaveCount(0);
  await expect(exportButton).toHaveCount(0);
  await main.getByRole('tab', { name: 'Staff hierarchy', exact: true }).click();
  await preview.click();
  await expect(main.getByRole('columnheader', { name: 'Employee ID' })).toBeVisible();

  await page.goto('/#/organization/strength/organization');
  const requiredDate = main.getByLabel('Required Date', { exact: true });
  const table = main.getByRole('region', { name: 'Staff strength table' });
  const hrRow = table.getByRole('row', { name: /^HR Team / });
  await expect(table).toHaveCount(0);
  await chooseReportOption(page, 'Organization', 'HR Team');
  await requiredDate.fill('2026-11-14');
  await preview.click();
  await expect(table.getByRole('columnheader')).toHaveText(['Department', 'Actual', 'New', 'Termination', 'Transfer In', 'Transfer Out']);
  await expect(hrRow.getByRole('cell')).toHaveText(['HR Team', '2', '0', '0', '0', '0']);
  await requiredDate.fill('2026-11-18');
  await preview.click();
  await expect(hrRow.getByRole('cell')).toHaveText(['HR Team', '1', '0', '0', '0', '1']);
  await main.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(table).toHaveCount(0);

  await page.goto('/#/organization/strength/month');
  await requiredDate.fill('2026-11-14');
  await preview.click();
  await expect(table.getByRole('columnheader')).toHaveText(['Department', 'Male', 'Female', 'Total']);
  await expect(hrRow.getByRole('cell')).toHaveText(['HR Team', '1', '1', '2']);

  await page.goto('/#/organization/monthly');
  await chooseReportOption(page, 'Department', 'HR Team');
  await chooseReportOption(page, 'Payroll Month', 'November 2026');
  await expect(main.getByLabel('From Date', { exact: true })).toHaveValue('2026-11-01');
  await expect(main.getByLabel('To Date', { exact: true })).toHaveValue('2026-11-30');
  await preview.click();
  const monthlyPreview = main.getByRole('region', { name: 'Monthly report preview' });
  await expect(monthlyPreview.getByText('Approved overtime hours')).toBeVisible();
  await expect(monthlyPreview.getByText('Medical checkups')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

const monthlyWorkbookDepartments = [
  'Admin Team', 'HR Team', 'Housekeeping Team', 'Community Relation Dept', 'Locator Relation Team', 'Sales and Marketing Team',
  'Finance & Account Dept', 'Operations Department', 'Construction Team', 'Maintenance Team', 'Environment Section',
  'Power Section', 'Water Section', 'Plantation & Security Section', 'Plantation Section', 'Security Section',
];

async function loadMonthlyReportFixture(page: Page) {
  await page.goto('/#/organization/monthly');
  const key = 'people-hr-dashboard-v1';
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), key);
  await page.evaluate(({ key, departments }) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    const primaryCompany = data.organizationGroups.find((group: { kind: string }) => group.kind === 'company');
    data.organizationGroups.push({ ...primaryCompany, id: 'monthly-report-second-company', name: 'Second Presale Company', description: 'Second Presale Company' });
    data.organization = departments.map(name => ({ name, description: name, parentId: primaryCompany.id })).reverse();
    for (const name of ['Admin Team', 'Operations Department']) {
      const department = data.organization.find((unit: { name: string }) => unit.name === name);
      department.teams = [{ name: 'Operations Shift Team', description: 'Operations Shift Team', sections: [
        { name: 'Day Section', description: 'Day Section' },
      ] }];
    }
    data.organization.push({ name: 'Operations Dept', description: 'Operations Dept', parentId: 'monthly-report-second-company' });
    const membership = (department: string) => ({ department, team: 'Operations Shift Team', section: 'Day Section' });
    const requiredSampleIds = ['EMP-0301', 'EMP-0302'];
    const makeStaff = (department: string, index: number) => ({
      id: requiredSampleIds[index] ?? `MONTHLY-STAFF-${index + 1}`, staffNo: String(index + 1),
      name: `Monthly Demo ${index + 1}`, role: 'Associate', department,
      email: `monthly${index + 1}@studio.demo`, joined: '2026-01-01', shift: 'Day',
      classType: index === 7 || index % 2 === 0 ? 'Class A' : 'Class B', salary: 1_000, allowance: 0, deduction: 0,
      checkIn: '—', checkOut: '—', status: 'Absent',
    });
    const staff = departments.map((name, index) => ({ ...makeStaff(name, index),
      ...(index === 0 || index === 7 ? { organizationAssignment: membership(name) } : {}),
      ...(index === 9 ? { employmentEndedOn: '2026-10-31' } : {}),
    }));
    const transferred = makeStaff('HR Team', 16);
    const otherCompany = makeStaff('Operations Dept', 17);
    data.employees = [...staff, transferred, otherCompany];
    const after = { department: transferred.department, role: transferred.role, salary: transferred.salary };
    data.staffMovements = [{ id: 'monthly-report-transfer', kind: 'transfer', employeeId: transferred.id, date: '2026-11-01',
      order: 'TR-101', notes: '', before: { ...after, department: 'Operations Department' }, after }];

    function payRow(person: ReturnType<typeof makeStaff>, netPay: number, overtimePay: number, overtimeHours: number, currency = 'MMK') {
      return { employeeId: person.id, name: person.name, department: person.department, role: person.role,
        salary: person.salary, allowance: 0, deduction: 0, incomeTax: 0, grossPay: netPay, netPay, overtimePay, overtimeHours, currency };
    }
    const mainRows = staff.map((person, index) => payRow(person, index === 7 ? 125 : 1_000 * (index + 1),
      50 * (index + 1), (index + 1) / 2, index === 7 ? 'USD' : 'MMK'));
    const monthly = { ownerId: 'workspace-admin', status: 'Generated', notes: '', payType: 'Permanent Staff',
      period: '2026-10', from: '2026-10-01', to: '2026-10-31' };
    data.payrollGroups = [
      { ...monthly, id: 'monthly-check-main', name: 'October fixture', generatedAt: '2026-11-02T09:00:00Z',
        rows: [...mainRows, payRow(otherCompany, 90_000, 1_000, 8)], employeeIds: [...staff, otherCompany].map(item => item.id) },
      { ...monthly, id: 'monthly-check-previous', name: 'Prior snapshot', generatedAt: '2026-11-01T09:00:00Z',
        rows: [{ ...payRow(staff[0], 77_777, 0, 0), department: 'HR Team' }], employeeIds: [staff[0].id] },
      { ...monthly, id: 'monthly-check-partial', name: 'October partial date window', to: '2026-10-15', generatedAt: '2026-10-16T09:00:00Z',
        rows: [payRow(staff[0], 9_999, 70, 1.5)], employeeIds: [staff[0].id] },
      { ...monthly, id: 'monthly-check-september', name: 'September fixture', period: '2026-09', from: '2026-09-01', to: '2026-09-30',
        generatedAt: '2026-10-01T09:00:00Z', rows: [payRow(staff[0], 88_888, 700, 2)], employeeIds: [staff[0].id] },
    ];
    localStorage.setItem(key, JSON.stringify(data));
  }, { key, departments: monthlyWorkbookDepartments });
  await page.reload();
}

test('item 3 orders all 16 Workbook departments like Payroll Summary and totals only the selected October snapshot window', async ({ page }) => {
  test.setTimeout(60_000);
  await loadMonthlyReportFixture(page);
  const preview = page.getByRole('button', { name: 'Preview', exact: true });
  const salary = page.getByRole('region', { name: 'Total Salary by department table' });
  const metrics = page.getByRole('region', { name: 'Payroll, attendance and staff activity table' });
  const manpower = page.getByRole('region', { name: 'Manpower by department table' });
  const report = page.getByRole('region', { name: 'Monthly report preview' });
  await chooseReportOption(page, 'Payroll Month', 'October 2026');
  await preview.click();
  await expect(salary.locator('tbody tr td:nth-child(2)')).toHaveText([...monthlyWorkbookDepartments, 'Total']);
  await expect(salary.getByRole('row', { name: /Operations Department/ }).getByRole('cell')).toHaveText([
    '8', 'Operations Department', '1', '0', '125', '0', '4',
  ]);
  await expect(salary.locator('tbody tr').last().getByRole('cell')).toHaveText(['Not recorded', 'Total', '16', '128000', '125', '6400', '68']);
  await expect(metrics.getByRole('row', { name: /Basic salary in generated payroll/ })).toContainText('15,000 MMK');
  await expect(manpower.locator('tbody tr td:first-child')).toHaveText(monthlyWorkbookDepartments);
  await expect(report.getByRole('button', { name: 'Next page', exact: true })).toHaveCount(0);

  await page.evaluate(() => { window.print = () => { document.documentElement.dataset.printInvoked = 'true'; }; });
  await report.getByRole('button', { name: 'Print report', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-print-invoked', 'true');
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('form', { name: 'Monthly report filters' })).toBeHidden();
  await expect(report.getByRole('button')).toHaveCount(0);
  await expect(manpower.locator('tbody tr td:first-child')).toHaveText(monthlyWorkbookDepartments);
  await expect(manpower.getByRole('row', { name: /^Security Section / })).toBeVisible();
  await expect(salary.locator('tbody tr td:nth-child(2)')).toHaveText([...monthlyWorkbookDepartments, 'Total']);
  await page.emulateMedia({ media: 'screen' });

  await chooseReportOption(page, 'Department', 'HR Team');
  await preview.click();
  await expect(salary.getByRole('row', { name: /HR Team/ }).getByRole('cell')).toHaveText(['1', 'HR Team', '1', '2000', '0', '100', '1']);
  await expect(salary).not.toContainText('77777');

  const periodFilter = encodeURIComponent('2026-10:2026-10-01:2026-10-15');
  await page.goto(`/#/organization/monthly?period=${periodFilter}`);
  await page.reload();
  await expect(page.getByLabel('From Date', { exact: true })).toHaveValue('2026-10-01');
  await expect(page.getByLabel('To Date', { exact: true })).toHaveValue('2026-10-15');
  await preview.click();
  await expect(salary.locator('tbody tr').last().getByRole('cell')).toHaveText(['Not recorded', 'Total', '1', '9999', '0', '70', '1.5']);

  await page.goto('/#/payroll/reports/summary');
  await chooseReportOption(page, 'Department', 'All departments');
  await chooseReportOption(page, 'Payroll Month', 'October 2026');
  await chooseReportOption(page, 'Pay Type', 'Permanent Staff');
  await preview.click();
  const summary = page.getByRole('region', { name: 'Payroll report preview' });
  await expect(summary.locator('tbody tr td:nth-child(3)')).toHaveText(monthlyWorkbookDepartments.slice(0, 15));
  await summary.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(summary.locator('tbody tr td:nth-child(3)')).toHaveText([monthlyWorkbookDepartments[15]]);
});

test('item 4 counts Operations team and section staff by the report date, under the selected company and department', async ({ page }) => {
  test.setTimeout(60_000);
  await loadMonthlyReportFixture(page);
  const preview = page.getByRole('button', { name: 'Preview', exact: true });
  const operations = page.getByRole('region', { name: 'Operations manpower table' });
  await chooseReportOption(page, 'Payroll Month', 'October 2026');
  await preview.click();
  await expect(operations.getByRole('columnheader')).toHaveText(['Department', 'Class A', 'Class B', 'Total']);
  await expect(operations.locator('tbody tr').getByRole('cell')).toHaveText(['Operations Department', '6', '3', '9']);

  await chooseReportOption(page, 'Department', 'Operations Department');
  await preview.click();
  await expect(operations.locator('tbody tr').getByRole('cell')).toHaveText(['Operations Department', '2', '0', '2']);

  await chooseReportOption(page, 'Department', 'Admin Team');
  await preview.click();
  await expect(operations).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Manpower by department table' }).getByRole('columnheader')).toHaveText(['Department', 'Total staff']);

  await chooseReportOption(page, 'Company', 'Second Presale Company');
  await preview.click();
  await expect(operations.locator('tbody tr').getByRole('cell')).toHaveText(['Operations Department', '0', '1', '1']);
  await expect(page.getByRole('region', { name: 'Total Salary by department table' }).getByRole('row', { name: /Operations Dept/ })).toContainText('90000');

  const periodFilter = encodeURIComponent('2026-10:2026-10-01:2026-10-15');
  await page.goto(`/#/organization/monthly?period=${periodFilter}`);
  await page.reload();
  await preview.click();
  await expect(operations.locator('tbody tr').getByRole('cell')).toHaveText(['Operations Department', '6', '4', '10']);
});
