import { expect, test } from '@playwright/test';
import { readSheet } from 'read-excel-file/node';
import { initialDepartments, initialEmployees } from '../src/data';
import {
  applyRecruitmentAction, completeRecruitmentHire, emptyRecruitmentData, getCandidateStage,
  recruitmentHireChoices, restoreRecruitmentData, scopeRecruitmentData,
  type CandidateDraft, type RecruitmentAction, type RecruitmentActor, type RecruitmentData, type RequisitionDraft,
} from '../src/recruitment';
import {
  applyPerformanceAction, calculatePerformanceCompensation, calculatePerformanceScore, departmentCriteria, emptyPerformanceData,
  hrCriteria, performanceCompensationFormulaReference, performanceGradeForScore, restorePerformanceData, type PerformanceAction, type PerformanceActor,
  type PerformanceAppraisal, type PerformanceData,
} from '../src/performance';

const admin = {
  userId: 'workspace-admin', isWorkspaceAdmin: true, isAdministrator: true,
  employees: initialEmployees, departments: initialDepartments.map(department => department.name),
} satisfies RecruitmentActor & PerformanceActor;

const recruiter = (id: string): RecruitmentActor => {
  const employee = initialEmployees.find(person => person.id === id)!;
  return {
    userId: id, employeeId: id, isWorkspaceAdmin: false, isAdministrator: false,
    employees: [employee], departments: [employee.department], directory: initialEmployees,
  };
};

test('Recruitment preserves the applicant and enforces review order, medical clearance, and approved vacancy count', () => {
  const requester = recruiter('EMP-0285');
  const departmentOfficer = recruiter('EMP-0183');
  const hrOfficer = recruiter('EMP-0102');
  const draft: RequisitionDraft = {
    position: 'Workforce coordinator', department: 'Admin Team', team: '', requestDate: '2026-10-01', startDate: '2026-11-02',
    vacancies: 1, positionType: 'New position', gender: '', reason: 'Additional support', education: '', additionalRequirements: '',
    experience: '', duties: 'Coordinate onboarding and shift documentation.', supervision: '', skills: {}, abilities: [],
    departmentOfficerId: departmentOfficer.userId, hrOfficerId: hrOfficer.userId,
  };
  let state = emptyRecruitmentData;
  function apply(action: RecruitmentAction, actor = admin as RecruitmentActor) {
    const result = applyRecruitmentAction(state, action, actor);
    if (typeof result === 'string') throw new Error(result);
    state = result;
  }
  expect(applyRecruitmentAction(state, { type: 'create-requisition', draft: { ...draft, startDate: '2026-09-01' } }, requester)).toEqual(expect.any(String));
  apply({ type: 'create-requisition', draft }, requester);
  const requisitionId = state.requisitions[0].id;
  const approve = { type: 'review-requisition', requisitionId, decision: 'Approved', date: '2026-10-03', note: '' } as const;
  expect(applyRecruitmentAction(state, approve, hrOfficer)).toEqual(expect.any(String));
  apply(approve, departmentOfficer);
  expect(state.requisitions[0].status).toBe('HR review');
  const candidate: CandidateDraft = {
    requisitionId, name: 'Jules Tan', email: 'jules@example.test', phone: '', source: 'Direct application',
    appliedOn: '2026-10-05', notes: '', attachments: [],
  };
  expect(applyRecruitmentAction(state, { type: 'create-candidate', draft: candidate }, hrOfficer)).toEqual(expect.any(String));
  apply(approve, hrOfficer);
  apply({ type: 'create-candidate', draft: candidate }, hrOfficer);
  apply({ type: 'create-candidate', draft: { ...candidate, name: 'Robin Myint', email: 'robin@example.test' } }, hrOfficer);
  expect(scopeRecruitmentData(state, requester).candidates).toHaveLength(0);
  const [first, second] = state.candidates;
  expect(completeRecruitmentHire(state, first.id, 'EMP-4000')).toEqual(expect.any(String));
  const earlyMedical = { type: 'assess-candidate', candidateId: first.id, checkpoint: 'medical', date: '2026-10-10', outcome: 'Pass', note: '' } as const;
  expect(applyRecruitmentAction(state, earlyMedical, hrOfficer)).toEqual(expect.any(String));
  for (const applicant of [first, second]) {
    for (const checkpoint of ['first', 'second', 'medical'] as const) {
      apply({ type: 'assess-candidate', candidateId: applicant.id, checkpoint, reviewerId: departmentOfficer.userId,
        date: '2026-10-10', outcome: 'Pass', note: '' }, hrOfficer);
    }
  }
  state = restoreRecruitmentData(JSON.parse(JSON.stringify(state)));
  expect(getCandidateStage(state.candidates[0])).toBe('Ready to hire');
  expect(recruitmentHireChoices(state).map(item => item.id)).toEqual([first.id, second.id]);
  const hired = completeRecruitmentHire(state, first.id, 'EMP-4000');
  if (typeof hired === 'string') throw new Error(hired);
  expect(getCandidateStage(hired.candidates[0])).toBe('Hired');
  expect(completeRecruitmentHire(hired, second.id, 'EMP-4001')).toEqual(expect.any(String));
  expect(completeRecruitmentHire(hired, first.id, 'EMP-4001')).toEqual(expect.any(String));
});

