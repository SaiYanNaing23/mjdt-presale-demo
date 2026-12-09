import { expect, test } from '@playwright/test';
import type { Employee, LeaveRequest, PayrollGroup } from '../src/data';
import type { PerformanceData } from '../src/performance';

type SavedWorkspace = {
  demoEmployeeNamesVersion?: number;
  employees: Employee[];
  leaves: LeaveRequest[];
  payrollGroups: PayrollGroup[];
  performance: PerformanceData;
};

const workspaceKey = 'people-hr-dashboard-v1';

test('saved demo employee names migrate across linked records while custom profile details stay intact', async ({ page }) => {
  await page.goto('/#/employees');
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), workspaceKey);
  await page.evaluate(key => {
    const workspace: SavedWorkspace = JSON.parse(localStorage.getItem(key)!);
    delete workspace.demoEmployeeNamesVersion;

    const operator = workspace.employees.find(employee => employee.id === 'EMP-0301')!;
    Object.assign(operator, { name: 'Lin Wai', email: 'lin.wai@studio.demo', salary: 691_123 });
    const housekeeper = workspace.employees.find(employee => employee.id === 'EMP-0302')!;
    Object.assign(housekeeper, { name: 'Edited Demo Employee', email: 'edited.employee@example.test' });
    const communityOfficer = workspace.employees.find(employee => employee.id === 'EMP-0206')!;
    Object.assign(communityOfficer, { name: 'Thiri Aung', email: 'edited.community@example.test' });

    const appraisal = workspace.performance.appraisals.find(record => record.employeeId === operator.id)!;
    appraisal.employeeName = operator.name;
    appraisal.departmentGoal = 'Keep the saved staffing goal.';
    workspace.leaves.find(record => record.id === 'LR-0103')!.handover = 'Su Myat Noe';

    workspace.payrollGroups.push({
      id: 'PG-NAME-MIGRATION', ownerId: 'workspace-admin', name: 'Saved payroll snapshot', notes: '',
      period: '2026-11', employeeIds: [operator.id], status: 'Generated', generatedAt: '2026-11-30T00:00:00Z',
      rows: [{
        employeeId: operator.id, name: operator.name, department: operator.department, role: operator.role,
        salary: 680_000, allowance: 0, deduction: 0, grossPay: 680_000, incomeTax: 0, netPay: 680_000,
      }],
    });
    localStorage.setItem(key, JSON.stringify(workspace));
  }, workspaceKey);

  const readSavedNames = () => page.evaluate(key => {
    const workspace: SavedWorkspace = JSON.parse(localStorage.getItem(key)!);
    const payroll = workspace.payrollGroups.find(group => group.id === 'PG-NAME-MIGRATION');
    return {
      version: workspace.demoEmployeeNamesVersion,
      operator: workspace.employees.find(employee => employee.id === 'EMP-0301'),
      housekeeper: workspace.employees.find(employee => employee.id === 'EMP-0302'),
      communityOfficer: workspace.employees.find(employee => employee.id === 'EMP-0206'),
      appraisal: workspace.performance.appraisals.find(record => record.employeeId === 'EMP-0301'),
      leave: workspace.leaves.find(record => record.id === 'LR-0103'),
      payroll: payroll?.status !== 'Draft' ? payroll?.rows[0] : undefined,
    };
  }, workspaceKey);

  await page.reload();
  await expect.poll(readSavedNames).toMatchObject({
    version: 1,
    operator: { id: 'EMP-0301', name: 'Liam Brooks', email: 'liam.brooks@studio.demo', salary: 691_123 },
    housekeeper: { id: 'EMP-0302', name: 'Edited Demo Employee', email: 'edited.employee@example.test' },
    communityOfficer: { id: 'EMP-0206', name: 'Chloe Bennett', email: 'edited.community@example.test' },
    appraisal: { employeeId: 'EMP-0301', employeeName: 'Liam Brooks', departmentGoal: 'Keep the saved staffing goal.' },
    leave: { id: 'LR-0103', employeeId: 'EMP-0256', handover: 'Sophie Carter' },
    payroll: { employeeId: 'EMP-0301', name: 'Liam Brooks', netPay: 680_000 },
  });
  await expect(page.getByRole('link', { name: 'Liam Brooks', exact: true })).toBeVisible();

  const migrated = await readSavedNames();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Liam Brooks', exact: true })).toBeVisible();
  await expect.poll(readSavedNames).toEqual(migrated);
});
