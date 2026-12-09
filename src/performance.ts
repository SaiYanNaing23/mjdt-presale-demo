import { initialEmployees, isCalendarDate, type Employee } from './data';
import { currentMovementDate } from './staffMovement';

export const performanceGrades = ['A', 'B', 'C', 'D', 'E'] as const;
export type PerformanceGrade = typeof performanceGrades[number];
export const performanceGradePoints = { A: 5, B: 4, C: 3, D: 2, E: 1 } as const;
const workbookGradePolicy = {
  A: { minimum: 85, increment: 10, bonus: 1.5 },
  B: { minimum: 75, increment: 7, bonus: 1.2 },
  C: { minimum: 50, increment: 4, bonus: 1 },
  D: { minimum: 30, increment: 0, bonus: 0.5 },
  E: { minimum: 0, increment: 0, bonus: 0 },
} as const;

export const departmentCriteria = [
  'Quality improvement', 'Staff coaching and capacity development', 'Following instructions and responding promptly',
  'Working under pressure', 'Work accuracy', 'Understanding the business', 'Planning work that benefits the organization',
  'Guiding staff to complete work', 'Protecting company property', 'Adapting to change', 'Integrity and conduct',
  'Respecting privacy', 'Internal and external coordination', 'Building cooperation', 'Communicating information on time',
  'Responding constructively to feedback', 'Considering different opinions', 'Supporting colleagues under stress',
  'Leadership and staff development', 'Resource and budget management', 'Responsibility and accountability',
] as const;

export const hrCriteria = [
  'Protecting company property', 'Adapting to new needs', 'Emotional intelligence', 'Integrity and reliability',
  'Willingness to contribute', 'Company reputation and code of conduct', 'Attendance accuracy', 'Following work schedules',
  'Responsible use of leave', 'Compliance with office rules', 'Disciplinary record', 'Professional service',
  'Appropriate dress', 'Representing the company', 'Respect and fair treatment', 'Supporting colleagues under stress',
  'Contributing to the workplace culture',
] as const;

export const performanceStages = {
  'goal-draft': 'Goals draft',
  'goal-acknowledgment': 'Goal acknowledgment',
  'goal-approval': 'Goal approval',
  'goal-review': 'Employee self-review',
  'goal-measurement': 'Officer goal measurement',
  'department-assessment': 'Department assessment',
  'manager-review': 'Manager approval',
  'officer-review': 'Department officer approval',
  'hr-assessment': 'HR assessment',
  'compensation': 'Compensation proposal',
  'compensation-approval': 'Admin & HR officer approval',
  'ceo-review': 'CEO sign-off',
  'approved': 'Ready to publish',
  'published': 'Published',
} as const;
export type PerformanceStage = keyof typeof performanceStages;
export type AppraisalClass = 'Class A' | 'Class B';

export type PerformanceActor = {
  userId: string;
  employeeId?: string;
  isWorkspaceAdmin: boolean;
  isAdministrator: boolean;
  employees: readonly Employee[];
  departments: readonly string[];
};

type PerformanceScoringWeights = { goal: number; department: number; hr: number };
type PerformanceScoringBand = { minimum: number; increment: number; bonus: number };
export type PerformanceScoringPolicyDraft = {
  name: string;
  weights: PerformanceScoringWeights;
  grades: Record<PerformanceGrade, PerformanceScoringBand>;
  criteria?: { officer: string[]; hr: string[] };
};
export type PerformanceScoringPolicy = PerformanceScoringPolicyDraft & { id: string };

export type PerformanceCycleDraft = {
  name: string;
  startDate: string;
  endDate: string;
  corporateGoals: string;
  cpiPercent: number;
  achievementPercent: number;
  bonusPeriod: 'Full' | 'Six months';
  scoringPolicy?: 'smarthr' | 'custom';
  customScoringPolicyId?: string;
};
export type PerformanceCycle = PerformanceCycleDraft & { id: string; customScoringPolicy?: PerformanceScoringPolicy };

export type PerformanceAppraisalDraft = {
  cycleId: string;
  employeeId: string;
  appraisalClass: AppraisalClass;
  departmentOfficerId: string;
  hrOfficerId: string;
  compensationApproverId: string;
  ceoApproverId?: string;
  preparerId: string;
  managerId: string;
  acknowledgerIds: string[];
  departmentGoal: string;
  teamGoal: string;
  managerIncrement: boolean;
};

export type PerformanceGoalDraft = { title: string; action: string; measure: string; dueDate: string };
export type PerformanceGoal = PerformanceGoalDraft & { selfReview?: string; selfScore?: number; score?: number };
type Rating = { grades: PerformanceGrade[]; notes: string };
export type PerformanceCompensationDraft = { notes: string };
type LegacyCompensationOverrides = {
  incrementOverride?: number;
  bonusSalaryOverride?: number;
  bonusOverride?: number;
};
export type PerformanceScore = { goal?: number; department: number; hr: number; total: number; grade: PerformanceGrade };
export type PerformanceCompensation = PerformanceCompensationDraft & LegacyCompensationOverrides & {
  increment: number;
  increasedSalary: number;
  bonusSalary: number;
  bonus: number;
  achievement: number;
  increaseEffectiveDate: string;
};
export type PerformanceAppraisal = PerformanceAppraisalDraft & {
  id: string;
  employeeName: string;
  department: string;
  position: string;
  joined: string;
  baseSalary: number | null;
  scoringPolicy?: PerformanceCycle['scoringPolicy'];
  customScoringPolicy?: PerformanceScoringPolicy;
  stage: PerformanceStage;
  goals: PerformanceGoal[];
  acknowledgments: string[];
  departmentRating?: Rating;
  hrRating?: Rating;
  compensation?: PerformanceCompensation;
  publishedScore?: PerformanceScore;
  activity: { date: string; title: string; actorId: string; notes: string }[];
};
export type PerformanceData = { cycles: PerformanceCycle[]; appraisals: PerformanceAppraisal[]; scoringPolicies?: PerformanceScoringPolicy[] };

