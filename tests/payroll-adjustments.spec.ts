import { expect, test, type Locator } from '@playwright/test';
import { employeePayrollBreakdown, initialEmployees, initialPayrollAllowanceTypes, type PayrollAdjustment } from '../src/data';

async function selectOption(dialog: Locator, name: string, search: string, option: string | RegExp = search) {
  const field = dialog.getByRole('combobox', { name, exact: true });
  await field.click();
  await field.fill(search);
  await dialog.getByRole('option', { name: option }).click();
}

test('employee assignments use their effective dates and monthly adjustments only affect the selected staff and period', () => {
  const employee = {
    ...initialEmployees.find(person => person.id === 'EMP-0248')!,
    allowanceAssignments: [{ typeId: 'travel-allowance', amount: 12000, startDate: '2026-11-01',
      changedAmount: 24000, targetDate: '2026-12-01' }],
    deductionAssignments: [{ typeId: 'uniform', amount: 5000, startDate: '2026-11-01' }],
  };
  const allowances = initialPayrollAllowanceTypes;
  const deductions = [{ id: 'uniform', name: 'Uniform deduction' }];
  const adjustments: PayrollAdjustment[] = [
    { id: 'november', employeeId: employee.id, kind: 'allowance', typeId: 'travel-allowance', month: '2026-11', amount: 7000, additionalAmount: 500 },
    { id: 'december', employeeId: employee.id, kind: 'deduction', typeId: 'uniform', month: '2026-12', amount: 1000, additionalAmount: 500 },
    { id: 'other', employeeId: 'EMP-0102', kind: 'allowance', typeId: 'travel-allowance', month: '2026-11', amount: 32000, additionalAmount: 0 },
  ];
  expect(employeePayrollBreakdown(employee, allowances, deductions, { period: '2026-10', to: '2026-10-31', adjustments }))
    .toMatchObject({ allowance: 80000, deduction: 25000 });
  expect(employeePayrollBreakdown(employee, allowances, deductions, { period: '2026-11', to: '2026-11-20', adjustments }))
    .toMatchObject({ allowance: 99500, deduction: 30000, oneTimeAllowance: 7500 });
  expect(employeePayrollBreakdown(employee, allowances, deductions, { period: '2026-12', to: '2026-12-20', adjustments }))
    .toMatchObject({ allowance: 104000, deduction: 31500, oneTimeAllowance: 0 });
  const attendanceAllowances = allowances.map(type => ({ ...type, payMethod: 'Multiply By Attendance Day' as const }));
  expect(employeePayrollBreakdown(employee, attendanceAllowances, deductions, {
    period: '2026-11', to: '2026-11-20', adjustments, attendanceDays: 3,
  })).toMatchObject({ allowance: 123500, oneTimeAllowance: 7500 });
  expect(employeePayrollBreakdown(employee, allowances.map(type => ({ ...type, includeInPayroll: false })), deductions, {
    period: '2026-11', to: '2026-11-20', adjustments,
  })).toMatchObject({ allowance: 80000, oneTimeAllowance: 0 });
});

