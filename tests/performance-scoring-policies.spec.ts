import { expect, test, type Locator, type Page } from '@playwright/test';
import { initialDepartments, initialEmployees } from '../src/data';
import {
  applyPerformanceAction, calculatePerformanceScore, departmentCriteria, emptyPerformanceData, hrCriteria,
  performanceAssessmentCriteria, performanceAssessmentMetrics, performanceGrades, restorePerformanceData,
  type PerformanceAction, type PerformanceActor, type PerformanceData, type PerformanceScoringPolicyDraft,
} from '../src/performance';

const policy: PerformanceScoringPolicyDraft = {
  name: 'Service delivery appraisal',
  weights: { goal: 20, department: 50, hr: 30 },
  grades: {
    A: { minimum: 90, increment: 14, bonus: 2.5 },
    B: { minimum: 80, increment: 9, bonus: 1.75 },
    C: { minimum: 70, increment: 4, bonus: 1 },
    D: { minimum: 60, increment: 0, bonus: 0.5 },
    E: { minimum: 0, increment: 0, bonus: 0 },
  },
};

const workspaceAdmin: PerformanceActor = {
  userId: 'workspace-admin', isWorkspaceAdmin: true, isAdministrator: true,
  employees: initialEmployees, departments: initialDepartments.map(department => department.name),
};