export type PerformanceAction =
  | { type: 'save-scoring-policy'; id?: string; draft: PerformanceScoringPolicyDraft }
  | { type: 'save-cycle'; id?: string; draft: PerformanceCycleDraft }
  | { type: 'create-appraisal'; draft: PerformanceAppraisalDraft }
  | { type: 'create-appraisals'; drafts: PerformanceAppraisalDraft[] }
  | { type: 'save-goals'; id: string; goals: PerformanceGoalDraft[]; submit: boolean }
  | { type: 'acknowledge-goals'; id: string }
  | { type: 'decide-goals'; id: string; approve: boolean; notes: string }
  | { type: 'submit-self-review'; id: string; reviews: string[]; selfScores?: (number | null)[] }
  | { type: 'measure-goals'; id: string; scores: number[]; notes: string }
  | { type: 'submit-assessment'; id: string; grades: PerformanceGrade[]; notes: string }
  | { type: 'decide-department'; id: string; approve: boolean; notes: string }
  | { type: 'propose-compensation'; id: string; draft: PerformanceCompensationDraft }
  | { type: 'decide-compensation'; id: string; approve: boolean; notes: string }
  | { type: 'decide-ceo'; id: string; approve: boolean; notes: string }
  | { type: 'publish-result'; id: string };

export const emptyPerformanceData: PerformanceData = { cycles: [], appraisals: [] };

function canManageAppraisal(appraisal: PerformanceAppraisal, actor: PerformanceActor) {
  return actor.isWorkspaceAdmin || (actor.isAdministrator && actor.employeeId !== appraisal.employeeId
    && actor.employees.some(employee => employee.id === appraisal.employeeId));
}

const hasAssignment = (appraisal: PerformanceAppraisal, id?: string) => Boolean(id && [
  appraisal.employeeId, appraisal.departmentOfficerId, appraisal.hrOfficerId, appraisal.compensationApproverId,
  appraisal.ceoApproverId, appraisal.preparerId, appraisal.managerId, ...appraisal.acknowledgerIds,
].includes(id));

export const isPerformanceSelfReviewOpen = (cycle: PerformanceCycle) => currentMovementDate() > cycle.endDate;

export function canActOnPerformance(appraisal: PerformanceAppraisal, actor: PerformanceActor, cycle?: PerformanceCycle) {
  if (appraisal.stage === 'published') return false;
  if (actor.isWorkspaceAdmin) return true;
  if (appraisal.stage === 'compensation' || appraisal.stage === 'approved') return canManageAppraisal(appraisal, actor);
  const id = actor.employeeId;
  if (!id) return false;
  switch (appraisal.stage) {
    case 'goal-draft': return id === appraisal.employeeId;
    case 'goal-review': return id === appraisal.employeeId && (!cycle || isPerformanceSelfReviewOpen(cycle));
    case 'goal-acknowledgment': return appraisal.acknowledgerIds.includes(id) && !appraisal.acknowledgments.includes(id);
    case 'goal-approval':
    case 'goal-measurement':
    case 'officer-review': return id === appraisal.departmentOfficerId;
    case 'department-assessment': return id === (appraisal.appraisalClass === 'Class A' ? appraisal.departmentOfficerId : appraisal.preparerId);
    case 'manager-review': return id === appraisal.managerId;
    case 'hr-assessment': return id === appraisal.hrOfficerId;
    case 'compensation-approval': return id === appraisal.compensationApproverId;
    case 'ceo-review': return id === appraisal.ceoApproverId;
  }
}

export function scopePerformanceData(data: PerformanceData, actor: PerformanceActor): PerformanceData {
  if (actor.isWorkspaceAdmin) return data;
  const appraisals = data.appraisals.flatMap(appraisal => {
    const managed = canManageAppraisal(appraisal, actor);
    if (!managed && !hasAssignment(appraisal, actor.employeeId)) return [];
    const isOwner = actor.employeeId === appraisal.employeeId;
    const isHr = Boolean(actor.employeeId && actor.employeeId === appraisal.hrOfficerId);
    const canReviewPay = Boolean(actor.employeeId && [appraisal.compensationApproverId, appraisal.ceoApproverId].includes(actor.employeeId) && appraisal.compensation);
    const canSeePay = managed || canReviewPay || (appraisal.stage === 'published' && isOwner);
    const canSeeDepartment = managed || isHr || Boolean(actor.employeeId
      && [appraisal.preparerId, appraisal.managerId, appraisal.departmentOfficerId].includes(actor.employeeId));
    return [{
      ...appraisal,
      baseSalary: canSeePay ? appraisal.baseSalary : null,
      compensation: canSeePay && appraisal.compensation
        ? { ...appraisal.compensation, notes: managed || canReviewPay ? appraisal.compensation.notes : '' } : undefined,
      publishedScore: managed || canSeePay ? appraisal.publishedScore : undefined,
      departmentRating: canSeeDepartment ? appraisal.departmentRating : undefined,
      hrRating: managed || isHr ? appraisal.hrRating : undefined,
      activity: managed ? appraisal.activity : appraisal.activity.map(item => ({
        ...item,
        notes: (isOwner && item.title === 'Goals returned')
          || (canSeeDepartment && item.title === 'Department assessment returned')
          || (canSeePay && item.title === 'Compensation returned') ? item.notes : '',
      })),
    }];
  });
  const cycleIds = new Set(appraisals.map(item => item.cycleId));
  return { cycles: actor.isAdministrator ? data.cycles : data.cycles.filter(cycle => cycleIds.has(cycle.id)), appraisals };
}

export function performanceGradeForScore(total: number): PerformanceGrade {
  return performanceGrades.find(grade => total >= workbookGradePolicy[grade].minimum) ?? 'E';
}

export const smartHrGradePolicy = {
  A: { label: 'Outstanding', minimum: 85, increment: 15, bonus: 2.5 },
  B: { label: 'Very Good', minimum: 70, increment: 10, bonus: 1.5 },
  C: { label: 'Standard', minimum: 55, increment: 5, bonus: 1 },
  D: { label: 'Needs Improvement', minimum: 0, increment: 0, bonus: 0 },
} as const;

export function smartHrGradeForScore(total: number): keyof typeof smartHrGradePolicy {
  return total >= smartHrGradePolicy.A.minimum ? 'A'
    : total >= smartHrGradePolicy.B.minimum ? 'B' : total >= smartHrGradePolicy.C.minimum ? 'C' : 'D';
}

