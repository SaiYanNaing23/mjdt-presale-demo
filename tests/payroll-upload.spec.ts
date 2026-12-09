import { expect, test, type Locator } from '@playwright/test';
import { readSheet } from 'read-excel-file/node';
import writeXlsxFile from 'write-excel-file/node';
import { employeePayrollBreakdown, initialEmployees, initialPayrollAllowanceTypes, type PayrollAdjustment } from '../src/data';
import { parsePayrollAdjustmentSheet, payrollAdjustmentHeaders } from '../src/lib/payroll-adjustment-workbook';

async function chooseOption(form: Locator, field: string, search: string) {
  const input = form.getByRole('combobox', { name: field, exact: true });
  await input.click();
  await input.fill(search);
  await form.getByRole('option', { name: new RegExp(search, 'i') }).click();
}

async function workbook(entries: readonly [string, number][]) {
  const rows = entries.map(([staffNo, amount], index) => [index + 1, staffNo, '', '', amount]);
  return { name: 'test-adjustments.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: await writeXlsxFile([[...payrollAdjustmentHeaders], ...rows]).toBuffer() };
}

test('payroll workbooks reject duplicate staff and ambiguous numbers before saving', () => {
  const result = parsePayrollAdjustmentSheet([
    [...payrollAdjustmentHeaders],
    [1, '007', '', '', '1,000.00'],
    [2, 'EMP-7', '', '', 2000],
    [3, '011', '', '', 500],
    [4, 'EMP-7', '', '', 1.5],
  ], [
    { id: 'EMP-7', staffNo: '007' },
    { id: 'EMP-11', staffNo: '011' },
    { id: 'EMP-12', staffNo: '011' },
  ]);
  expect(result.rows).toEqual([{ employeeId: 'EMP-7', amount: 1000 }]);
  expect(result.issues.map(item => item.row)).toEqual([3, 4, 5]);
});

test('uploaded entries feed only an overlapping payroll range in the target month', () => {
  const employee = initialEmployees.find(person => person.id === 'EMP-0248')!;
  const adjustments: PayrollAdjustment[] = [{
    id: 'upload', kind: 'allowance', employeeId: employee.id, typeId: 'travel-allowance', month: '2026-11',
    amount: 3250, additionalAmount: 0, upload: { from: '2026-10-21', to: '2026-11-20' },
  }];
  expect(employeePayrollBreakdown(employee, initialPayrollAllowanceTypes, [], {
    period: '2026-11', from: '2026-11-01', to: '2026-11-30', adjustments,
  }).oneTimeAllowance).toBe(3250);
  expect(employeePayrollBreakdown(employee, initialPayrollAllowanceTypes, [], {
    period: '2026-11', from: '2026-11-21', to: '2026-11-30', adjustments,
  }).oneTimeAllowance).toBe(0);
});

test('allowance upload previews and replaces a workbook without changing the manual staff entry', async ({ page }) => {
  await page.goto('/#/payroll/allowances');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const manual = page.getByRole('dialog', { name: 'Add Normal Allowance', exact: true });
  await chooseOption(manual, 'Staff No', 'Alex Morgan');
  await chooseOption(manual, 'Allowance Type', 'Travel Allowance');
  await manual.getByRole('spinbutton', { name: 'Amount', exact: true }).fill('1000');
  await manual.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(manual).toBeHidden();

  await page.goto('/#/payroll/allowance-upload-by-type');
  const templateDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download sample Excel', exact: true }).click();
  const sample = await templateDownload;
  expect(sample.suggestedFilename()).toBe('allowance-upload-by-type-template.xlsx');
  expect(await readSheet(await sample.path())).toEqual([[...payrollAdjustmentHeaders]]);
  const form = page.getByRole('form', { name: 'Allowance upload filters', exact: true });
  await chooseOption(form, 'Department', 'HR Team');
  await chooseOption(form, 'Allowance Type', 'Travel Allowance');
  await form.getByLabel('From Date', { exact: true }).fill('2026-10-21');
  await form.getByLabel('To Date', { exact: true }).fill('2026-11-20');
  const file = form.getByLabel('File Upload', { exact: true });
  await file.setInputFiles(await workbook([['EMP-0248', 3250], ['EMP-0115', 5000]]));
  await form.getByRole('button', { name: 'Upload', exact: true }).click();
  const preview = page.getByRole('region', { name: 'Workbook preview', exact: true });
  await expect(preview.getByRole('alert')).toContainText('selected department');
  await expect(preview.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();

  await file.setInputFiles(await workbook([['EMP-0248', 3250]]));
  await form.getByRole('button', { name: 'Upload', exact: true }).click();
  for (const header of payrollAdjustmentHeaders) await expect(preview.getByRole('columnheader', { name: header, exact: true })).toBeVisible();
  await expect(preview.getByRole('row', { name: /Alex Morgan/ })).toContainText('3,250');
  await preview.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(preview).toBeHidden();

  await file.setInputFiles(await workbook([['EMP-0248', 4000]]));
  await form.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(preview.getByText('Save updates 1 previously uploaded amount for these dates.')).toBeVisible();
  await preview.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(preview).toBeHidden();

  await page.goto('/#/payroll/allowances');
  const listing = page.getByRole('table', { name: 'Normal Allowance Listing', exact: true });
  const rows = listing.getByRole('row', { name: /Alex Morgan/ });
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: 'Uploaded' })).toContainText('4,000');
  await expect(rows.filter({ hasNotText: 'Uploaded' })).toContainText('1,000');
});