test('Performance uses workbook weights and bonus factors with the first-anniversary eligibility date', () => {
  let state = emptyPerformanceData;
  function apply(action: PerformanceAction) {
    const result = applyPerformanceAction(state, action, admin);
    if (typeof result === 'string') throw new Error(result);
    state = result;
  }
  apply({ type: 'save-cycle', draft: { name: 'Score fixture', startDate: '2025-04-01', endDate: '2026-03-31',
    corporateGoals: '', cpiPercent: 5, achievementPercent: 112.68, bonusPeriod: 'Full' } });
  const cycle = state.cycles[0];
  const draft = { cycleId: cycle.id, employeeId: 'EMP-0301', departmentOfficerId: 'EMP-0183', hrOfficerId: 'EMP-0102',
    compensationApproverId: 'EMP-0115', preparerId: 'EMP-0268', managerId: 'EMP-0115', acknowledgerIds: [],
    departmentGoal: '', teamGoal: '', managerIncrement: false } as const;
  apply({ type: 'create-appraisal', draft: { ...draft, acknowledgerIds: [], appraisalClass: 'Class B' } });
  const id = state.appraisals[0].id;
  const department = departmentCriteria.map(() => 'B' as const);
  const hr = hrCriteria.map(() => 'A' as const);
  expect(applyPerformanceAction(state, { type: 'submit-assessment', id, grades: [], notes: '' }, admin)).toEqual(expect.any(String));
  apply({ type: 'submit-assessment', id, grades: department, notes: '' });
  expect(state.appraisals[0].stage).toBe('manager-review');
  expect(applyPerformanceAction(state, { type: 'submit-assessment', id, grades: hr, notes: '' }, admin)).toEqual(expect.any(String));
  apply({ type: 'decide-department', id, approve: true, notes: '' });
  expect(state.appraisals[0].stage).toBe('officer-review');
  apply({ type: 'decide-department', id, approve: true, notes: '' });
  apply({ type: 'submit-assessment', id, grades: hr, notes: '' });
  const appraisal = restorePerformanceData(JSON.parse(JSON.stringify(state))).appraisals[0];
  expect(calculatePerformanceScore(appraisal)).toMatchObject({ department: 64, hr: 20, total: 84, grade: 'B' });
  const classA: PerformanceAppraisal = { ...appraisal, appraisalClass: 'Class A',
    goals: [{ title: 'Service quality', action: 'Review the process', measure: 'Checklist', dueDate: cycle.endDate, score: 70 }] };
  expect(calculatePerformanceScore(classA)).toMatchObject({ goal: 28, department: 32, hr: 20, total: 80, grade: 'B' });
  expect([85, 75, 50, 30, 29.99].map(performanceGradeForScore)).toEqual(['A', 'B', 'C', 'D', 'E']);
  const topBand: PerformanceAppraisal = { ...classA, joined: '2025-10-10', baseSalary: 500_000,
    goals: classA.goals.map(goal => ({ ...goal, score: 100 })), departmentRating: { grades: departmentCriteria.map(() => 'A'), notes: '' } };
  const calculated = calculatePerformanceCompensation(topBand, cycle, { notes: '' });
  expect(calculated).toMatchObject({ increment: 75_000, bonusSalary: 575_000, bonus: 971_865, increaseEffectiveDate: '2026-10-10' });
  expect(performanceCompensationFormulaReference(topBand, cycle)).toMatchObject({
    cpiPercent: 5, usesBasicSalaryForBonus: false, achievement: 112.68, bonusPeriodFactor: 1,
    bands: [
      { grade: 'A', minimum: 85, increment: 10, bonus: 1.5, includesCpi: true },
      { grade: 'B', minimum: 75, increment: 7, bonus: 1.2, includesCpi: true },
      { grade: 'C', minimum: 50, increment: 4, bonus: 1, includesCpi: true },
      { grade: 'D', minimum: 30, increment: 0, bonus: 0.5, includesCpi: true },
      { grade: 'E', minimum: 0, increment: 0, bonus: 0, includesCpi: false },
    ],
  });
  expect(performanceCompensationFormulaReference({ ...topBand, managerIncrement: true }, { ...cycle, bonusPeriod: 'Six months' })).toMatchObject({
    bonusPeriodFactor: 0.5,
    bands: performanceCompensationFormulaReference(topBand, cycle).bands.map(band => ({ ...band, increment: 0, includesCpi: true })),
  });

  if (!calculated) throw new Error('Expected a completed appraisal to calculate compensation');
  const legacyCompensation = {
    ...calculated, incrementOverride: 0, bonusSalaryOverride: 500_000, bonusOverride: 600_000,
    increment: 0, increasedSalary: 500_000, bonusSalary: 500_000, bonus: 600_000,
  };
  const savedLegacy = { ...state, appraisals: [{ ...topBand, stage: 'published', compensation: legacyCompensation }] };
  const historical = restorePerformanceData(JSON.parse(JSON.stringify(savedLegacy))).appraisals[0];
  expect(historical.compensation).toEqual(legacyCompensation);

  state = { ...state, appraisals: [{ ...historical, stage: 'compensation-approval' }] };
  apply({ type: 'decide-compensation', id, approve: false, notes: 'Review the proposal' });
  const legacyDraft = { notes: 'Reviewed', incrementOverride: 0, bonusSalaryOverride: 500_000, bonusOverride: 600_000 };
  apply({ type: 'propose-compensation', id, draft: legacyDraft });
  expect(state.appraisals[0].compensation).toEqual({ ...calculated, notes: 'Reviewed' });
});

