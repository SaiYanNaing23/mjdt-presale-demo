import { expect, test, type Locator, type Page } from '@playwright/test';
import { applyPayrollHistoryPatch } from '../src/payrollProcess';
import { calculatePayrollSsb, prepareSsbRateDraft, type SsbRateDraft } from '../src/payrollSsb';

async function choose(fieldset: Locator, label: string, search: string, option: string | RegExp = search) {
  await fieldset.getByRole('combobox', { name: label, exact: true }).fill(search);
  await fieldset.getByRole('option', { name: option, exact: typeof option === 'string' }).click();
}

async function processNovember(page: Page) {
  await page.goto('/#/payroll/process');
  const form = page.getByRole('form', { name: 'Payroll process', exact: true });
  await form.getByRole('checkbox', { name: 'HR Team', exact: true }).check();
  await choose(form, 'Payroll Month', 'November 2026');
  await choose(form, 'Pay Type', 'Permanent Staff', /Permanent Staff/);
  await form.getByRole('button', { name: 'Confirm', exact: true }).click();
  await form.getByRole('button', { name: 'Process', exact: true }).click();
  await page.getByRole('link', { name: 'View processed payroll', exact: true }).click();
  return page.getByRole('region', { name: 'Generated payroll table', exact: true });
}

test('SSB uses the matching Basic Pay band and stays separate from gross and ordinary deductions', () => {
  const rate: SsbRateDraft = {
    currencyId: 'MMK', mode: 'amount',
    bands: [
      { lowerLimit: 0, upperLimit: 500000, employee: 7000, employer: 10000 },
      { lowerLimit: 500001, upperLimit: 850000, employee: 15000, employer: 25000 },
    ],
  };
  expect(prepareSsbRateDraft(rate)).toEqual(rate);
  expect(calculatePayrollSsb(rate, 500000)).toEqual({ ssbEmployee: 7000, ssbEmployer: 10000 });
  expect(calculatePayrollSsb(rate, 850001)).toBeUndefined();
  expect(prepareSsbRateDraft({ ...rate, bands: [...rate.bands, {
    lowerLimit: 850000, upperLimit: 1000000, employee: 14000, employer: 21000,
  }] })).toMatch(/cannot overlap/);
  expect(calculatePayrollSsb({ ...rate, mode: 'percentage', bands: [{
    lowerLimit: 500001, upperLimit: 850000, employee: 2, employer: 3,
  }] }, 750001)).toEqual({ ssbEmployee: 15000.02, ssbEmployer: 22500.03 });
  const row = {
    employeeId: 'EMP-TEST', name: 'Demo Employee', department: 'HR Team', role: 'Associate',
    salary: 850000, allowance: 80000, deduction: 25000, grossPay: 930000, incomeTax: 28017,
    ssbEmployee: 17000, ssbEmployer: 25500, netPay: 859983,
  };
  expect(applyPayrollHistoryPatch(row, { incomeTax: 29000 })).toMatchObject({
    grossPay: 930000, deduction: 25000, ssbEmployee: 17000, ssbEmployer: 25500, netPay: 859000,
  });
});

test('the saved SSB rate affects payroll only when staff and the formula include SSB', async ({ page }) => {
  await page.goto('/#/payroll/ssb-rates');
  await expect(page.getByRole('heading', { name: 'SSB Rate Listing', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const entry = page.getByRole('form', { name: 'SSB Rate Entry', exact: true });
  await choose(entry, 'Currency', 'MMK', /MMK/);
  await entry.getByRole('radio', { name: 'By Percentage', exact: true }).check();
  await entry.getByRole('button', { name: 'Add', exact: true }).click();
  await entry.getByRole('spinbutton', { name: 'Lower Limit', exact: true }).fill('0');
  await entry.getByRole('spinbutton', { name: 'Upper Limit', exact: true }).fill('5000000');
  await entry.getByRole('spinbutton', { name: 'Employee Percent', exact: true }).fill('2');
  await entry.getByRole('spinbutton', { name: 'Employer Percent', exact: true }).fill('3');
  await entry.getByRole('button', { name: 'Update', exact: true }).click();
  await entry.getByRole('button', { name: 'Save & View List', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('table', { name: 'SSB Rate Listing' }).getByRole('cell', { name: 'MMK', exact: true })).toBeVisible();

  await page.goto('/#/employees/profile/EMP-0248');
  const taxTab = page.getByRole('tab', { name: 'Tax Information (Myanmar)', exact: true });
  await taxTab.click();
  const taxForm = page.getByRole('tabpanel', { name: 'Tax Information (Myanmar)', exact: true });
  await taxForm.getByRole('checkbox', { name: 'SSB Status', exact: true }).check();
  await taxForm.getByRole('textbox', { name: 'SSB No', exact: true }).fill('DEMO-SSB-248');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await page.reload();
  await taxTab.click();
  await expect(taxForm.getByRole('checkbox', { name: 'SSB Status', exact: true })).toBeChecked();
  await expect(taxForm.getByRole('textbox', { name: 'SSB No', exact: true })).toHaveValue('DEMO-SSB-248');

  let payroll = await processNovember(page);
  const alex = payroll.getByRole('row', { name: /Alex Morgan/ });
  await expect(payroll.getByRole('columnheader', { name: 'SSB', exact: true })).toBeVisible();
  await expect(payroll.getByRole('columnheader', { name: 'Employer SSB', exact: true })).toBeVisible();
  await expect(alex.getByRole('cell', { name: '17,000', exact: true })).toBeVisible();
  await expect(alex.getByRole('cell', { name: '25,500', exact: true })).toBeVisible();
  await expect(alex.getByRole('cell', { name: '859,983', exact: true })).toBeVisible();
  await expect(payroll.getByRole('row', { name: /Sarah Chen/ }).getByRole('cell', { name: '17,000', exact: true })).toHaveCount(0);
  await alex.getByRole('button', { name: /View income tax details for Alex Morgan/ }).click();
  const taxDetails = page.getByRole('dialog', { name: 'Myanmar income tax' });
  await expect(taxDetails.getByText('Annual employee SSB', { exact: true })).toBeVisible();
  await expect(taxDetails.getByText('204,000', { exact: true })).toBeVisible();
  await taxDetails.getByRole('button', { name: 'Close', exact: true }).click();

  await page.goto('/#/payroll/formula');
  const formula = page.getByRole('form', { name: 'Payroll formula setup', exact: true });
  await choose(formula, 'Pay Type', 'Permanent Staff');
  await formula.getByRole('checkbox', { name: 'SSB', exact: true }).uncheck();
  await formula.getByRole('button', { name: 'Generate', exact: true }).click();
  payroll = await processNovember(page);
  await expect(payroll.getByRole('columnheader', { name: 'SSB', exact: true })).toHaveCount(0);
  await expect(payroll.getByRole('row', { name: /Alex Morgan/ }).getByRole('cell', { name: '876,133', exact: true })).toBeVisible();
});
