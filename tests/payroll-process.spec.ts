import { expect, test, type Locator, type Page } from '@playwright/test';

async function choose(region: Locator, label: string, value: string, option: string | RegExp = value) {
  const field = region.getByRole('combobox', { name: label, exact: true });
  await field.fill(value);
  await region.getByRole('option', { name: option, exact: typeof option === 'string' }).click();
}

async function selectPayroll(page: Page) {
  await page.goto('/#/payroll/process');
  const process = page.getByRole('form', { name: 'Payroll process', exact: true });
  await process.getByRole('checkbox', { name: 'HR Team', exact: true }).check();
  await choose(process, 'Payroll Month', 'November 2026');
  await choose(process, 'Pay Type', 'Permanent Staff', /Permanent Staff/);
  await expect(process.getByLabel('From Date', { exact: true })).toBeDisabled();
  await expect(process.getByLabel('To Date', { exact: true })).toBeDisabled();
  await expect(process.getByRole('button', { name: 'Process', exact: true })).toHaveCount(0);
  await process.getByRole('button', { name: 'Confirm', exact: true }).click();
  return process;
}

test('legacy Payroll Process picks up employee assignments and protects issued payslips on rerun', async ({ page }) => {
  await page.goto('/#/settings/payroll');
  await page.getByRole('button', { name: 'Add deduction type', exact: true }).click();
  const catalog = page.getByRole('dialog', { name: 'Add deduction type', exact: true });
  await catalog.getByRole('textbox', { name: 'Deduction type name', exact: true }).fill('Demo equipment charge');
  await catalog.getByRole('textbox', { name: 'Deduction Type Code', exact: true }).fill('EQUIP-DEMO');
  await catalog.getByRole('button', { name: 'Save deduction type', exact: true }).click();
  await expect(catalog).toBeHidden();

  await page.goto('/#/employees/profile/EMP-0248');
  await page.getByRole('tab', { name: 'Tax Information (Myanmar)', exact: true }).click();
  const savedAmounts = () => page.evaluate(() => {
    type Assignment = { amount: number };
    type Employee = { id: string; allowanceAssignments?: Assignment[]; deductionAssignments?: Assignment[] };
    const data = JSON.parse(localStorage.getItem('people-hr-dashboard-v1')!);
    const employee = (data.employees as Employee[]).find(person => person.id === 'EMP-0248')!;
    return {
      allowance: (employee.allowanceAssignments ?? []).map(entry => entry.amount),
      deduction: (employee.deductionAssignments ?? []).map(entry => entry.amount),
      insurance: (data.payrollInsuranceDeductions as (Assignment & { employeeId: string })[])
        .filter(entry => entry.employeeId === employee.id).map(entry => entry.amount),
    };
  });
  const beforeAssignments = await savedAmounts();
  await page.getByRole('button', { name: 'Add allowance', exact: true }).click();
  const allowance = page.getByRole('dialog', { name: 'Add allowance', exact: true });
  await choose(allowance, 'Allowance type', 'Travel Allowance', /Travel Allowance/);
  await allowance.getByRole('spinbutton', { name: 'Amount (MMK)', exact: true }).fill('12500');
  await allowance.getByLabel('Start Date', { exact: true }).fill('2026-11-01');
  await allowance.getByRole('button', { name: 'Add to draft', exact: true }).click();
  await expect(allowance).toBeHidden();

  await page.getByRole('button', { name: 'Add deduction', exact: true }).click();
  const deduction = page.getByRole('dialog', { name: 'Add deduction', exact: true });
  await choose(deduction, 'Deduction type', 'EQUIP-DEMO', /Demo equipment charge/);
  await deduction.getByRole('spinbutton', { name: 'Amount (MMK)', exact: true }).fill('7000');
  await deduction.getByLabel('Start Date', { exact: true }).fill('2026-11-01');
  await deduction.getByRole('button', { name: 'Add to draft', exact: true }).click();
  await expect(deduction).toBeHidden();

  await page.getByRole('button', { name: 'Add insurance deduction', exact: true }).click();
  const insurance = page.getByRole('dialog', { name: 'Add insurance deduction', exact: true });
  await choose(insurance, 'Insurance Type', 'Life Insurance');
  await choose(insurance, 'Insured Person', 'Spouse');
  await choose(insurance, 'Payroll Month', 'November 2026');
  await insurance.getByRole('spinbutton', { name: 'Amount or rate', exact: true }).fill('2300');
  await insurance.getByRole('button', { name: 'Add to draft', exact: true }).click();
  await expect(insurance).toBeHidden();
  await expect(page.getByRole('region', { name: 'Assigned payroll allowances', exact: true })).toContainText('12,500');
  await expect(page.getByRole('region', { name: 'Assigned payroll deductions', exact: true })).toContainText('7,000');
  await expect(page.getByRole('region', { name: 'Employee insurance deductions', exact: true })).toContainText('2,300');
  expect(await savedAmounts()).toEqual(beforeAssignments);
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect.poll(savedAmounts).toEqual({
    allowance: expect.arrayContaining([12500]),
    deduction: expect.arrayContaining([7000]),
    insurance: expect.arrayContaining([2300]),
  });

  let process = await selectPayroll(page);
  await expect(process.getByLabel('From Date', { exact: true })).toHaveValue('2026-11-01');
  await expect(process.getByLabel('To Date', { exact: true })).toHaveValue('2026-11-30');
  await process.getByRole('button', { name: 'Process', exact: true }).click();
  let result = page.getByRole('region', { name: 'Payroll process result', exact: true });
  await expect(result).toContainText('Payroll processing is completely successful.');
  await result.getByRole('link', { name: 'View processed payroll', exact: true }).click();
  const generated = page.getByRole('region', { name: 'Generated payroll table', exact: true });
  const alex = generated.getByRole('row', { name: /Alex Morgan/ });
  await expect(alex.getByRole('cell', { name: '12,500', exact: true })).toBeVisible();
  await expect(alex.getByRole('cell', { name: '7,000', exact: true })).toBeVisible();
  await expect(alex.getByRole('cell', { name: '2,300', exact: true })).toBeVisible();
  await expect(generated.getByRole('row', { name: /Sarah Chen/ }).getByRole('cell', { name: '12,500', exact: true })).toHaveCount(0);
  await expect(generated.getByRole('row', { name: /Olivia Tan/ })).toHaveCount(0);

  await page.goto('/#/payroll/formula');
  const formula = page.getByRole('form', { name: 'Payroll formula setup', exact: true });
  await choose(formula, 'Pay Type', 'Permanent Staff');
  await formula.getByRole('checkbox', { name: 'Allowance', exact: true }).uncheck();
  await formula.getByRole('button', { name: 'Generate', exact: true }).click();

  process = await selectPayroll(page);
  await process.getByRole('button', { name: 'Process', exact: true }).click();
  result = page.getByRole('region', { name: 'Payroll process result', exact: true });
  await result.getByRole('link', { name: 'View processed payroll', exact: true }).click();
  await expect(alex).toBeVisible();
  await expect(alex.getByRole('cell', { name: '12,500', exact: true })).toHaveCount(0);
  await expect(alex.getByRole('cell', { name: '7,000', exact: true })).toBeVisible();
  const matchingRuns = () => page.evaluate(() => {
    const groups = JSON.parse(localStorage.getItem('people-hr-dashboard-v1')!).payrollGroups;
    return groups.filter((group: { source?: string; period: string; employeeIds: string[] }) =>
      group.source === 'payroll-process' && group.period === '2026-11' && group.employeeIds.includes('EMP-0248'));
  });
  await expect.poll(async () => (await matchingRuns()).length).toBe(1);
  await page.getByRole('button', { name: 'Publish payslips', exact: true }).click();
  await expect(page.getByRole('main').getByText('Published', { exact: true })).toBeVisible();
  const [published] = await matchingRuns();
  expect(published.rows.find((row: { employeeId: string }) => row.employeeId === 'EMP-0248')).toMatchObject({
    insurance: 2300,
    insuranceItems: [{ typeId: 'life-insurance', typeCode: 'Life Insurance', typeName: 'Life Insurance',
      insuredPerson: 'Spouse', amount: 2300 }],
  });

  process = await selectPayroll(page);
  await process.getByRole('button', { name: 'Process', exact: true }).click();
  await expect(process.getByRole('alert')).toContainText('Payslips have already been issued');
  expect(await matchingRuns()).toEqual([published]);
});