test('a medical pass prefills the approved requisition and links a future hire exactly once', async ({ page }) => {
  await page.goto('/#/recruitment/medical');
  const main = page.getByRole('main');
  const applicant = main.getByRole('row', { name: /Jamie Park/ });
  await applicant.getByRole('button', { name: 'Record medical result', exact: true }).click();
  const assessment = page.getByRole('dialog', { name: 'Record medical result', exact: true });
  await assessment.getByLabel('Assessment date', { exact: true }).fill('2026-11-20');
  await assessment.getByRole('button', { name: 'Save outcome', exact: true }).click();
  await expect(applicant).toContainText('Ready to hire');
  await applicant.getByRole('link', { name: 'Create employee', exact: true }).click();

  const form = page.getByRole('dialog', { name: 'Add employee', exact: true });
  await expect(form.getByLabel('Full name', { exact: true })).toHaveValue('Jamie Park');
  await expect(form.getByLabel('Email address', { exact: true })).toHaveValue('jamie.park@example.test');
  await expect(form.getByLabel('Position', { exact: true })).toHaveValue('Office Support Assistant');
  await expect(form.getByRole('combobox', { name: 'Department', exact: true })).toHaveValue('Admin Team');
  const joiningDate = form.getByLabel('Joining date', { exact: true });
  await expect(joiningDate).toHaveValue('2026-12-07');
  await expect(joiningDate).toHaveAttribute('min', '2026-11-20');
  await form.getByRole('spinbutton', { name: 'Basic salary (MMK)', exact: true }).fill('800000');
  await form.getByRole('button', { name: 'Add employee', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(main.getByRole('table', { name: 'Employees', exact: true }).getByRole('row', { name: /Jamie Park.*Office Support Assistant/ })).toHaveCount(1);

  await page.goto('/#/recruitment/medical');
  await page.reload();
  await expect(applicant).toContainText('Hired');
  await expect(applicant.getByRole('link', { name: 'Create employee', exact: true })).toHaveCount(0);
  await page.goto('/#/attendance');
  await main.getByRole('textbox', { name: 'Search attendance', exact: true }).fill('Jamie Park');
  await expect(main.getByRole('heading', { name: 'No attendance records found', exact: true })).toBeVisible();
});

test('Class A appraisal tabs share the approved goal, self-score, and grade selections', async ({ page }) => {
  await page.goto('/#/performance');
  const main = page.getByRole('main');
  const row = main.getByRole('row', { name: /EMP-0206/ });
  await row.getByRole('link', { name: /Open appraisal/ }).click();
  const tabs = main.getByRole('tablist', { name: 'Appraisal sections' });
  const goalPlan = tabs.getByRole('tab', { name: 'Goal & Action Plan Approval' });
  const goalAssessment = tabs.getByRole('tab', { name: 'Goal Assessment' });
  await expect(tabs.getByRole('tab')).toHaveCount(6);
  await expect(goalPlan).toHaveAttribute('aria-selected', 'true');
  const goal = main.getByRole('textbox', { name: 'Goal name 1', exact: true });
  await goal.fill('Verify each service handover');
  await tabs.getByRole('tab', { name: 'Salary & Movement History' }).click();
  await expect(main.getByRole('heading', { name: 'Recorded staff movements' })).toBeVisible();
  await main.getByRole('button', { name: 'Go to current step' }).click();
  await expect(goal).toHaveValue('Verify each service handover');
  await main.getByRole('button', { name: 'Submit goals', exact: true }).click();
  await expect(main.getByRole('heading', { name: 'Goal approval', exact: true })).toBeVisible();
  await main.getByRole('button', { name: 'Approve goals', exact: true }).click();
  await expect(main.getByRole('heading', { name: 'Employee self-review', exact: true })).toBeVisible();
  await page.reload();
  await expect(main.getByRole('heading', { name: 'Employee self-review', exact: true })).toBeVisible();
  await expect(main.getByText('Verify each service handover', { exact: true })).toBeVisible();
  await expect(goalAssessment).toHaveAttribute('aria-selected', 'true');
  await main.getByLabel('Self-score for goal 1 (%)', { exact: true }).fill('92');
  await main.getByLabel('Self-review for goal 1', { exact: true }).fill('Completed the service handovers and recorded the evidence.');
  await main.getByRole('button', { name: 'Submit self-review' }).click();
  await page.reload();
  await expect(main.getByText('Employee self-score · 92%')).toBeVisible();
  await main.getByLabel('Goal 1 achievement (%)', { exact: true }).fill('80');
  await expect(main.getByText('32 / 40', { exact: true })).toBeVisible();
  await main.getByRole('button', { name: 'Save goal measurement' }).click();
  const officerTab = tabs.getByRole('tab', { name: 'Officer Grading', exact: true });
  await expect(officerTab).toHaveAttribute('aria-selected', 'true');
  await expect(main.getByText('0 / 105', { exact: true })).toBeVisible();
  const officerPanel = main.getByRole('tabpanel', { name: 'Officer Grading', exact: true });
  const firstCriterion = officerPanel.getByRole('radiogroup', { name: departmentCriteria[0], exact: true });
  await expect(firstCriterion.getByRole('radio')).toHaveCount(5);
  const a = firstCriterion.getByRole('radio', { name: 'A · 5 points', exact: true });
  const b = firstCriterion.getByRole('radio', { name: 'B · 4 points', exact: true });
  await a.click();
  await expect(a).toBeChecked();
  await expect(officerPanel.getByText('5 / 105', { exact: true })).toBeVisible();
  await a.press('ArrowRight');
  await expect(b).toBeChecked();
  await expect(a).not.toBeChecked();
  await expect(officerPanel.getByText('4 / 105', { exact: true })).toBeVisible();

  await goalAssessment.click();
  await expect(main.getByText('92%', { exact: true })).toBeVisible();
  await expect(main.getByText('32 / 40', { exact: true })).toBeVisible();

  await officerTab.click();
  await expect(b).toBeChecked();
  for (const criterion of departmentCriteria.slice(1)) {
    await officerPanel.getByRole('radiogroup', { name: criterion, exact: true })
      .getByRole('radio', { name: 'B · 4 points', exact: true }).click();
  }
  await expect(officerPanel.getByText('84 / 105', { exact: true })).toBeVisible();
  await officerPanel.getByRole('button', { name: 'Submit department assessment' }).click();
  await expect(tabs.getByRole('tab', { name: 'HR Officer Grading', exact: true })).toHaveAttribute('aria-selected', 'true');
  const hrPanel = main.getByRole('tabpanel', { name: 'HR Officer Grading', exact: true });
  const firstHrCriterion = hrPanel.getByRole('radiogroup', { name: hrCriteria[0], exact: true });
  await expect(firstHrCriterion.getByRole('radio')).toHaveCount(5);
  await firstHrCriterion.getByRole('radio', { name: 'A · 5 points', exact: true }).click();
  await expect(hrPanel.getByText('5 / 85', { exact: true })).toBeVisible();
  for (const criterion of hrCriteria) {
    await hrPanel.getByRole('radiogroup', { name: criterion, exact: true })
      .getByRole('radio', { name: 'B · 4 points', exact: true }).click();
  }
  await hrPanel.getByRole('button', { name: 'Submit HR assessment' }).click();

  const calculation = main.getByRole('tabpanel', { name: 'Calculation, Increment & Bonus', exact: true });
  const formulas = calculation.getByRole('table', { name: 'Formula Reference' });
  const gradeB = formulas.getByRole('row', { name: /^B / });
  await expect(gradeB).toContainText('75% to < 85%');
  await expect(gradeB).toContainText('Basic salary × (CPI + 7%)');
  await expect(gradeB).toContainText('Increased salary × achievement × 1.2');
  await expect(calculation.getByRole('spinbutton')).toHaveCount(0);
  await expect(calculation.getByText('MMK 97,500', { exact: true })).toBeVisible();
  await expect(calculation.getByText('MMK 1,186,520', { exact: true })).toBeVisible();
  await calculation.getByLabel('Proposal remarks').fill('Reviewed the calculated compensation.');
  await calculation.getByRole('button', { name: 'Submit compensation for approval' }).click();
  await expect(calculation.getByRole('heading', { name: 'Admin & HR officer approval' })).toBeVisible();
  await expect(calculation.getByText('Reviewed the calculated compensation.', { exact: true })).toBeVisible();
});

test('published Performance results are available through the Excel report', async ({ page }) => {
  await page.goto('/#/performance/reports');
  const main = page.getByRole('main');
  await expect(main.getByRole('row', { name: /EMP-0115.*Daniel Lee|Daniel Lee.*EMP-0115/ })).toContainText('86%');
  const download = page.waitForEvent('download');
  await main.getByRole('button', { name: 'Export Excel', exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('performance-appraisal-results.xlsx');
  const [headers, ...records] = await readSheet((await file.path())!, 'Appraisal results');
  const record = records.find(row => row[0] === 'EMP-0115');
  expect(record?.[headers.indexOf('Total')]).toBeCloseTo(86);
  expect(record?.[headers.indexOf('Grade')]).toBe('A');
});