test('custom scoring policy snapshots drive the appraisal score and survive policy edits and reload', () => {
  let state = emptyPerformanceData;
  function apply(action: PerformanceAction) {
    const result = applyPerformanceAction(state, action, workspaceAdmin);
    if (typeof result === 'string') throw new Error(result);
    state = result;
  }

  expect(applyPerformanceAction(state, { type: 'save-scoring-policy', draft: policy }, {
    ...workspaceAdmin, isWorkspaceAdmin: false,
  })).toEqual(expect.any(String));
  expect(applyPerformanceAction(state, { type: 'save-scoring-policy', draft: {
    ...policy, weights: { ...policy.weights, hr: 29 },
  } }, workspaceAdmin)).toEqual(expect.any(String));
  expect(applyPerformanceAction(state, { type: 'save-scoring-policy', draft: {
    ...policy, grades: { ...policy.grades, B: { ...policy.grades.B, minimum: 90 } },
  } }, workspaceAdmin)).toEqual(expect.any(String));
  apply({ type: 'save-scoring-policy', draft: policy });
  const savedPolicy = state.scoringPolicies![0];
  const cycleDraft = {
    name: 'Service delivery review', startDate: '2025-04-01', endDate: '2026-03-31', corporateGoals: '',
    cpiPercent: 0, achievementPercent: 100, bonusPeriod: 'Full', scoringPolicy: 'custom', customScoringPolicyId: savedPolicy.id,
  } as const;
  apply({ type: 'save-cycle', draft: cycleDraft });
  const cycle = state.cycles[0];
  const employee = initialEmployees.find(person => person.id === 'EMP-0301')!;
  const appraisalDraft = {
    cycleId: cycle.id, employeeId: employee.id, departmentOfficerId: 'EMP-0183', hrOfficerId: 'EMP-0102',
    compensationApproverId: 'EMP-0115', preparerId: '', managerId: '', acknowledgerIds: [],
    departmentGoal: '', teamGoal: '', managerIncrement: false,
  };
  const classBDraft = { ...appraisalDraft, appraisalClass: 'Class B', preparerId: 'EMP-0268', managerId: 'EMP-0115' } as const;
  apply({ type: 'save-cycle', draft: { ...cycleDraft, name: 'SmartHR review', scoringPolicy: 'smarthr', customScoringPolicyId: undefined } });
  expect(applyPerformanceAction(state, { type: 'create-appraisal', draft: {
    ...classBDraft, cycleId: state.cycles.at(-1)!.id,
  } }, workspaceAdmin)).toEqual(expect.any(String));
  apply({ type: 'create-appraisal', draft: { ...appraisalDraft, appraisalClass: 'Class A' } });
  const id = state.appraisals[0].id;
  apply({ type: 'save-goals', id, submit: true, goals: [{
    title: 'Improve handovers', action: 'Review open cases', measure: 'Monthly checklist', dueDate: cycle.endDate,
  }] });
  apply({ type: 'decide-goals', id, approve: true, notes: '' });
  apply({ type: 'submit-self-review', id, reviews: ['Completed the checklist.'] });
  apply({ type: 'measure-goals', id, scores: [90], notes: '' });
  apply({ type: 'submit-assessment', id, grades: departmentCriteria.map(() => 'B'), notes: '' });
  apply({ type: 'submit-assessment', id, grades: hrCriteria.map(() => 'A'), notes: '' });
  const expectedScore = { goal: 18, department: 40, hr: 30, total: 88, grade: 'B' };
  expect(calculatePerformanceScore(state.appraisals[0])).toEqual(expectedScore);
  apply({ type: 'propose-compensation', id, draft: { notes: '' } });
  expect(state.appraisals[0].compensation).toMatchObject({
    increment: Math.round(employee.salary * 0.09), bonus: Math.round(employee.salary * 1.75),
  });
  apply({ type: 'decide-compensation', id, approve: true, notes: '' });
  apply({ type: 'publish-result', id });

  const revisedPolicy = {
    ...policy, name: 'Service delivery appraisal revised', weights: { goal: 30, department: 35, hr: 35 },
    criteria: { officer: [...departmentCriteria, 'Service reliability'], hr: ['Following office procedures'] },
  } satisfies PerformanceScoringPolicyDraft;
  expect(applyPerformanceAction(state, {
    type: 'save-scoring-policy', id: savedPolicy.id,
    draft: { ...revisedPolicy, criteria: { officer: ['Service reliability', ' service reliability '], hr: [...hrCriteria] } },
  }, workspaceAdmin)).toEqual(expect.any(String));
  apply({ type: 'save-scoring-policy', id: savedPolicy.id, draft: revisedPolicy });
  apply({ type: 'save-cycle', draft: { ...cycleDraft, name: 'Next service delivery review' } });
  const nextCycleId = state.cycles.at(-1)!.id;
  apply({ type: 'create-appraisal', draft: { ...appraisalDraft, cycleId: nextCycleId, appraisalClass: 'Class A' } });
  const nextId = state.appraisals.at(-1)!.id;
  apply({ type: 'save-goals', id: nextId, submit: true, goals: [{
    title: 'Improve handovers', action: 'Review open cases', measure: 'Monthly checklist', dueDate: cycle.endDate,
  }] });
  apply({ type: 'decide-goals', id: nextId, approve: true, notes: '' });
  const review = { type: 'submit-self-review', id: nextId, reviews: ['Completed the checklist.'] } satisfies PerformanceAction;
  expect(applyPerformanceAction(state, { ...review, selfScores: [101] }, workspaceAdmin)).toEqual(expect.any(String));
  apply({ ...review, selfScores: [0] });
  apply({ type: 'measure-goals', id: nextId, scores: [90], notes: '' });
  expect(applyPerformanceAction(state, {
    type: 'submit-assessment', id: nextId, grades: departmentCriteria.map(() => 'B'), notes: '',
  }, workspaceAdmin)).toEqual(expect.any(String));
  apply({ type: 'submit-assessment', id: nextId, grades: revisedPolicy.criteria.officer.map(() => 'B'), notes: '' });
  apply({ type: 'submit-assessment', id: nextId, grades: ['A'], notes: '' });

  apply({ type: 'create-appraisal', draft: { ...classBDraft, cycleId: nextCycleId, employeeId: 'EMP-0206' } });
  const classBId = state.appraisals.at(-1)!.id;
  expect(state.appraisals.at(-1)?.stage).toBe('department-assessment');
  apply({ type: 'submit-assessment', id: classBId, grades: revisedPolicy.criteria.officer.map((_, index) => index < 3 ? 'A' : 'B'), notes: '' });
  expect(state.appraisals.at(-1)?.stage).toBe('manager-review');
  apply({ type: 'decide-department', id: classBId, approve: true, notes: '' });
  expect(state.appraisals.at(-1)?.stage).toBe('officer-review');
  apply({ type: 'decide-department', id: classBId, approve: true, notes: '' });
  apply({ type: 'submit-assessment', id: classBId, grades: ['A'], notes: '' });

  const saved = JSON.parse(JSON.stringify(state)) as PerformanceData;
  delete saved.cycles[0].customScoringPolicy?.criteria;
  delete saved.appraisals[0].customScoringPolicy?.criteria;
  const restored = restorePerformanceData(saved);
  expect(restored.scoringPolicies?.[0]).toMatchObject(revisedPolicy);
  expect(restored.cycles.find(item => item.id === cycle.id)?.customScoringPolicy).toMatchObject(policy);
  expect(restored.cycles.find(item => item.name === 'Next service delivery review')?.customScoringPolicy).toMatchObject(revisedPolicy);
  const appraisal = restored.appraisals.find(item => item.id === id)!;
  expect(appraisal.stage).toBe('published');
  expect(appraisal.customScoringPolicy).toMatchObject(policy);
  expect(calculatePerformanceScore(appraisal)).toEqual(expectedScore);
  expect(appraisal.compensation).toEqual(state.appraisals[0].compensation);
  expect(performanceAssessmentCriteria(appraisal, 'officer')).toEqual(departmentCriteria);
  expect(performanceAssessmentCriteria(appraisal, 'hr')).toEqual(hrCriteria);

  const nextAppraisal = restored.appraisals.find(item => item.id === nextId)!;
  expect(performanceAssessmentCriteria(nextAppraisal, 'officer')).toEqual(revisedPolicy.criteria.officer);
  expect(performanceAssessmentCriteria(nextAppraisal, 'hr')).toEqual(revisedPolicy.criteria.hr);
  expect(nextAppraisal.goals[0]).toMatchObject({ selfScore: 0, score: 90 });
  expect(performanceAssessmentMetrics(nextAppraisal, 'officer')).toMatchObject({ earned: 88, possible: 110 });
  expect(performanceAssessmentMetrics(nextAppraisal, 'hr')).toMatchObject({ earned: 5, possible: 5 });
  expect(calculatePerformanceScore(nextAppraisal)).toEqual({ goal: 27, department: 28, hr: 35, total: 90, grade: 'A' });

  const classB = restored.appraisals.find(item => item.id === classBId)!;
  expect(classB.stage).toBe('compensation');
  expect(classB.goals).toEqual([]);
  expect(performanceAssessmentMetrics(classB, 'officer')).toMatchObject({ earned: 91, possible: 110, weight: 80 });
  expect(performanceAssessmentMetrics(classB, 'hr')).toMatchObject({ earned: 5, possible: 5, weight: 20 });
  expect(calculatePerformanceScore(classB)).toMatchObject({ goal: undefined, hr: 20, total: 86.18, grade: 'B' });
});

