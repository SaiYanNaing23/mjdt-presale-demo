import { expect, test } from '@playwright/test';

test('report staff filters use numeric Staff No order', async ({ page }) => {
  await page.goto('/#/overview');
  const storeKey = 'people-hr-dashboard-v1';
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), storeKey);
  await page.evaluate(key => {
    const state = JSON.parse(localStorage.getItem(key)!);
    state.employees.find((person: { id: string }) => person.id === 'EMP-0248').staffNo = '100';
    state.employees.find((person: { id: string }) => person.id === 'EMP-0102').staffNo = '2';
    localStorage.setItem(key, JSON.stringify(state));
  }, storeKey);
  await page.reload();

  const reports = [
    { path: 'attendance/reports?report=attendance-board&department=HR%20Team', label: 'From Staff No.' },
    { path: 'attendance/checking', label: 'Staff No' },
    { path: 'leave/reports?report=leave-by-staff', label: 'From Staff No' },
    { path: 'employees/staff-report/service', label: 'Staff no.' },
    { path: 'employees/staff-report/detail', label: 'Staff No' },
    { path: 'payroll/reports/monthly-tax', label: 'From Staff No' },
    { path: 'overtime/reports?report=overtime-detail', label: 'From Staff No' },
  ];
  for (const { path, label } of reports) {
    await page.goto('/#/' + path);
    await page.getByRole('combobox', { name: label, exact: true }).click();
    await expect(page.getByRole('option', { name: /Alex Morgan|Sarah Chen/ })).toHaveText([
      /Sarah Chen/, /Alex Morgan/,
    ]);
  }
});
