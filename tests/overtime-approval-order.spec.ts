import { expect, test, type Locator, type Page } from '@playwright/test';
import { ADMINISTRATOR_ROLE_ID, createPasswordCredential } from '../src/accessControl';

async function choose(scope: Locator, label: string, option: string) {
  await scope.getByRole('combobox', { name: label, exact: true }).fill(option);
  await scope.getByRole('option', { name: new RegExp(option, 'i') }).first().click();
}

async function useReviewer(page: Page, id: string) {
  await page.evaluate(id => sessionStorage.setItem('people-hr-demo-session', id), id);
  await page.reload();
}

test('approver setup previews the employees matched by department and class', async ({ page }) => {
  const key = 'people-hr-dashboard-v1';
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/settings/attendance?tab=approvers');
  await page.waitForFunction(key => !!localStorage.getItem(key), key);
  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.employees.find((employee: { id: string }) => employee.id === 'EMP-0302').department = 'HR Team';
    data.approverGroups = data.approverGroups.filter((group: { workflow: string; departments: string[] }) =>
      group.workflow !== 'Leave' || !group.departments.includes('HR Team'));
    data.approverGroups.push({ id: 'hr-class-b-leave', code: 'HR-CL-B', name: 'HR Class B Leave',
      workflow: 'Leave', departments: ['HR Team'], classType: 'Class B', approverIds: ['EMP-0115'] });
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await page.reload();
  await page.getByRole('button', { name: 'Add group', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Add approver group' });
  const coverage = form.getByRole('region', { name: 'Employees covered' });
  await expect(coverage).toContainText('Select a department to see covered employees.');
  await form.getByRole('checkbox', { name: 'HR Team', exact: true }).check();
  await expect(coverage).toContainText('Sarah Chen');
  await expect(coverage).not.toContainText('Mia Parker');
  await choose(form, 'Employee class', 'Class A');
  await expect(coverage.getByRole('listitem')).toHaveCount(2);
  await expect(coverage).toContainText('Alex Morgan');
  await expect(coverage).not.toContainText('Daniel Lee');
  await choose(form, 'Employee class', 'Class B');
  await expect(coverage.getByRole('listitem')).toHaveCount(1);
  await expect(coverage).toContainText('Mia Parker');
  await form.getByRole('button', { name: 'Show employee class options' }).click();
  await form.getByRole('option', { name: 'All classes', exact: true }).click();
  await form.getByRole('combobox', { name: 'Approval workflow', exact: true }).selectOption('Overtime');
  await expect(coverage.getByRole('listitem')).toHaveCount(3);
  await form.getByRole('searchbox', { name: 'Search staff', exact: true }).fill('Daniel Lee');
  await expect(form.getByRole('button', { name: 'Add Daniel Lee', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('ordered overtime reviewers complete their plan and actual approval levels in sequence', async ({ page }) => {
  const first = 'EMP-0102';
  const second = 'EMP-0115';
  const reasons = { plan: 'Ordered overtime staffing', request: 'Ordered overtime actual hours' };
  const credential = await createPasswordCredential('Demo-Overtime-Review-2026');
  await page.goto('/#/settings/attendance?tab=approvers');
  await page.waitForFunction(() => Boolean(localStorage.getItem('people-hr-dashboard-v1')));
  await page.evaluate(({ first, second, credential, roleId }) => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    for (const id of [first, second]) data.userAccountOverrides[id] = {
      credential, roleIds: [roleId], scopeAssigned: true,
      scope: { mode: 'all', departments: [], teams: [], positions: [], employeeIds: [] },
    };
    localStorage.setItem(key, JSON.stringify(data));
  }, { first, second, credential, roleId: ADMINISTRATOR_ROLE_ID });
  await page.reload();
  await page.getByRole('button', { name: 'Add group', exact: true }).click();
  const group = page.getByRole('dialog', { name: 'Add approver group' });
  await group.getByRole('textbox', { name: 'Group code' }).fill('OT-ORDERED');
  await group.getByRole('textbox', { name: 'Group name' }).fill('HR overtime order');
  await group.getByRole('combobox', { name: 'Approval workflow', exact: true }).selectOption('Overtime');
  await choose(group, 'Employee class', 'Class A');
  await group.getByRole('checkbox', { name: 'HR Team', exact: true }).check();
  await expect(group.getByRole('checkbox', { name: 'Require each reviewer to approve in order' })).toBeChecked();
  for (const name of ['Daniel Lee', 'Sarah Chen']) {
    await group.getByRole('searchbox', { name: 'Search staff', exact: true }).fill(name);
    await group.getByRole('button', { name: `Add ${name}`, exact: true }).click();
  }
  await group.getByRole('button', { name: 'Move Sarah Chen up', exact: true }).click();
  await group.getByRole('button', { name: 'Save group', exact: true }).click();
  await expect(group).toBeHidden();

  await page.goto('/#/overtime/plans');
  await page.getByRole('button', { name: 'New plan', exact: true }).click();
  const plan = page.getByRole('dialog', { name: 'New overtime plan', exact: true });
  await choose(plan, 'Employee', 'Alex Morgan');
  await choose(plan, 'Overtime type', 'Regular overtime');
  await plan.getByLabel('Date', { exact: true }).fill('2026-11-12');
  await expect(plan.getByText('First reviewer', { exact: true }).locator('..')).toContainText('Sarah Chen');
  await plan.getByRole('textbox', { name: 'Reason', exact: true }).fill(reasons.plan);
  await plan.getByRole('button', { name: 'Submit plan', exact: true }).click();
  await expect(plan).toBeHidden();

  await page.goto('/#/overtime');
  await page.getByRole('button', { name: 'New overtime request', exact: true }).click();
  const entry = page.getByRole('dialog', { name: 'New overtime request' });
  await choose(entry, 'Employee', 'Alex Morgan');
  await entry.getByLabel('Overtime date', { exact: true }).fill('2026-11-12');
  await entry.getByRole('textbox', { name: 'Reason for overtime', exact: true }).fill(reasons.request);
  await entry.getByRole('button', { name: 'Submit request', exact: true }).click();
  await expect(entry).toBeHidden();

  await page.goto('/#/overtime/plan-approvals');
  const planSearch = page.getByRole('textbox', { name: 'Search overtime plans' });
  const planRow = page.getByRole('row', { name: /Alex Morgan/ });
  await useReviewer(page, second);
  await planSearch.fill(reasons.plan);
  await expect(planRow.getByRole('button', { name: 'View', exact: true })).toBeVisible();
  await useReviewer(page, first);
  await planSearch.fill(reasons.plan);
  await planRow.getByRole('button', { name: 'Review', exact: true }).click();
  const planReview = page.getByRole('dialog', { name: 'Overtime plan details' });
  await planReview.getByRole('button', { name: 'Save decision', exact: true }).click();
  await expect(planRow).toContainText('Pending');
  await expect(planRow).toContainText('Daniel Lee');
  await expect(planRow.getByRole('button', { name: 'View', exact: true })).toBeVisible();

  await useReviewer(page, second);
  await planSearch.fill(reasons.plan);
  await planRow.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(planReview.getByRole('region', { name: 'Approval order' })).toContainText('Level 1 · Sarah ChenApproved');
  await planReview.getByRole('button', { name: 'Save decision', exact: true }).click();
  await expect(planRow).toHaveCount(0);

  await page.goto('/#/overtime/pending');
  const requestSearch = page.getByRole('textbox', { name: 'Search overtime requests' });
  const requestRow = page.getByRole('row', { name: /Ordered overtime actual hours/ });
  await requestSearch.fill(reasons.request);
  await expect(requestRow.getByRole('button', { name: /^View overtime request/ })).toBeVisible();
  await useReviewer(page, first);
  await requestSearch.fill(reasons.request);
  await requestRow.getByRole('button', { name: /^Review overtime request/ }).click();
  const requestReview = page.getByRole('dialog', { name: 'Review overtime request' });
  await requestReview.getByRole('button', { name: 'Approve request', exact: true }).click();
  await expect(requestRow).toContainText('Pending');

  await useReviewer(page, second);
  await requestSearch.fill(reasons.request);
  await requestRow.getByRole('button', { name: /^Review overtime request/ }).click();
  await expect(requestReview.getByRole('link', { name: 'Prepare approver email' })).toHaveAttribute('href', /^mailto:daniel\.lee%40/);
  await requestReview.getByRole('button', { name: 'Approve request', exact: true }).click();
  await expect(requestRow).toHaveCount(0);
  const records = await page.evaluate(reasons => {
    const data = JSON.parse(localStorage.getItem('people-hr-dashboard-v1')!);
    return [data.overtimePlans.find((item: { reason: string }) => item.reason === reasons.plan),
      data.overtime.find((item: { reason: string }) => item.reason === reasons.request)];
  }, reasons);
  for (const record of records) expect(record).toMatchObject({ status: 'Approved', approval: {
    approverIds: [first, second], completed: [{ approverId: first, reviewedBy: first }, { approverId: second, reviewedBy: second }],
  } });
});