async function fillPolicy(editor: Locator, draft: PerformanceScoringPolicyDraft) {
  await editor.getByRole('textbox', { name: 'Policy name', exact: true }).fill(draft.name);
  await editor.getByRole('spinbutton', { name: 'Goals weight (%)', exact: true }).fill(String(draft.weights.goal));
  await editor.getByRole('spinbutton', { name: 'Officer weight (%)', exact: true }).fill(String(draft.weights.department));
  await editor.getByRole('spinbutton', { name: 'HR weight (%)', exact: true }).fill(String(draft.weights.hr));
  for (const grade of performanceGrades) {
    const { minimum, increment, bonus } = draft.grades[grade];
    await editor.getByRole('spinbutton', { name: `${grade} minimum score (%)`, exact: true }).fill(String(minimum));
    await editor.getByRole('spinbutton', { name: `${grade} increment (%)`, exact: true }).fill(String(increment));
    await editor.getByRole('spinbutton', { name: `${grade} bonus multiplier`, exact: true }).fill(String(bonus));
  }
}

async function newPolicy(page: Page, draft: PerformanceScoringPolicyDraft) {
  await page.getByRole('button', { name: 'New scoring policy', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'New scoring policy', exact: true });
  await fillPolicy(editor, draft);
  return editor;
}