test('deduction upload saves its selected type with the same staff workbook layout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/settings/payroll');
  await page.getByRole('button', { name: 'Add deduction type', exact: true }).click();
  const catalog = page.getByRole('dialog', { name: 'Add deduction type', exact: true });
  await catalog.getByRole('textbox', { name: 'Deduction type name', exact: true }).fill('Uniform deduction');
  await catalog.getByRole('button', { name: 'Save deduction type', exact: true }).click();
  await expect(catalog).toBeHidden();

  await page.goto('/#/payroll/deduction-upload-by-type');
  const form = page.getByRole('form', { name: 'Deduction upload filters', exact: true });
  await chooseOption(form, 'Department', 'HR Team');
  await chooseOption(form, 'Deduction Type', 'Uniform deduction');
  await form.getByLabel('From Date', { exact: true }).fill('2026-11-01');
  await form.getByLabel('To Date', { exact: true }).fill('2026-11-30');
  await form.getByLabel('File Upload', { exact: true }).setInputFiles(await workbook([['EMP-0248', 2500]]));
  await form.getByRole('button', { name: 'Upload', exact: true }).click();
  const preview = page.getByRole('region', { name: 'Workbook preview', exact: true });
  await expect(preview.getByRole('row', { name: /Alex Morgan/ })).toContainText('2,500');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await preview.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(preview).toBeHidden();

  await page.goto('/#/payroll/deductions');
  const listing = page.getByRole('table', { name: 'Normal Deduction Listing', exact: true });
  await expect(listing.getByRole('row', { name: /Uniform deduction.*Alex Morgan/ })).toContainText('2,500');
});

test('fixed allowance Excel saves an effective-dated recurring amount on the employee', async ({ page }) => {
  await page.goto('/#/payroll/fixed-allowance-upload');
  const form = page.getByRole('form', { name: 'Fixed Allowance upload filters', exact: true });
  await chooseOption(form, 'Department', 'HR Team');
  await chooseOption(form, 'Fixed Allowance Type', 'Travel Allowance');
  await form.getByLabel('Effective Date', { exact: true }).fill('2026-11-01');
  await form.getByLabel('File Upload', { exact: true }).setInputFiles(await workbook([['EMP-0248', 12_345]]));
  await form.getByRole('button', { name: 'Upload', exact: true }).click();
  const preview = page.getByRole('region', { name: 'Workbook preview', exact: true });
  await expect(preview.getByRole('row', { name: /Alex Morgan/ })).toContainText('12,345');
  await preview.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(preview).toBeHidden();

  await page.goto('/#/employees/profile/EMP-0248');
  await page.reload();
  await page.getByRole('tab', { name: 'Tax Information (Myanmar)', exact: true }).click();
  const allowances = page.getByRole('region', { name: 'Assigned payroll allowances', exact: true });
  const travel = allowances.getByRole('row', { name: /Travel Allowance/ });
  await expect(travel).toContainText('12,345');
  await expect(travel).toContainText('01/11/2026');
});