test('the allowance type catalog supplies the amount and pay method for employee assignments', async ({ page }) => {
  await page.goto('/#/settings/payroll');
  const catalog = page.getByRole('region', { name: 'Payroll allowance types', exact: true });
  for (const name of ['Allowance Type Code', 'Allowance Type Description', 'IncludeInPayroll', 'Pay Method', 'Created Date', 'Updated Date']) {
    await expect(catalog.getByRole('columnheader', { name, exact: true })).toBeVisible();
  }
  await catalog.getByRole('button', { name: 'Add allowance type', exact: true }).click();
  const type = page.getByRole('dialog', { name: 'Add allowance type', exact: true });
  await type.getByRole('textbox', { name: 'Allowance type name', exact: true }).fill('Meal per attendance day');
  await type.getByRole('textbox', { name: 'Allowance Type Code', exact: true }).fill('MEAL-DAY');
  await type.getByRole('spinbutton', { name: 'Allowance Amount', exact: true }).fill('3000');
  await selectOption(type, 'Pay Method', 'Multiply By Attendance Day');
  await type.getByRole('button', { name: 'Save allowance type', exact: true }).click();
  await expect(type).toBeHidden();
  await expect(catalog.getByRole('row', { name: /MEAL-DAY.*Meal per attendance day/ })).toContainText('Multiply By Attendance Day');

  await page.goto('/#/employees/profile/EMP-0248');
  await page.getByRole('tab', { name: 'Tax Information (Myanmar)', exact: true }).click();
  await page.getByRole('button', { name: 'Add allowance', exact: true }).click();
  const allowance = page.getByRole('dialog', { name: 'Add allowance', exact: true });
  await selectOption(allowance, 'Allowance type', 'MEAL-DAY', /Meal per attendance day/);
  await allowance.getByRole('button', { name: 'Add to draft', exact: true }).click();
  await expect(allowance).toBeHidden();
  await expect(page.getByRole('region', { name: 'Payroll allowances', exact: true }).getByRole('row', { name: /Meal per attendance day/ }))
    .toContainText('3,000');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await page.reload();
  await page.getByRole('tab', { name: 'Tax Information (Myanmar)', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Payroll allowances', exact: true }).getByRole('row', { name: /Meal per attendance day/ }))
    .toContainText('3,000');
});

test('employee fixed assignments and payroll monthly entries appear on their linked staff record', async ({ page }) => {
  const profile = '/#/employees/profile/EMP-0248';
  const taxTab = 'Tax Information (Myanmar)';
  await page.goto(profile);
  await page.getByRole('tab', { name: taxTab, exact: true }).click();
  await page.getByRole('button', { name: 'Add allowance', exact: true }).click();
  const fixed = page.getByRole('dialog', { name: 'Add allowance', exact: true });
  await selectOption(fixed, 'Allowance type', 'Travel Allowance');
  await fixed.getByRole('spinbutton', { name: 'Amount (MMK)', exact: true }).fill('12500');
  await fixed.getByLabel('Start Date', { exact: true }).fill('2026-11-01');
  await fixed.getByLabel('Target Date', { exact: true }).fill('2026-12-01');
  await fixed.getByRole('spinbutton', { name: 'Fixed Allowance Amount', exact: true }).fill('18000');
  await fixed.getByRole('button', { name: 'Add to draft', exact: true }).click();
  await expect(fixed).toBeHidden();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();

  await page.goto('/#/payroll/fixed-allowances');
  const fixedListing = page.getByRole('table', { name: 'Fixed Allowance Listing', exact: true });
  await expect(fixedListing.getByRole('columnheader', { name: 'Percentage of Basic Pay', exact: true })).toBeVisible();
  await expect(fixedListing.getByRole('row', { name: /Travel Allowance.*Alex Morgan/ })).toContainText('18,000');

  await page.goto('/#/payroll/allowances');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const monthly = page.getByRole('dialog', { name: 'Add Normal Allowance', exact: true });
  await selectOption(monthly, 'Staff No', 'Alex Morgan', /Alex Morgan/);
  await selectOption(monthly, 'Allowance Type', 'Travel Allowance');
  await monthly.getByRole('spinbutton', { name: 'Amount', exact: true }).fill('7000');
  await monthly.getByRole('spinbutton', { name: 'Additional Amount', exact: true }).fill('500');
  await monthly.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(monthly).toBeHidden();
  await expect(page.getByRole('table', { name: 'Normal Allowance Listing', exact: true })
    .getByRole('row', { name: /Alex Morgan.*Travel Allowance/ })).toContainText('7,500');

  await page.goto(profile);
  await page.getByRole('tab', { name: taxTab, exact: true }).click();
  const adjustments = page.getByRole('region', { name: 'Monthly payroll adjustments', exact: true });
  await expect(adjustments.getByRole('row', { name: /November 2026.*Travel Allowance/ })).toContainText('7,500');
});