test('an administrator adds multiple custom scoring policies and applies one to an appraisal cycle', async ({ page }) => {
  await page.goto('/#/performance/cycles');
  const navigation = page.getByRole('navigation', { name: 'Workspace modules' });
  const policiesLink = navigation.getByRole('link', { name: 'Scoring policies', exact: true });
  if (!(await policiesLink.isVisible())) await navigation.getByRole('button', { name: 'Performance Management', exact: true }).click();
  await policiesLink.click();
  await expect(page.getByRole('heading', { name: 'Scoring policies', exact: true })).toBeVisible();
  const editor = await newPolicy(page, { ...policy, weights: { ...policy.weights, hr: 29 } });
  const save = editor.getByRole('button', { name: 'Save scoring policy', exact: true });
  await save.click();
  await expect(editor.getByRole('alert')).toContainText(/100/);
  await editor.getByRole('spinbutton', { name: 'HR weight (%)', exact: true }).fill('30');
  const officerCriteria = editor.getByRole('button', { name: 'Officer criteria', exact: true });
  const hrCriteria = editor.getByRole('button', { name: 'HR criteria', exact: true });
  await expect(officerCriteria).toContainText('21 questions');
  await expect(hrCriteria).toContainText('17 questions');
  await officerCriteria.click();
  await editor.getByRole('button', { name: 'Add Officer criterion', exact: true }).click();
  await editor.getByRole('textbox', { name: 'Officer criterion 22', exact: true }).fill('Documents handover decisions');
  await hrCriteria.click();
  await editor.getByRole('button', { name: 'Add HR criterion', exact: true }).click();
  await editor.getByRole('textbox', { name: 'HR criterion 18', exact: true }).fill('Completes annual policy training');
  await save.click();
  await expect(editor).toBeHidden();
  const customRow = page.getByRole('row').filter({ has: page.getByRole('cell', { name: policy.name, exact: true }) });
  await expect(customRow).toContainText('22 questions');
  await expect(customRow).toContainText('18 questions');

  const secondPolicy = { ...policy, name: 'Team leadership appraisal', weights: { goal: 30, department: 45, hr: 25 } };
  const secondEditor = await newPolicy(page, secondPolicy);
  await secondEditor.getByRole('button', { name: 'Save scoring policy', exact: true }).click();
  await expect(secondEditor).toBeHidden();
  await expect(page.getByRole('cell', { name: secondPolicy.name, exact: true })).toBeVisible();
  await page.reload();
  await expect(customRow).toContainText('22 questions');
  await expect(customRow).toContainText('18 questions');
  await expect(page.getByRole('cell', { name: secondPolicy.name, exact: true })).toBeVisible();

  await page.goto('/#/performance/cycles');
  await page.getByRole('button', { name: 'New cycle', exact: true }).click();
  const cycle = page.getByRole('dialog', { name: 'New appraisal cycle', exact: true });
  await cycle.getByRole('button', { name: 'Show scoring policy options', exact: true }).click();
  for (const name of ['SmartHR annual appraisal (40/40/20)', 'People HR workbook appraisal', policy.name, secondPolicy.name]) {
    await expect(page.getByRole('option', { name, exact: true })).toBeVisible();
  }
  await page.getByRole('option', { name: policy.name, exact: true }).click();
  await expect(cycle.getByText(/22 Officer questions · 18 HR questions/)).toBeVisible();
  await cycle.getByRole('textbox', { name: 'Cycle name', exact: true }).fill('December leadership check-in');
  await cycle.getByLabel('Start date', { exact: true }).fill('2026-12-01');
  await cycle.getByLabel('End date', { exact: true }).fill('2026-12-31');
  await cycle.getByRole('button', { name: 'Save cycle', exact: true }).click();
  await expect(cycle).toBeHidden();
  const savedCycle = page.getByRole('row', { name: /December leadership check-in/ });
  await expect(savedCycle.getByRole('cell', { name: policy.name, exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(savedCycle.getByRole('cell', { name: policy.name, exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