function roundScore(value: number) {
  // SmartHR rounds decimal weights to two places, with ties going to the nearest even digit.
  const scaled = value * 100;
  const lower = Math.floor(scaled);
  const isTie = Math.abs(scaled - lower - 0.5) <= Number.EPSILON * Math.max(1, scaled);
  return (isTie ? lower + lower % 2 : Math.round(scaled)) / 100;
}

export function performanceScoringWeights(appraisal: Pick<PerformanceAppraisal, 'appraisalClass' | 'customScoringPolicy'>): PerformanceScoringWeights {
  if (appraisal.appraisalClass === 'Class B') return { goal: 0, department: 80, hr: 20 };
  return appraisal.customScoringPolicy?.weights ?? { goal: 40, department: 40, hr: 20 };
}

export function performanceGoalMetrics(appraisal: PerformanceAppraisal) {
  if (appraisal.appraisalClass !== 'Class A' || !appraisal.goals.length
    || appraisal.goals.some(goal => goal.score === undefined)) return undefined;
  const percentage = appraisal.goals.reduce((sum, goal) => sum + (goal.score ?? 0), 0) / appraisal.goals.length;
  const weighted = percentage * (performanceScoringWeights(appraisal).goal / 100);
  return { percentage, weighted: appraisal.scoringPolicy === 'smarthr' ? roundScore(weighted) : weighted };
}

export function performanceAssessmentCriteria(
  source: Pick<PerformanceAppraisal, 'customScoringPolicy'>,
  assessment: 'officer' | 'hr',
): readonly string[] {
  return source.customScoringPolicy?.criteria?.[assessment] ?? (assessment === 'hr' ? hrCriteria : departmentCriteria);
}

export function performanceAssessmentMetrics(appraisal: PerformanceAppraisal, assessment: 'officer' | 'hr') {
  const isHr = assessment === 'hr';
  const rating = isHr ? appraisal.hrRating : appraisal.departmentRating;
  const criteria = performanceAssessmentCriteria(appraisal, assessment);
  if (!criteria.length || !validRating(rating, criteria.length)) return undefined;
  const earned = rating.grades.reduce((sum, grade) => sum + performanceGradePoints[grade], 0);
  const possible = criteria.length * performanceGradePoints.A;
  const weights = performanceScoringWeights(appraisal);
  const weight = isHr ? weights.hr : weights.department;
  const percentage = earned / possible * 100;
  if (appraisal.scoringPolicy === 'smarthr') {
    const roundedPercentage = roundScore(percentage);
    return { earned, possible, weight, percentage: roundedPercentage, weighted: roundScore(roundedPercentage * weight / 100) };
  }
  return { earned, possible, weight, percentage, weighted: earned / possible * weight };
}

export function calculatePerformanceScore(appraisal: PerformanceAppraisal): PerformanceScore | undefined {
  const department = performanceAssessmentMetrics(appraisal, 'officer')?.weighted;
  const hr = performanceAssessmentMetrics(appraisal, 'hr')?.weighted;
  if (department === undefined || hr === undefined) return appraisal.publishedScore;
  const goal = performanceGoalMetrics(appraisal)?.weighted;
  if (appraisal.appraisalClass === 'Class A' && goal === undefined) return undefined;
  const total = (goal ?? 0) + department + hr;
  if (appraisal.customScoringPolicy) {
    const roundedTotal = roundScore(total);
    const { grades } = appraisal.customScoringPolicy;
    const grade = performanceGrades.find(band => roundedTotal >= grades[band].minimum) ?? 'E';
    return { goal, department, hr, total: roundedTotal, grade };
  }
  if (appraisal.scoringPolicy === 'smarthr') {
    const roundedTotal = roundScore(total);
    return { goal, department, hr, total: roundedTotal, grade: smartHrGradeForScore(roundedTotal) };
  }
  return { goal, department, hr, total, grade: performanceGradeForScore(total) };
}

function performanceCompensationBand(appraisal: Pick<PerformanceAppraisal, 'managerIncrement'>, cycle: PerformanceCycle, grade: PerformanceGrade) {
  const custom = cycle.customScoringPolicy?.grades[grade];
  if (custom) return { ...custom, includesCpi: false };
  if (cycle.scoringPolicy === 'smarthr') return { ...smartHrGradePolicy[grade === 'E' ? 'D' : grade], includesCpi: false };
  return {
    ...workbookGradePolicy[grade],
    increment: appraisal.managerIncrement ? 0 : workbookGradePolicy[grade].increment,
    includesCpi: appraisal.managerIncrement || grade !== 'E',
  };
}

function performanceBonusFactors(cycle: PerformanceCycle) {
  const usesBasicSalaryForBonus = cycle.scoringPolicy === 'smarthr' || cycle.scoringPolicy === 'custom';
  const achievement = usesBasicSalaryForBonus ? 100 : Math.max(100, Math.min(150, cycle.achievementPercent));
  const bonusPeriodFactor = !usesBasicSalaryForBonus && cycle.bonusPeriod === 'Six months' ? 0.5 : 1;
  return { usesBasicSalaryForBonus, achievement, bonusPeriodFactor };
}

export function performanceCompensationFormulaReference(appraisal: Pick<PerformanceAppraisal, 'managerIncrement'>, cycle: PerformanceCycle) {
  return {
    bands: performanceGrades.filter(grade => cycle.customScoringPolicy || cycle.scoringPolicy !== 'smarthr' || grade !== 'E')
      .map(grade => ({ grade, ...performanceCompensationBand(appraisal, cycle, grade) })),
    cpiPercent: cycle.scoringPolicy === undefined ? cycle.cpiPercent : undefined,
    ...performanceBonusFactors(cycle),
  };
}

export function performanceCompensationRecommendation(appraisal: PerformanceAppraisal, cycle: PerformanceCycle, score: PerformanceScore) {
  const grade = !cycle.customScoringPolicy && cycle.scoringPolicy === 'smarthr' ? smartHrGradeForScore(score.total) : score.grade;
  const { increment, includesCpi, bonus } = performanceCompensationBand(appraisal, cycle, grade);
  return { increment: increment + (includesCpi ? cycle.cpiPercent : 0), bonus };
}

function firstAnniversary(joined: string) {
  const [year, month, day] = joined.split('-').map(Number);
  const endOfMonth = new Date(Date.UTC(year + 1, month, 0)).getUTCDate();
  return `${year + 1}-${String(month).padStart(2, '0')}-${String(Math.min(day, endOfMonth)).padStart(2, '0')}`;
}

