import { expect, test } from '@playwright/test';
import { initialDepartments, initialEmployees } from '../src/data';
import { applyPerformanceAction, initialPerformanceData, type PerformanceActor, type PerformanceAppraisalDraft } from '../src/performance';

test('a group appraisal run rejects the entire selection if any employee already has an appraisal', () => {
  const actor: PerformanceActor = {
    userId: 'workspace-admin', isWorkspaceAdmin: true, isAdministrator: true,
    employees: initialEmployees, departments: initialDepartments.map(department => department.name),
  };
  const cycleId = 'performance-fy-2026-27';
  const fresh: PerformanceAppraisalDraft = {
    cycleId, employeeId: 'EMP-0268', appraisalClass: 'Class B',
    departmentOfficerId: 'EMP-0183', hrOfficerId: 'EMP-0102', compensationApproverId: 'EMP-0102',
    preparerId: 'EMP-0183', managerId: 'EMP-0115', acknowledgerIds: [],
    departmentGoal: '', teamGoal: '', managerIncrement: false,
  };
  const existing = { ...fresh, employeeId: 'EMP-0301' };
  const count = initialPerformanceData.appraisals.length;
  expect(applyPerformanceAction(initialPerformanceData, { type: 'create-appraisals', drafts: [fresh, existing] }, actor))
    .toMatch(/Liam Brooks.*already has an appraisal/);
  expect(initialPerformanceData.appraisals).toHaveLength(count);
  expect(initialPerformanceData.appraisals.some(appraisal => appraisal.employeeId === fresh.employeeId && appraisal.cycleId === cycleId)).toBe(false);
});

test('one appraisal cycle starts and tracks selected employees from multiple departments', async ({ page }) => {
  await page.goto('/#/performance/cycles');
  await page.getByRole('button', { name: 'New cycle', exact: true }).click();
  const setup = page.getByRole('dialog', { name: 'New appraisal cycle', exact: true });
  await setup.getByLabel('Cycle name', { exact: true }).fill('Cross-department performance review');
  await setup.getByLabel('Start date', { exact: true }).fill('2026-12-01');
  await setup.getByLabel('End date', { exact: true }).fill('2026-12-31');
  await setup.getByRole('button', { name: 'Show scoring policy options', exact: true }).click();
  await page.getByRole('option', { name: 'People HR workbook appraisal', exact: true }).click();
  await setup.getByRole('button', { name: 'Save and select employees', exact: true }).click();

  const run = page.getByRole('dialog', { name: 'Create group appraisal run', exact: true });
  await expect(run.getByRole('combobox', { name: 'Appraisal cycle' })).toHaveValue('Cross-department performance review');
  await run.getByRole('checkbox', { name: 'Water Section', exact: true }).check();
  await run.getByRole('checkbox', { name: 'Community Relation Dept', exact: true }).check();
  const employeeSearch = run.getByRole('searchbox', { name: 'Search employees' });
  await employeeSearch.fill('EMP-0206');
  await run.getByRole('checkbox', { name: /Chloe Bennett.*EMP-0206/ }).check();
  await employeeSearch.fill('EMP-0301');
  await run.getByRole('checkbox', { name: /Liam Brooks.*EMP-0301/ }).check();
  await expect(run.getByRole('status')).toContainText('2 selected');
  for (const [role, employee] of [
    ['department officer', /Maya Wilson.*EMP-0183/],
    ['hr officer', /Sarah Chen.*EMP-0102/],
    ['compensation approver', /Sarah Chen.*EMP-0102/],
    ['department evaluator', /Emily Davis.*EMP-0268/],
    ['manager reviewer', /Daniel Lee.*EMP-0115/],
  ] as const) {
    await run.getByRole('button', { name: `Show ${role} options`, exact: true }).click();
    await page.getByRole('option', { name: employee }).click();
  }
  await run.getByRole('button', { name: 'Create appraisals', exact: true }).click();

  const main = page.getByRole('main');
  const group = main.getByRole('region', { name: 'Group employees', exact: true });
  const chloe = group.getByRole('row', { name: /Chloe Bennett.*EMP-0206/ });
  const liam = group.getByRole('row', { name: /Liam Brooks.*EMP-0301/ });
  await expect(main.getByRole('heading', { name: 'Cross-department performance review', exact: true })).toBeVisible();
  await expect(group.getByRole('row')).toHaveCount(3);
  await expect(chloe).toContainText('Class A');
  await expect(chloe).toContainText('Goals draft');
  await expect(liam).toContainText('Class B');
  await expect(liam).toContainText('Department assessment');
  await chloe.getByRole('link', { name: 'Open appraisal for Chloe Bennett', exact: true }).click();
  await main.getByLabel('Goal name 1').fill('Improve monthly handovers');
  await main.getByLabel('Action plan 1').fill('Review the checklist with the service team');
  await main.getByLabel('Success measure 1').fill('Record all handover reviews');
  await main.getByRole('button', { name: 'Submit goals', exact: true }).click();
  await expect(main.getByRole('heading', { name: 'Goal approval', exact: true })).toBeVisible();
  await main.getByRole('link', { name: 'Back to appraisal group', exact: true }).click();
  await page.reload();
  await expect(chloe).toContainText('Goal approval');
  await expect(liam).toContainText('Department assessment');

  await group.getByRole('button', { name: 'Show filter by department options', exact: true }).click();
  await page.getByRole('option', { name: 'Water Section', exact: true }).click();
  await expect(chloe).toHaveCount(0);
  await expect(liam).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await main.getByRole('button', { name: 'Add employees', exact: true }).click();
  await run.getByRole('checkbox', { name: 'Water Section', exact: true }).check();
  await employeeSearch.fill('EMP-0301');
  await expect(run.getByRole('checkbox', { name: /Liam Brooks.*EMP-0301/ })).toBeDisabled();
  await expect(run.getByText('Already has an appraisal in this cycle.', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