function buildPerformanceCompensation(
  appraisal: PerformanceAppraisal, cycle: PerformanceCycle, notes: string, legacyOverrides: LegacyCompensationOverrides = {},
): PerformanceCompensation | undefined {
  const score = calculatePerformanceScore(appraisal);
  const salary = appraisal.baseSalary;
  if (!score || salary === null) return undefined;
  const recommendation = performanceCompensationRecommendation(appraisal, cycle, score);
  const { usesBasicSalaryForBonus, achievement, bonusPeriodFactor } = performanceBonusFactors(cycle);
  const increment = legacyOverrides.incrementOverride ?? Math.round(salary * recommendation.increment / 100);
  const increasedSalary = salary + increment;
  const bonusSalary = legacyOverrides.bonusSalaryOverride ?? (usesBasicSalaryForBonus ? salary : increasedSalary);
  const bonus = legacyOverrides.bonusOverride ?? Math.round(bonusSalary * achievement / 100 * recommendation.bonus * bonusPeriodFactor);
  const firstEligible = firstAnniversary(appraisal.joined);
  const nextDay = new Date(Date.parse(`${cycle.endDate}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return { ...legacyOverrides, notes, increment, increasedSalary, bonusSalary, bonus, achievement, increaseEffectiveDate: firstEligible > nextDay ? firstEligible : nextDay };
}

export function calculatePerformanceCompensation(
  appraisal: PerformanceAppraisal, cycle: PerformanceCycle, draft: PerformanceCompensationDraft,
): PerformanceCompensation | undefined {
  return buildPerformanceCompensation(appraisal, cycle, draft.notes);
}

function text(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max;
}
function number(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function scoringPolicyNameKey(name: string) {
  return name.normalize('NFC').trim().toLowerCase();
}

function validCriteria(criteria: unknown): boolean {
  return Array.isArray(criteria) && criteria.length > 0
    && Array.from(criteria).every(label => typeof label === 'string' && label.trim().length > 0 && label.trim().length <= 240)
    && new Set(criteria.map(scoringPolicyNameKey)).size === criteria.length;
}

function validateScoringPolicy(draft: PerformanceScoringPolicyDraft) {
  if (!draft || !text(draft.name, 100) || !draft.name.trim()) return 'Enter a scoring policy name of up to 100 characters.';
  if (!draft.weights) return 'Enter the goal, department, and HR weights.';
  const { goal, department, hr } = draft.weights;
  if (![goal, department, hr].every(weight => number(weight, 0, 100) && weight > 0) || Math.abs(goal + department + hr - 100) > 1e-9) {
    return 'Enter positive weights for goals, department, and HR that add up to 100%.';
  }
  if (!draft.grades || !performanceGrades.every(grade => {
    const band = draft.grades[grade];
    return band && number(band.minimum, 0, 100) && number(band.increment, 0, 100) && number(band.bonus, 0, 100);
  })) return 'Enter each grade threshold, increment percentage, and bonus multiplier from 0 to 100.';
  if (draft.grades.E.minimum !== 0 || performanceGrades.slice(1).some((grade, index) => draft.grades[grade].minimum >= draft.grades[performanceGrades[index]].minimum)) {
    return 'Set grade thresholds in descending order from A to E, with grade E starting at 0%.';
  }
  if (draft.criteria !== undefined) {
    if (!validCriteria(draft.criteria?.officer)) return 'Enter one or more unique officer criteria of up to 240 characters each.';
    if (!validCriteria(draft.criteria?.hr)) return 'Enter one or more unique HR criteria of up to 240 characters each.';
  }
  return null;
}

function copyScoringPolicy({ name, weights, grades, criteria }: PerformanceScoringPolicyDraft, id: string): PerformanceScoringPolicy {
  return { id, name: name.trim(), weights: { ...weights }, grades: {
    A: { ...grades.A }, B: { ...grades.B }, C: { ...grades.C }, D: { ...grades.D }, E: { ...grades.E },
  }, criteria: {
    officer: (criteria?.officer ?? departmentCriteria).map(label => label.trim()),
    hr: (criteria?.hr ?? hrCriteria).map(label => label.trim()),
  } };
}

function validCycle(cycle: PerformanceCycleDraft) {
  return text(cycle.name, 100) && Boolean(cycle.name.trim()) && isCalendarDate(cycle.startDate) && isCalendarDate(cycle.endDate)
    && cycle.startDate < cycle.endDate && cycle.endDate < '9999-12-31' && text(cycle.corporateGoals, 1500) && number(cycle.cpiPercent, 0, 100)
    && number(cycle.achievementPercent, 0, 500) && (cycle.bonusPeriod === 'Full' || cycle.bonusPeriod === 'Six months')
    && (cycle.scoringPolicy === undefined || cycle.scoringPolicy === 'smarthr' || cycle.scoringPolicy === 'custom');
}
function validGoal(goal: PerformanceGoalDraft, cycle: PerformanceCycle) {
  return text(goal.title, 160) && Boolean(goal.title.trim()) && text(goal.action, 600) && Boolean(goal.action.trim())
    && text(goal.measure, 300) && Boolean(goal.measure.trim()) && isCalendarDate(goal.dueDate)
    && goal.dueDate >= cycle.startDate && goal.dueDate <= cycle.endDate;
}
function validRating(rating: Rating | undefined, count: number): rating is Rating {
  return Boolean(rating && Array.isArray(rating.grades) && rating.grades.length === count
    && Array.from(rating.grades).every(grade => performanceGrades.includes(grade)) && text(rating.notes, 1000));
}
function validStoredCompensation(compensation: PerformanceCompensation) {
  return text(compensation.notes, 1000) && [compensation.incrementOverride, compensation.bonusSalaryOverride, compensation.bonusOverride]
    .every(value => value === undefined || (number(value, 0, 999_999_999_999) && Number.isInteger(value)));
}

function recordActivity(appraisal: PerformanceAppraisal, actor: PerformanceActor, title: string, notes = ''): PerformanceAppraisal {
  return { ...appraisal, activity: [...appraisal.activity, { title, notes: notes.trim(), actorId: actor.userId, date: new Date().toISOString() }] };
}

export function performanceAppraisalEligibility(
  employee: Employee, cycle: PerformanceCycle, actor: Pick<PerformanceActor, 'isWorkspaceAdmin' | 'employeeId'>,
): string | null {
  if (!isCalendarDate(employee.joined) || !number(employee.salary, 0, 999_999_999_999)) {
    return 'Choose an employee with a joining date and basic salary in your staff scope.';
  }
  if (!actor.isWorkspaceAdmin && employee.id === actor.employeeId) return 'Another administrator must create your appraisal.';
  if (employee.joined > cycle.endDate || (employee.employmentEndedOn && employee.employmentEndedOn < cycle.startDate)) {
    return 'This employee was outside the appraisal period.';
  }
  return null;
}

function newAppraisal(draft: PerformanceAppraisalDraft, employee: Employee, cycle: PerformanceCycle): PerformanceAppraisal {
  return {
    ...draft, id: crypto.randomUUID(), employeeName: employee.name, department: employee.department, position: employee.role,
    joined: employee.joined, baseSalary: employee.salary, scoringPolicy: cycle.scoringPolicy,
    customScoringPolicy: cycle.customScoringPolicy,
    stage: draft.appraisalClass === 'Class A' ? 'goal-draft' : 'department-assessment',
    goals: [], acknowledgments: [], activity: [],
  };
}

export function applyPerformanceAction(data: PerformanceData, action: PerformanceAction, actor: PerformanceActor): PerformanceData | string {
  if (action.type === 'save-scoring-policy') {
    if (!actor.isWorkspaceAdmin) return 'Only the workspace administrator can manage scoring policies.';
    const failure = validateScoringPolicy(action.draft);
    if (failure) return failure;
    const policies = data.scoringPolicies ?? [];
    const name = scoringPolicyNameKey(action.draft.name);
    if (['smarthr annual appraisal (40/40/20)', 'people hr workbook appraisal'].includes(name)
      || policies.some(policy => policy.id !== action.id && scoringPolicyNameKey(policy.name) === name)) {
      return 'A scoring policy already uses that name.';
    }
    const previous = policies.find(policy => policy.id === action.id);
    if (action.id && !previous) return 'This scoring policy is no longer available.';
    const policy = copyScoringPolicy({ ...action.draft, criteria: action.draft.criteria ?? previous?.criteria }, action.id ?? crypto.randomUUID());
    const scoringPolicies = action.id ? policies.map(item => item.id === action.id ? policy : item) : [...policies, policy];
    return { ...data, scoringPolicies };
  }
  if (action.type === 'save-cycle') {
    if (!actor.isWorkspaceAdmin) return 'Only the workspace administrator can manage appraisal cycles.';
    const draft = { ...action.draft, name: action.draft.name.trim(), corporateGoals: action.draft.corporateGoals.trim() };
    if (!validCycle(draft)) return 'Enter a cycle name, a valid date range, CPI from 0 to 100%, and achievement from 0 to 500%.';
    if (data.cycles.some(cycle => cycle.id !== action.id && cycle.name.toLowerCase() === draft.name.toLowerCase())) return 'A cycle already uses that name.';
    const existing = data.cycles.find(cycle => cycle.id === action.id);
    if (action.id && !existing) return 'This cycle is no longer available.';
    if (action.id && data.appraisals.some(appraisal => appraisal.cycleId === action.id)) return 'Cycle rules are locked once an appraisal is created.';
    const policyId = draft.scoringPolicy === 'custom' ? draft.customScoringPolicyId : undefined;
    const policy = policyId && (existing?.customScoringPolicy?.id === policyId ? existing.customScoringPolicy
      : data.scoringPolicies?.find(item => item.id === policyId));
    if (draft.scoringPolicy === 'custom' && !policy) return 'Choose a saved custom scoring policy.';
    const cycle = { ...draft, id: action.id ?? crypto.randomUUID(), customScoringPolicyId: policyId,
      customScoringPolicy: policy ? copyScoringPolicy(policy, policy.id) : undefined };
    return { ...data, cycles: action.id ? data.cycles.map(item => item.id === action.id ? cycle : item) : [...data.cycles, cycle] };
  }
  if (action.type === 'create-appraisal' || action.type === 'create-appraisals') {
    if (!(actor.isWorkspaceAdmin || actor.isAdministrator)) return 'Only an administrator can create an appraisal.';
    const batch = action.type === 'create-appraisals';
    const drafts = batch ? action.drafts : [action.draft];
    if (!Array.isArray(drafts) || !drafts.length) return 'Select at least one employee.';
    const cycleId = drafts[0]?.cycleId;
    const cycle = data.cycles.find(item => item.id === cycleId);
    if (!cycle) return 'Choose an appraisal cycle.';
    const employees = new Map(actor.employees.map(employee => [employee.id, employee]));
    const assigned = new Set(data.appraisals.filter(item => item.cycleId === cycle.id).map(item => item.employeeId));
    const selected = new Set<string>();
    const created: PerformanceAppraisal[] = [];
    for (const draft of drafts) {
      if (draft?.cycleId !== cycle.id) return 'Select employees for a single appraisal cycle.';
      const employee = employees.get(draft.employeeId);
      if (!employee || !actor.departments.includes(employee.department)) return 'Choose an employee with a joining date and basic salary in your staff scope.';
      const error = (message: string) => batch ? `${employee.name} (${employee.id}) — ${message}` : message;
      const eligibility = performanceAppraisalEligibility(employee, cycle, actor);
      if (eligibility) return error(eligibility);
      if (assigned.has(employee.id)) return error('This employee already has an appraisal for this cycle.');
      if (selected.has(employee.id)) return error('This employee was selected more than once.');
      const classA = draft.appraisalClass === 'Class A';
      if (!classA && draft.appraisalClass !== 'Class B') return error('Choose a valid appraisal class.');
      if (!classA && cycle.scoringPolicy === 'smarthr') return error('This cycle uses a three-part appraisal with goals, officer ratings, and HR ratings.');
      if (!text(draft.departmentGoal, 600) || !text(draft.teamGoal, 600) || typeof draft.managerIncrement !== 'boolean') {
        return error('Check the goal and salary policy fields.');
      }
      if (!Array.isArray(draft.acknowledgerIds) || draft.acknowledgerIds.length > 3) return error('Select up to three goal acknowledgers.');
      const reviewers = [draft.departmentOfficerId, draft.hrOfficerId, draft.compensationApproverId,
        ...(draft.ceoApproverId ? [draft.ceoApproverId] : []), ...(classA ? draft.acknowledgerIds : [draft.preparerId, draft.managerId])];
      if (reviewers.some(id => !id || id === employee.id || !employees.has(id))) {
        return error('Assign each required reviewer to another employee in your staff scope.');
      }
      const appraisal = newAppraisal({
        ...draft, acknowledgerIds: classA ? [...new Set(draft.acknowledgerIds)] : [],
        preparerId: classA ? '' : draft.preparerId, managerId: classA ? '' : draft.managerId,
        departmentGoal: draft.departmentGoal.trim(), teamGoal: draft.teamGoal.trim(),
      }, employee, cycle);
      selected.add(employee.id);
      created.push(recordActivity(appraisal, actor, 'Appraisal created'));
    }
    return { ...data, appraisals: [...data.appraisals, ...created] };
  }

  const appraisal = data.appraisals.find(item => item.id === action.id);
  const cycle = data.cycles.find(item => item.id === appraisal?.cycleId);
  if (!appraisal || !cycle) return 'This appraisal is no longer available.';
  if (action.type === 'submit-self-review' && appraisal.stage === 'goal-review' && !actor.isWorkspaceAdmin && !isPerformanceSelfReviewOpen(cycle)) {
    return 'Employee self-review opens after the appraisal cycle ends.';
  }
  if (!canActOnPerformance(appraisal, actor, cycle)) return 'The assigned reviewer or workspace administrator must complete this step.';
  function commit(patch: Partial<PerformanceAppraisal>, title: string, notes?: string): PerformanceData {
    return { ...data, appraisals: data.appraisals.map(item => item.id === appraisal?.id
      ? recordActivity({ ...item, ...patch }, actor, title, notes) : item) };
  }
  switch (action.type) {
    case 'save-goals': {
      if (appraisal.stage !== 'goal-draft') return 'Goals can be edited only in the draft stage.';
      if (action.goals.length < 1 || action.goals.length > 30 || !action.goals.every(goal => validGoal(goal, cycle))) {
        return 'Enter a goal, action plan, measure, and due date in the cycle for every row.';
      }
      const goals = action.goals.map(goal => ({ title: goal.title.trim(), action: goal.action.trim(), measure: goal.measure.trim(), dueDate: goal.dueDate }));
      const stage = !action.submit ? 'goal-draft' : appraisal.acknowledgerIds.length ? 'goal-acknowledgment' : 'goal-approval';
      return commit({ stage, goals, acknowledgments: [] }, action.submit ? 'Goals submitted' : 'Goal draft saved');
    }
    case 'acknowledge-goals': {
      if (appraisal.stage !== 'goal-acknowledgment') return 'The appraisal is not awaiting goal acknowledgment.';
      const reviewer = actor.isWorkspaceAdmin
        ? appraisal.acknowledgerIds.find(id => !appraisal.acknowledgments.includes(id))
        : actor.employeeId;
      if (!reviewer) return 'No acknowledgment is outstanding.';
      const acknowledgments = [...appraisal.acknowledgments, reviewer];
      const stage = acknowledgments.length === appraisal.acknowledgerIds.length ? 'goal-approval' : 'goal-acknowledgment';
      return commit({ stage, acknowledgments }, 'Goals acknowledged');
    }
    case 'decide-goals':
      if (appraisal.stage !== 'goal-approval') return 'The appraisal is not awaiting goal approval.';
      if (!text(action.notes, 1000) || (!action.approve && !action.notes.trim())) return 'Enter a reason for returning the goals.';
      return commit({ stage: action.approve ? 'goal-review' : 'goal-draft' }, action.approve ? 'Goals approved' : 'Goals returned', action.notes);
    case 'submit-self-review': {
      if (appraisal.stage !== 'goal-review') return 'The appraisal is not awaiting self-review.';
      if (!Array.isArray(action.reviews) || action.reviews.length !== appraisal.goals.length
        || Array.from(action.reviews).some(value => !text(value, 1000) || !value.trim())) return 'Enter a self-review for every goal.';
      const { selfScores } = action;
      if (selfScores !== undefined && (!Array.isArray(selfScores) || selfScores.length !== appraisal.goals.length
        || Array.from(selfScores).some(score => score !== null && !number(score, 0, 100)))) {
        return 'Enter a self-assessed achievement percentage from 0 to 100 or leave it blank for each goal.';
      }
      const goals = appraisal.goals.map((goal, index) => ({
        ...goal,
        selfReview: action.reviews[index].trim(),
        selfScore: selfScores ? selfScores[index] ?? undefined : goal.selfScore,
      }));
      return commit({ stage: 'goal-measurement', goals }, 'Self-review submitted');
    }
    case 'measure-goals':
      if (appraisal.stage !== 'goal-measurement') return 'The appraisal is not awaiting goal measurement.';
      if (!text(action.notes, 1000) || action.scores.length !== appraisal.goals.length || action.scores.some(score => !number(score, 0, 100))) return 'Enter an achievement percentage from 0 to 100 for every goal.';
      return commit({ stage: 'department-assessment', goals: appraisal.goals.map((goal, index) => ({ ...goal, score: action.scores[index] })) }, 'Goal achievement recorded', action.notes);
    case 'submit-assessment': {
      if (appraisal.stage !== 'department-assessment' && appraisal.stage !== 'hr-assessment') return 'The appraisal is not awaiting assessment.';
      const hr = appraisal.stage === 'hr-assessment';
      const rating = { grades: action.grades, notes: action.notes };
      const criteria = performanceAssessmentCriteria(appraisal, hr ? 'hr' : 'officer');
      if (!validRating(rating, criteria.length)) return 'Choose an A–E rating for every criterion before submitting.';
      if (hr) {
        const publishedScore = calculatePerformanceScore({ ...appraisal, hrRating: rating });
        if (!publishedScore) return 'Finish the earlier appraisal steps before submitting the HR assessment.';
        return commit({ stage: 'compensation', hrRating: rating, publishedScore }, 'HR assessment submitted', action.notes);
      }
      return commit({ stage: appraisal.appraisalClass === 'Class B' ? 'manager-review' : 'hr-assessment', departmentRating: rating }, 'Department assessment submitted', action.notes);
    }
    case 'decide-department':
      if (appraisal.stage !== 'manager-review' && appraisal.stage !== 'officer-review') return 'The department assessment is not awaiting approval.';
      if (!text(action.notes, 1000) || (!action.approve && !action.notes.trim())) return 'Enter a reason for returning the assessment.';
      return commit({ stage: !action.approve ? 'department-assessment' : appraisal.stage === 'manager-review' ? 'officer-review' : 'hr-assessment' },
        action.approve ? `${performanceStages[appraisal.stage]} recorded` : 'Department assessment returned', action.notes);
    case 'propose-compensation': {
      if (appraisal.stage !== 'compensation') return 'The appraisal is not awaiting a compensation proposal.';
      const { draft } = action;
      if (!text(draft?.notes, 1000)) return 'Enter proposal remarks of up to 1000 characters.';
      const compensation = calculatePerformanceCompensation(appraisal, cycle, { notes: draft.notes.trim() });
      if (!compensation) return 'Complete the appraisal score before proposing compensation.';
      return commit({ stage: 'compensation-approval', compensation }, 'Compensation proposed', draft.notes);
    }
    case 'decide-compensation':
      if (appraisal.stage !== 'compensation-approval' || !appraisal.compensation) return 'Compensation is not awaiting approval.';
      if (!text(action.notes, 1000) || (!action.approve && !action.notes.trim())) return 'Enter a reason for returning the proposal.';
      return commit({ stage: !action.approve ? 'compensation' : appraisal.ceoApproverId ? 'ceo-review' : 'approved' },
        action.approve ? 'Compensation approved' : 'Compensation returned', action.notes);
    case 'decide-ceo':
      if (appraisal.stage !== 'ceo-review' || !appraisal.compensation) return 'The appraisal is not awaiting CEO sign-off.';
      if (!text(action.notes, 1000) || (!action.approve && !action.notes.trim())) return 'Enter a reason for returning the proposal.';
      return commit({ stage: action.approve ? 'approved' : 'compensation' }, action.approve ? 'CEO sign-off recorded' : 'Compensation returned', action.notes);
    case 'publish-result':
      if (appraisal.stage !== 'approved' || !appraisal.compensation || !appraisal.publishedScore) return 'Finish the required appraisal approvals before publishing the result.';
      return commit({ stage: 'published' }, 'Result published');
  }
}

function restoreAppraisal(value: unknown, cycles: PerformanceCycle[]): PerformanceAppraisal | undefined {
  if (!value || typeof value !== 'object') return;
  const row = value as PerformanceAppraisal;
  const cycle = cycles.find(item => item.id === row.cycleId);
  if (!cycle || !row.id || !row.employeeId || !text(row.employeeName, 160) || !text(row.department, 120)
    || !text(row.position, 120) || !isCalendarDate(row.joined) || !number(row.baseSalary, 0, 999_999_999_999)
    || !(row.appraisalClass === 'Class A' || row.appraisalClass === 'Class B')
    || (cycle.scoringPolicy === 'smarthr' && row.appraisalClass !== 'Class A')
    || !Object.hasOwn(performanceStages, row.stage)
    || ![row.employeeId, row.id, row.hrOfficerId, row.departmentOfficerId, row.compensationApproverId, row.preparerId, row.managerId].every(item => text(item, 150))
    || (row.ceoApproverId !== undefined && !text(row.ceoApproverId, 150))
    || !text(row.departmentGoal, 600) || !text(row.teamGoal, 600) || typeof row.managerIncrement !== 'boolean'
    || !Array.isArray(row.acknowledgerIds) || !row.acknowledgerIds.every(item => text(item, 150))
    || !Array.isArray(row.acknowledgments) || !row.acknowledgments.every(item => row.acknowledgerIds.includes(item))
    || !Array.isArray(row.goals) || row.goals.length > 30 || !row.goals.every(goal => goal && validGoal(goal, cycle)
      && (goal.selfReview === undefined || text(goal.selfReview, 1000))
      && (goal.selfScore === undefined || number(goal.selfScore, 0, 100))
      && (goal.score === undefined || number(goal.score, 0, 100)))
    || (row.departmentRating !== undefined && !validRating(row.departmentRating, performanceAssessmentCriteria(cycle, 'officer').length))
    || (row.hrRating !== undefined && !validRating(row.hrRating, performanceAssessmentCriteria(cycle, 'hr').length))
    || !Array.isArray(row.activity) || !row.activity.every(item => item && text(item.date, 35) && text(item.title, 120)
      && text(item.actorId, 150) && text(item.notes, 1000))) return;
  const restored = { ...row, scoringPolicy: cycle.scoringPolicy, customScoringPolicy: cycle.customScoringPolicy, compensation: undefined, publishedScore: undefined };
  const score = calculatePerformanceScore(restored);
  const compensation = row.compensation && validStoredCompensation(row.compensation)
    ? buildPerformanceCompensation(restored, cycle, row.compensation.notes, {
      incrementOverride: row.compensation.incrementOverride, bonusSalaryOverride: row.compensation.bonusSalaryOverride,
      bonusOverride: row.compensation.bonusOverride,
    }) : undefined;
  return { ...restored, compensation, publishedScore: score };
}

function restoreScoringPolicy(value: unknown): PerformanceScoringPolicy | undefined {
  if (!value || typeof value !== 'object') return;
  const policy = value as PerformanceScoringPolicy;
  if (text(policy.id, 150) && policy.id && !validateScoringPolicy(policy)) return copyScoringPolicy(policy, policy.id);
}

function restoreCycle(value: unknown): PerformanceCycle | undefined {
  if (!value || typeof value !== 'object') return;
  const cycle = value as PerformanceCycle;
  if (!text(cycle.id, 150) || !cycle.id || !validCycle(cycle)) return;
  if (cycle.scoringPolicy !== 'custom') return { ...cycle, customScoringPolicyId: undefined, customScoringPolicy: undefined };
  const policy = restoreScoringPolicy(cycle.customScoringPolicy);
  if (policy && policy.id === cycle.customScoringPolicyId) return { ...cycle, customScoringPolicy: policy };
}

export function restorePerformanceData(value: unknown): PerformanceData {
  if (!value || typeof value !== 'object') return initialPerformanceData;
  const saved = value as Partial<PerformanceData>;
  const scoringPolicies = Array.isArray(saved.scoringPolicies) ? saved.scoringPolicies.flatMap(item => {
    const policy = restoreScoringPolicy(item);
    return policy ? [policy] : [];
  }) : [];
  const cycles = Array.isArray(saved.cycles) ? saved.cycles.flatMap(item => {
    const cycle = restoreCycle(item);
    return cycle ? [cycle] : [];
  }) : [];
  const appraisals = Array.isArray(saved.appraisals) ? saved.appraisals.flatMap(item => {
    const row = restoreAppraisal(item, cycles);
    return row ? [row] : [];
  }) : [];
  if (cycles.some(cycle => cycle.id === smartHrDemoCycle.id)) return { cycles, appraisals, scoringPolicies };
  return { cycles: [...cycles, smartHrDemoCycle], appraisals: [...appraisals, ...smartHrDemoAppraisals], scoringPolicies };
}

const demoCycle: PerformanceCycle = {
  id: 'performance-fy-2026-27', name: 'FY 2026–27',
  startDate: '2026-04-01', endDate: '2027-03-31', corporateGoals: 'Improve service quality and strengthen team capability.',
  cpiPercent: 5.5, achievementPercent: 112.68, bonusPeriod: 'Full',
};
const priorDemoCycle: PerformanceCycle = {
  ...demoCycle, id: 'performance-fy-2025-26', name: 'FY 2025–26',
  startDate: '2025-04-01', endDate: '2026-03-31', corporateGoals: 'Strengthen record accuracy and service delivery.',
};
const smartHrDemoCycle: PerformanceCycle = {
  ...demoCycle, id: 'performance-smarthr-fy-2026-27', name: 'FY 2026–27 Annual Appraisal',
  scoringPolicy: 'smarthr', cpiPercent: 0, achievementPercent: 100,
};
const createDemo = (employee: Employee, appraisalClass: AppraisalClass): PerformanceAppraisal => ({
  id: `appraisal-${employee.id}`, employeeId: employee.id, employeeName: employee.name, cycleId: demoCycle.id,
  appraisalClass, department: employee.department, position: employee.role, joined: employee.joined, baseSalary: employee.salary,
  departmentOfficerId: 'EMP-0183', hrOfficerId: 'EMP-0102', compensationApproverId: 'EMP-0102',
  preparerId: appraisalClass === 'Class A' ? '' : 'EMP-0268', managerId: appraisalClass === 'Class A' ? '' : 'EMP-0115',
  departmentGoal: 'Make service handovers more reliable.', teamGoal: '', managerIncrement: false, acknowledgerIds: [],
  stage: appraisalClass === 'Class A' ? 'goal-draft' : 'department-assessment',
  goals: appraisalClass === 'Class A' ? [{
    title: 'Improve handover quality', action: 'Review the handover checklist with the team each month.',
    measure: 'Document twelve monthly checklist reviews.', dueDate: '2027-03-31',
  }] : [],
  acknowledgments: [], activity: [],
});

function publishedDemo(employee: Employee): PerformanceAppraisal {
  const appraisal: PerformanceAppraisal = {
    ...createDemo(employee, 'Class A'), cycleId: priorDemoCycle.id, managerIncrement: true, stage: 'published',
    departmentGoal: 'Keep monthly financial controls up to date.',
    goals: [{
      title: 'Improve month-end controls', action: 'Run the monthly checklist and resolve outstanding items.',
      measure: 'Review the checklist with the team each month.', dueDate: priorDemoCycle.endDate,
      selfReview: 'Completed the monthly checks and documented follow-ups.', score: 85,
    }],
    departmentRating: { grades: departmentCriteria.map(() => 'B'), notes: '' },
    hrRating: { grades: hrCriteria.map(() => 'A'), notes: '' },
    activity: [
      { title: 'Compensation approved', date: '2026-04-10T04:00:00Z', actorId: 'EMP-0102', notes: '' },
      { title: 'Result published', date: '2026-04-10T04:05:00Z', actorId: 'workspace-admin', notes: '' },
    ],
  };
  return {
    ...appraisal, publishedScore: calculatePerformanceScore(appraisal),
    compensation: calculatePerformanceCompensation(appraisal, priorDemoCycle, { notes: '' }),
  };
}

function demoGrades(total: number, count: number) {
  const extra = total - count;
  return Array.from({ length: count }, (_, index) => performanceGrades[4 - Math.min(4, Math.max(0, extra - index * 4))]);
}

const smartHrDemoAppraisals = [
  { employeeId: 'EMP-0248', goalScore: 92, officerPoints: 98, hrPoints: 82 },
  { employeeId: 'EMP-0221', goalScore: 80, officerPoints: 85, hrPoints: 72 },
  { employeeId: 'EMP-0183', goalScore: 70, officerPoints: 72, hrPoints: 65 },
].flatMap(({ employeeId, goalScore, officerPoints, hrPoints }) => {
  const employee = initialEmployees.find(item => item.id === employeeId);
  if (!employee) return [];
  const sample = createDemo(employee, 'Class A');
  const appraisal: PerformanceAppraisal = {
    ...sample, id: `annual-${sample.id}`, cycleId: smartHrDemoCycle.id, scoringPolicy: smartHrDemoCycle.scoringPolicy,
    departmentOfficerId: 'EMP-0115', stage: 'published',
    goals: sample.goals.map(goal => ({ ...goal, score: goalScore, selfReview: 'Recorded progress against the annual target.' })),
    departmentRating: { grades: demoGrades(officerPoints, departmentCriteria.length), notes: '' },
    hrRating: { grades: demoGrades(hrPoints, hrCriteria.length), notes: '' },
  };
  return [{
    ...appraisal, publishedScore: calculatePerformanceScore(appraisal),
    compensation: calculatePerformanceCompensation(appraisal, smartHrDemoCycle, { notes: '' }),
  }];
});

export const initialPerformanceData: PerformanceData = {
  cycles: [demoCycle, priorDemoCycle, smartHrDemoCycle],
  appraisals: [
    ...initialEmployees.filter(employee => employee.id === 'EMP-0206').map(employee => createDemo(employee, 'Class A')),
    ...initialEmployees.filter(employee => employee.id === 'EMP-0301').map(employee => createDemo(employee, 'Class B')),
    ...initialEmployees.filter(employee => employee.id === 'EMP-0115').map(publishedDemo),
    ...smartHrDemoAppraisals,
  ],
};
