import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, CheckCircle2, Copy, History, Plus, Target, Trash2 } from 'lucide-react';
import { WORKSPACE_ADMIN_ID } from '../accessControl';
import { Avatar, Badge } from '../components/ui';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { RadioGroup, RadioGroupItem } from '../components/ui/radio-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { formatDate, money } from '../data';
import {
  calculatePerformanceCompensation, calculatePerformanceScore, canActOnPerformance, isPerformanceSelfReviewOpen,
  performanceAssessmentCriteria, performanceAssessmentMetrics, performanceCompensationFormulaReference, performanceCompensationRecommendation, performanceGoalMetrics,
  performanceGradePoints, performanceGrades, performanceScoringWeights, performanceStages,
  type PerformanceAction, type PerformanceActor, type PerformanceAppraisal, type PerformanceCompensation,
  type PerformanceCycle, type PerformanceGoalDraft, type PerformanceGrade, type PerformanceStage,
} from '../performance';
import { useStore } from '../store';
import { PerformanceSalaryHistory } from './PerformanceSalaryHistory';

type Dispatch = (action: PerformanceAction) => void;
const number = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const percent = (value: number) => `${number.format(value)}%`;
const amount = (value: number) => `MMK ${money(value)}`;
const dateText = (date: string) => formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' });

const appraisalTabs = [
  { id: 'goal-plan', label: 'Goal & Action Plan Approval' },
  { id: 'goal-assessment', label: 'Goal Assessment' },
  { id: 'officer-grading', label: 'Officer Grading' },
  { id: 'hr-grading', label: 'HR Officer Grading' },
  { id: 'calculation', label: 'Calculation, Increment & Bonus' },
  { id: 'history', label: 'Salary & Movement History' },
] as const;
type AppraisalTab = typeof appraisalTabs[number]['id'];
const stageTabs: Record<PerformanceStage, AppraisalTab> = {
  'goal-draft': 'goal-plan', 'goal-acknowledgment': 'goal-plan', 'goal-approval': 'goal-plan',
  'goal-review': 'goal-assessment', 'goal-measurement': 'goal-assessment',
  'department-assessment': 'officer-grading', 'manager-review': 'officer-grading', 'officer-review': 'officer-grading',
  'hr-assessment': 'hr-grading', compensation: 'calculation', 'compensation-approval': 'calculation',
  'ceo-review': 'calculation', approved: 'calculation', published: 'calculation',
};
const consoleTabs: Record<string, AppraisalTab | undefined> = {
  '#/performance/goals': 'goal-plan', '#/performance/officer-appraisal': 'officer-grading', '#/performance/hr-appraisal': 'hr-grading',
  '#/performance/final-appraisal': 'calculation', '#/performance/overview': 'calculation', '#/performance/reports': 'calculation',
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="panel min-w-0">
    <header className="border-b border-line px-4 py-3 sm:px-5"><h2 className="text-sm font-bold text-ink">{title}</h2></header>
    <div className="p-4 sm:p-5">{children}</div>
  </section>;
}

function Metrics({ items }: { items: [string, ReactNode][] }) {
  return <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
    {items.map(([label, value]) => <div className="min-w-0 rounded-lg bg-background p-3" key={label}>
      <dt className="text-xs text-ink/70">{label}</dt><dd className="break-words text-base font-bold text-ink">{value}</dd>
    </div>)}
  </dl>;
}

function Notes({ label = 'Remarks', name = 'notes', value, onChange, defaultValue, required }: {
  label?: string; name?: string; value?: string; onChange?: (value: string) => void; defaultValue?: string; required?: boolean;
}) {
  return <label className="field">{label}
    <textarea name={name} value={value} onChange={onChange ? event => onChange(event.target.value) : undefined}
      defaultValue={defaultValue} required={required} className="input min-h-24 resize-y" maxLength={1000} />
  </label>;
}

function GoalsDraft({ appraisal, cycle, dispatch }: { appraisal: PerformanceAppraisal; cycle: PerformanceCycle; dispatch: Dispatch }) {
  const emptyGoal = { title: '', action: '', measure: '', dueDate: cycle.endDate };
  const inputGoals = appraisal.goals.length ? appraisal.goals : [emptyGoal];
  const [goals, setGoals] = useState(inputGoals.map((goal, id) => ({ ...goal, id })));
  const [nextId, setNextId] = useState(inputGoals.length);
  function change(id: number, field: keyof PerformanceGoalDraft, value: string) {
    setGoals(rows => rows.map(row => row.id === id ? { ...row, [field]: value } : row));
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    dispatch({ type: 'save-goals', id: appraisal.id, goals, submit: !(submitter instanceof HTMLButtonElement && submitter.value === 'draft') });
  }
  return <form className="grid gap-4" onSubmit={submit}>
    {goals.map((goal, index) => <fieldset key={goal.id} className="rounded-xl border border-line p-3 sm:p-4">
      <legend className="px-2 text-sm font-semibold text-ink">Goal {index + 1}</legend>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="field">Goal name<Input aria-label={`Goal name ${index + 1}`} value={goal.title}
          onChange={event => change(goal.id, 'title', event.target.value)} maxLength={160} required /></label>
        <DatePicker label={`Goal ${index + 1} due date`} min={cycle.startDate} max={cycle.endDate} value={goal.dueDate}
          onValueChange={value => change(goal.id, 'dueDate', value)} required />
        <label className="field">Action plan<Input aria-label={`Action plan ${index + 1}`} value={goal.action}
          onChange={event => change(goal.id, 'action', event.target.value)} maxLength={600} required /></label>
        <label className="field">Success measure<Input aria-label={`Success measure ${index + 1}`} value={goal.measure}
          onChange={event => change(goal.id, 'measure', event.target.value)} maxLength={300} required /></label>
      </div>
      {goals.length > 1 && <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => setGoals(rows => rows.filter(row => row.id !== goal.id))}>
        <Trash2 size={14} />Remove goal {index + 1}
      </Button>}
    </fieldset>)}
    <div className="flex flex-wrap justify-between gap-3">
      <Button type="button" variant="outline" disabled={goals.length === 30} onClick={() => {
        setGoals(rows => [...rows, { ...emptyGoal, id: nextId }]);
        setNextId(nextId + 1);
      }}><Plus size={16} />Add goal</Button>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="outline" value="draft">Save draft</Button>
        <Button type="submit" value="submit">Submit goals</Button>
      </div>
    </div>
  </form>;
}

function GoalMetrics({ appraisal }: { appraisal: PerformanceAppraisal }) {
  const goal = performanceGoalMetrics(appraisal);
  const weight = performanceScoringWeights(appraisal).goal;
  return <Metrics items={[
    ['Goals', appraisal.goals.length],
    ['Average officer score', goal ? percent(goal.percentage) : 'Pending'],
    ['Goal contribution', goal ? `${number.format(goal.weighted)} / ${number.format(weight)}` : `Pending · ${percent(weight)} weight`],
  ]} />;
}

function GoalEvaluation({ appraisal, dispatch }: { appraisal: PerformanceAppraisal; dispatch: Dispatch }) {
  const self = appraisal.stage === 'goal-review';
  const [officerScores, setOfficerScores] = useState(() => appraisal.goals.map(goal => String(goal.score ?? '')));
  const scoredAppraisal = { ...appraisal, goals: appraisal.goals.map((goal, index) => {
    const score = Number(officerScores[index]);
    return { ...goal, score: officerScores[index] && Number.isFinite(score) && score >= 0 && score <= 100 ? score : undefined };
  }) };
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    dispatch(self ? { type: 'submit-self-review', id: appraisal.id,
      reviews: form.getAll('review').map(String), selfScores: form.getAll('selfScore').map(value => value === '' ? null : Number(value)) }
      : { type: 'measure-goals', id: appraisal.id, scores: officerScores.map(value => value ? Number(value) : Number.NaN), notes: String(form.get('notes') ?? '') });
  }
  return <form className="grid gap-4" onSubmit={submit}>
    {!self && <GoalMetrics appraisal={scoredAppraisal} />}
    {appraisal.goals.map((goal, index) => <div key={index} className="grid gap-3 rounded-xl border border-line p-4">
      <div><h3 className="break-words font-semibold text-ink">{goal.title}</h3>
        <p className="mt-1 break-words text-sm text-ink/70">{goal.measure}</p></div>
      {self ? <>
        <label className="field w-full sm:max-w-56">Self-score for goal {index + 1} (%)
          <Input type="number" name="selfScore" min={0} max={100} step="any" defaultValue={goal.selfScore} />
        </label>
        <Notes label={`Self-review for goal ${index + 1}`} name="review" defaultValue={goal.selfReview} required />
      </>
        : <>
          {goal.selfScore !== undefined && <p className="text-sm text-ink/70">Employee self-score · {percent(goal.selfScore)}</p>}
          <p className="whitespace-pre-wrap break-words text-sm text-ink/70">{goal.selfReview}</p>
          <label className="field w-full sm:max-w-48">Goal {index + 1} achievement (%)
            <Input type="number" min={0} max={100} step="any" value={officerScores[index]} required
              onChange={event => {
                const { value } = event.target;
                setOfficerScores(scores => scores.map((score, cursor) => cursor === index ? value : score));
              }} />
          </label>
        </>}
    </div>)}
    {!self && <Notes label="Officer remarks" />}
    <div><Button type="submit">{self ? 'Submit self-review' : 'Save goal measurement'}</Button></div>
  </form>;
}

function AssessmentForm({ appraisal, dispatch }: { appraisal: PerformanceAppraisal; dispatch: Dispatch }) {
  const isHr = appraisal.stage === 'hr-assessment';
  const kind = isHr ? 'hr' : 'officer';
  const criteria = performanceAssessmentCriteria(appraisal, kind);
  const previous = isHr ? appraisal.hrRating : appraisal.departmentRating;
  const [grades, setGrades] = useState<(PerformanceGrade | '')[]>(() => criteria.map((_, index) => previous?.grades[index] ?? ''));
  const rated = grades.filter((grade): grade is PerformanceGrade => grade !== '');
  const answered = rated.length;
  const score = performanceAssessmentMetrics({
    ...appraisal, [isHr ? 'hrRating' : 'departmentRating']: { grades: rated, notes: '' },
  }, kind);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (answered !== criteria.length) return;
    dispatch({ type: 'submit-assessment', id: appraisal.id, grades: rated,
      notes: String(new FormData(event.currentTarget).get('notes') ?? '') });
  }
  return <form className="grid gap-4" onSubmit={submit}>
    <AssessmentMetrics appraisal={appraisal} kind={kind} score={score} earned={rated.reduce((sum, grade) => sum + performanceGradePoints[grade], 0)} />
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-ink/70">
      <p>{performanceGrades.map(grade => `${grade} = ${performanceGradePoints[grade]}`).join(' · ')} points</p>
      <p aria-live="polite">{answered} of {criteria.length} criteria rated</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      {criteria.map((criterion, index) => {
        const criterionId = `performance-rating-${index}`;
        return <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-line p-3" key={index}>
          <p id={criterionId} className="break-words text-sm font-semibold text-ink">{criterion}</p>
          <RadioGroup name={criterionId} aria-labelledby={criterionId} value={grades[index]}
            className="mt-auto grid w-full max-w-64 grid-cols-5 gap-1.5"
            onValueChange={value => setGrades(items => items.map((item, cursor) => cursor === index ? value : item))}>
            {performanceGrades.map(grade => <RadioGroupItem key={grade} value={grade}
              aria-label={`${grade} · ${performanceGradePoints[grade]} points`}
              className="grid h-11 cursor-pointer place-items-center rounded-md border border-line bg-surface text-sm font-semibold text-ink
                transition-colors hover:border-brand hover:bg-brand-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand
                focus-visible:ring-offset-2 data-[checked]:border-brand data-[checked]:bg-brand data-[checked]:text-white">
              {grade}
            </RadioGroupItem>)}
          </RadioGroup>
        </div>;
      })}
    </div>
    <Notes defaultValue={previous?.notes} />
    <div><Button type="submit" disabled={answered !== criteria.length}>{isHr ? 'Submit HR assessment' : 'Submit department assessment'}</Button></div>
  </form>;
}

function AssessmentMetrics({ appraisal, kind, score, earned }: {
  appraisal: PerformanceAppraisal;
  kind: 'officer' | 'hr';
  score: ReturnType<typeof performanceAssessmentMetrics>;
  earned?: number;
}) {
  const criteria = performanceAssessmentCriteria(appraisal, kind);
  const weights = performanceScoringWeights(appraisal);
  const weight = kind === 'hr' ? weights.hr : weights.department;
  return <Metrics items={[
    ['Criteria', criteria.length],
    ['Rating points', `${score?.earned ?? earned ?? 'Pending'} / ${criteria.length * performanceGradePoints.A}`],
    ['Percentage', score ? percent(score.percentage) : 'Pending'],
    ['Weighted contribution', score ? `${number.format(score.weighted)} / ${number.format(weight)}` : `Pending · ${percent(weight)} weight`],
  ]} />;
}

function CompensationAmounts({ baseSalary, compensation, showAchievement }: {
  baseSalary: number | null; compensation: PerformanceCompensation; showAchievement: boolean;
}) {
  const items = [
    ['Basic salary at appraisal', baseSalary === null ? 'Unavailable' : amount(baseSalary)],
    ['Salary increment', amount(compensation.increment)], ['Increased monthly salary', amount(compensation.increasedSalary)],
    ['Bonus salary base', amount(compensation.bonusSalary)], ['Bonus', amount(compensation.bonus)],
    ...(showAchievement ? [['Achievement used', percent(compensation.achievement)]] : []),
    ['Increase effective date', dateText(compensation.increaseEffectiveDate)],
  ];
  return <dl className="grid gap-3 rounded-xl border border-line bg-background p-4 sm:grid-cols-2 xl:grid-cols-3">
    {items.map(([label, value]) => <div className="min-w-0" key={label}>
      <dt className="text-xs text-ink/70">{label}</dt><dd className="break-words text-sm font-bold text-ink">{value}</dd>
    </div>)}
  </dl>;
}

function CompensationForm({ appraisal, cycle, dispatch }: { appraisal: PerformanceAppraisal; cycle: PerformanceCycle; dispatch: Dispatch }) {
  const preview = calculatePerformanceCompensation(appraisal, cycle, { notes: '' });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const notes = String(new FormData(event.currentTarget).get('notes') ?? '');
    dispatch({ type: 'propose-compensation', id: appraisal.id, draft: { notes } });
  }
  return <form className="grid gap-4" onSubmit={submit}>
    {preview
      ? <CompensationAmounts baseSalary={appraisal.baseSalary} compensation={preview} showAchievement={cycle.scoringPolicy === undefined} />
      : <p className="text-sm text-ink/70">A final score and basic salary are required to calculate compensation.</p>}
    <Notes label="Proposal remarks" defaultValue={appraisal.compensation?.notes} />
    <div><Button type="submit" disabled={!preview}>Submit compensation for approval</Button></div>
  </form>;
}

function CompensationFormulaReference({ appraisal, cycle }: { appraisal: PerformanceAppraisal; cycle: PerformanceCycle }) {
  const { bands, cpiPercent, usesBasicSalaryForBonus, achievement, bonusPeriodFactor } = performanceCompensationFormulaReference(appraisal, cycle);
  const bonusBase = usesBasicSalaryForBonus ? 'Basic salary' : 'Increased salary';
  const bonusFactors = usesBasicSalaryForBonus ? [] : ['achievement'];
  if (bonusPeriodFactor !== 1) bonusFactors.push(String(bonusPeriodFactor));
  return <Section title="Formula Reference">
    <div className="overflow-hidden rounded-lg border border-line">
      <table className="w-full table-fixed text-left text-xs leading-relaxed sm:text-sm" aria-label="Formula Reference">
        <colgroup><col className="w-[14%]" /><col className="w-[21%]" /><col className="w-[31%]" /><col className="w-[34%]" /></colgroup>
        <thead className="border-b border-line bg-background text-ink">
          <tr>
            <th scope="col" className="px-1 py-2 text-center sm:px-3">Grade</th>
            <th scope="col" className="px-1.5 py-2 sm:px-3">Score range</th>
            <th scope="col" className="break-words px-1.5 py-2 sm:px-3">Increment formula</th>
            <th scope="col" className="px-1.5 py-2 sm:px-3">Bonus formula</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line text-ink/80">
          {bands.map((band, index) => {
            const upper = bands[index - 1]?.minimum;
            const range = upper === undefined ? `≥ ${band.minimum}%`
              : band.minimum === 0 ? `< ${upper}%` : `${band.minimum}% to < ${upper}%`;
            const rate = band.includesCpi
              ? band.increment ? `(CPI + ${band.increment}%)` : 'CPI'
              : `${band.increment}%`;
            const increment = band.includesCpi || band.increment ? `Basic salary × ${rate}` : '0';
            const bonus = band.bonus ? [bonusBase, ...bonusFactors, band.bonus].join(' × ') : '0';
            return <tr key={band.grade}>
              <th scope="row" className="px-1 py-2.5 text-center font-bold text-brand sm:px-3">{band.grade}</th>
              <td className="break-words px-1.5 py-2.5 sm:px-3">{range}</td>
              <td className="break-words px-1.5 py-2.5 sm:px-3">{increment}</td>
              <td className="break-words px-1.5 py-2.5 sm:px-3">{bonus}</td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
    <div className="mt-3 space-y-1 text-xs leading-relaxed text-ink/70 sm:text-sm">
      {cpiPercent !== undefined && <>
        <p>Cycle CPI is {cpiPercent}%. Achievement used for the bonus is {achievement}% within the 100–150% policy range.</p>
        {appraisal.managerIncrement && <p>This appraisal uses a CPI-only increment across all grades.</p>}
        {bonusPeriodFactor === 0.5 && <p>The cycle pays half the calculated bonus.</p>}
      </>}
      <p>The increment takes effect on the later of the day after the cycle ends and the employee’s first anniversary.</p>
    </div>
  </Section>;
}

function ApprovalForm({ appraisal, dispatch }: { appraisal: PerformanceAppraisal; dispatch: Dispatch }) {
  const [notes, setNotes] = useState('');
  const type = appraisal.stage === 'goal-approval' ? 'decide-goals'
    : appraisal.stage === 'compensation-approval' ? 'decide-compensation' : appraisal.stage === 'ceo-review' ? 'decide-ceo' : 'decide-department';
  const subject = type === 'decide-goals' ? 'goals' : type === 'decide-compensation' ? 'compensation' : 'department assessment';
  return <div className="grid gap-4">
    <Notes label="Approval remarks" value={notes} onChange={setNotes} />
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" onClick={() => dispatch({ type, id: appraisal.id, approve: false, notes })}>{type === 'decide-ceo' ? 'Return proposal' : `Return ${subject}`}</Button>
      <Button type="button" onClick={() => dispatch({ type, id: appraisal.id, approve: true, notes })}>{type === 'decide-ceo' ? 'Record CEO sign-off' : `Approve ${subject}`}</Button>
    </div>
  </div>;
}

function AssessmentSummary({ title, criteria, rating }: {
  title: string;
  criteria: readonly string[];
  rating: NonNullable<PerformanceAppraisal['departmentRating']>;
}) {
  return <details className="min-w-0 rounded-xl border border-line">
    <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-ink">{title}</summary>
    <dl className="divide-y divide-line border-t border-line">
      {criteria.map((criterion, index) => {
        const grade = rating.grades[index];
        return <div key={index} className="flex justify-between gap-3 px-4 py-2 text-sm">
          <dt className="min-w-0 break-words text-ink/80">{criterion}</dt>
          <dd className="shrink-0 font-bold text-ink">{grade} · {performanceGradePoints[grade]} pts</dd>
        </div>;
      })}
    </dl>
    {rating.notes && <p className="whitespace-pre-wrap break-words border-t border-line px-4 py-3 text-sm text-ink/70">{rating.notes}</p>}
  </details>;
}

function GoalPlan({ appraisal }: { appraisal: PerformanceAppraisal }) {
  return <Section title="Goals and action plans">
    {appraisal.goals.length ? <ul className="grid gap-3">
      {appraisal.goals.map((goal, index) => <li key={index} className="min-w-0 rounded-xl border border-line p-4">
        <div className="flex flex-wrap justify-between gap-2">
          <h3 className="flex min-w-0 items-start gap-2 break-words font-bold text-ink">
            <Target size={16} className="mt-1 shrink-0 text-brand" aria-hidden="true" />{goal.title}
          </h3>
          <span className="text-xs font-semibold text-ink/70">Due {dateText(goal.dueDate)}</span>
        </div>
        <p className="mt-2 break-words text-sm text-ink/70">{goal.action}</p>
        <p className="mt-1 break-words text-sm text-ink/70">Measure · {goal.measure}</p>
      </li>)}
    </ul> : <p className="text-sm text-ink/70">The employee can add goals while the plan is in draft.</p>}
  </Section>;
}

function GoalResults({ appraisal }: { appraisal: PerformanceAppraisal }) {
  return <Section title="Goal assessment results">
    <GoalMetrics appraisal={appraisal} />
    {appraisal.goals.length > 0 && <ul className="mt-4 grid gap-3">
      {appraisal.goals.map((goal, index) => <li key={index} className="grid gap-3 rounded-xl border border-line p-4">
        <h3 className="break-words font-semibold text-ink">{goal.title}</h3>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-xs text-ink/70">Employee self-score</dt>
            <dd className="font-semibold text-ink">{goal.selfScore === undefined ? 'Not provided' : percent(goal.selfScore)}</dd></div>
          <div><dt className="text-xs text-ink/70">Officer score</dt>
            <dd className="font-semibold text-ink">{goal.score === undefined ? 'Pending' : percent(goal.score)}</dd></div>
        </dl>
        {goal.selfReview && <p className="whitespace-pre-wrap break-words text-sm text-ink/70">{goal.selfReview}</p>}
      </li>)}
    </ul>}
  </Section>;
}

function AssessmentResults({ appraisal, kind }: { appraisal: PerformanceAppraisal; kind: 'officer' | 'hr' }) {
  const rating = kind === 'hr' ? appraisal.hrRating : appraisal.departmentRating;
  const title = kind === 'hr' ? 'HR assessment ratings' : 'Department assessment ratings';
  return <Section title={kind === 'hr' ? 'HR grading results' : 'Officer grading results'}>
    <AssessmentMetrics appraisal={appraisal} kind={kind} score={performanceAssessmentMetrics(appraisal, kind)} />
    {rating && <div className="mt-4"><AssessmentSummary title={title} criteria={performanceAssessmentCriteria(appraisal, kind)} rating={rating} /></div>}
  </Section>;
}

function AppraisalCalculation({ appraisal, cycle }: { appraisal: PerformanceAppraisal; cycle: PerformanceCycle }) {
  const score = calculatePerformanceScore(appraisal);
  const weights = performanceScoringWeights(appraisal);
  const recommendation = score && appraisal.baseSalary !== null ? performanceCompensationRecommendation(appraisal, cycle, score) : undefined;
  const workbook = cycle.scoringPolicy === undefined;
  const result: [string, ReactNode][] = score ? [
    ['Officer contribution', `${number.format(score.department)} / ${number.format(weights.department)}`],
    ['HR contribution', `${number.format(score.hr)} / ${number.format(weights.hr)}`],
    ['Overall grade', `${score.grade} · ${percent(score.total)}`],
  ] : [];
  if (score?.goal !== undefined) result.unshift(['Goal contribution', `${number.format(score.goal)} / ${number.format(weights.goal)}`]);
  const rates: [string, ReactNode][] = recommendation ? [
    ['Recommended increment', percent(recommendation.increment)],
    ['Bonus multiplier', `${number.format(recommendation.bonus)}×`],
  ] : [];
  if (recommendation && workbook) rates.push(['Cycle CPI', percent(cycle.cpiPercent)], ['Company achievement', percent(cycle.achievementPercent)]);
  return <>
    <Section title="Appraisal result">
      {score ? <Metrics items={result} /> : <p className="text-sm text-ink/70">The final score appears here once the required assessments are complete and available to you.</p>}
    </Section>
    {recommendation && <Section title="Increment and bonus calculation">
      <Metrics items={rates} />
    </Section>}
    {appraisal.compensation && appraisal.stage !== 'compensation' && <Section title="Increment and bonus">
      <CompensationAmounts baseSalary={appraisal.baseSalary} compensation={appraisal.compensation} showAchievement={workbook} />
      {appraisal.compensation.notes && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-ink/70">{appraisal.compensation.notes}</p>}
    </Section>}
  </>;
}

function StageForm({ appraisal, cycle, dispatch }: { appraisal: PerformanceAppraisal; cycle: PerformanceCycle; dispatch: Dispatch }) {
  switch (appraisal.stage) {
    case 'goal-draft': return <GoalsDraft appraisal={appraisal} cycle={cycle} dispatch={dispatch} />;
    case 'goal-review':
    case 'goal-measurement': return <GoalEvaluation appraisal={appraisal} dispatch={dispatch} />;
    case 'department-assessment':
    case 'hr-assessment': return <AssessmentForm appraisal={appraisal} dispatch={dispatch} />;
    case 'goal-approval':
    case 'manager-review':
    case 'officer-review':
    case 'ceo-review':
    case 'compensation-approval': return <ApprovalForm appraisal={appraisal} dispatch={dispatch} />;
    case 'compensation': return <CompensationForm appraisal={appraisal} cycle={cycle} dispatch={dispatch} />;
    case 'goal-acknowledgment': return <div className="grid gap-3">
      <p className="text-sm text-ink/70">{appraisal.acknowledgments.length} of {appraisal.acknowledgerIds.length} acknowledgments recorded.</p>
      <div><Button onClick={() => dispatch({ type: 'acknowledge-goals', id: appraisal.id })}>Acknowledge goals</Button></div>
    </div>;
    case 'approved': return <div className="grid gap-3">
      <p className="text-sm text-ink/70">Publishing gives the employee access to this result and its approved proposal. Payroll changes are handled separately.</p>
      <div><Button onClick={() => dispatch({ type: 'publish-result', id: appraisal.id })}>Publish result</Button></div>
    </div>;
    case 'published': return null;
  }
}

function workflowDraft(appraisal: PerformanceAppraisal, employeeName: (id: string) => string) {
  const { employeeId, departmentOfficerId, hrOfficerId, preparerId, managerId, employeeName: subject } = appraisal;
  const classB = appraisal.appraisalClass === 'Class B';
  const drafts: Record<string, { to: string; role: string; message: string; cc?: string }> = {
    'Goals submitted': { to: departmentOfficerId, role: 'Department officer', message: `${subject} submitted goals and action plans for review.` },
    'Goals approved': { to: employeeId, role: 'Employee', message: 'The department officer approved your goals and action plans.' },
    'Goals returned': { to: employeeId, role: 'Employee', message: 'The department officer returned your goals. Review the remarks in the case before resubmitting.' },
    'Self-review submitted': { to: departmentOfficerId, role: 'Department officer', message: `${subject} submitted a goal self-review.`, cc: hrOfficerId },
    'Department assessment submitted': classB
      ? { to: managerId, role: 'Manager reviewer', message: `The evaluator submitted the department assessment for ${subject}.` }
      : { to: hrOfficerId, role: 'HR officer', message: `The department officer assessed ${subject}. The case is ready for HR assessment.` },
    'Manager approval recorded': { to: departmentOfficerId, role: 'Department officer', message: `The manager approved the assessment for ${subject}.` },
    'Department officer approval recorded': { to: preparerId, role: 'Department evaluator', message: `The department officer approved the assessment for ${subject}.`, cc: hrOfficerId },
    'Department assessment returned': { to: preparerId, role: 'Department evaluator', message: `The assessment for ${subject} was returned. Review the remarks in the case before resubmitting.`, cc: hrOfficerId },
    'Compensation approved': { to: hrOfficerId, role: 'HR officer', message: `The Admin & HR officer approved the increment and bonus proposal for ${subject}.` },
  };
  for (const event of [...appraisal.activity].reverse()) {
    if (!Object.hasOwn(drafts, event.title)) continue;
    const draft = drafts[event.title];
    if (!draft.to) continue;
    const to = employeeName(draft.to);
    const lines = [
      `To: ${to} (${draft.role})`,
      `From: ${employeeName(event.actorId)}`,
      ...(draft.cc ? [`Cc: ${employeeName(draft.cc)} (HR officer)`] : []),
      `Subject: ${event.title} · ${subject}`,
      '', `Hello ${to},`, '', draft.message, '',
      `Case: ${appraisal.id}`, `#/performance?appraisal=${encodeURIComponent(appraisal.id)}`,
    ];
    return { text: lines.join('\n'), key: `${event.date}:${event.title}` };
  }
}

function EmailDraft({ value }: { value: string }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('Draft copied.');
    } catch {
      field.current?.focus();
      field.current?.select();
      setStatus('Draft selected for copying.');
    }
  }
  return <details className="panel min-w-0">
    <summary className="cursor-pointer px-4 py-3 text-sm font-bold text-ink">Latest email draft</summary>
    <div className="grid gap-3 border-t border-line p-4">
      <textarea ref={field} aria-label="Workflow email draft" readOnly value={value}
        className="input min-h-52 resize-y text-xs leading-relaxed" />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" variant="outline" onClick={copy}><Copy size={14} />Copy draft</Button>
        <p role="status" className="text-xs text-ink/70">{status}</p>
      </div>
    </div>
  </details>;
}

export function PerformanceAppraisalDetail({ appraisal, cycle, actor, returnPath, returnLabel }: {
  appraisal: PerformanceAppraisal; cycle: PerformanceCycle; actor: PerformanceActor; returnPath: string; returnLabel: string;
}) {
  const { dispatchPerformance, employees, toast } = useStore();
  const [error, setError] = useState('');
  const stageTab = stageTabs[appraisal.stage];
  const classA = appraisal.appraisalClass === 'Class A';
  const tabs = classA ? appraisalTabs : appraisalTabs.filter(tab => tab.id !== 'goal-plan' && tab.id !== 'goal-assessment');
  const [selection, setSelection] = useState(() => ({ stage: appraisal.stage, tab: consoleTabs[returnPath] ?? stageTab }));
  const selectedTab = selection.stage === appraisal.stage && tabs.some(tab => tab.id === selection.tab) ? selection.tab : stageTab;
  const tabList = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = tabList.current;
    const selected = list?.querySelector('[aria-selected="true"]');
    if (!list || !selected) return;
    const viewport = list.getBoundingClientRect();
    const item = selected.getBoundingClientRect();
    if (item.right > viewport.right) list.scrollLeft += item.right - viewport.right;
    else if (item.left < viewport.left) list.scrollLeft += item.left - viewport.left;
  }, [selectedTab]);
  const policy = cycle.customScoringPolicy?.name ?? (cycle.scoringPolicy === 'smarthr' ? 'SmartHR 40/40/20' : appraisal.appraisalClass);
  const actionable = canActOnPerformance(appraisal, actor, cycle);
  const earlySelfReview = appraisal.stage === 'goal-review' && !isPerformanceSelfReviewOpen(cycle);
  const recent = [...appraisal.activity].reverse();
  const appraiser = (id: string) => id === WORKSPACE_ADMIN_ID ? 'Workspace administrator'
    : employees.find(employee => employee.id === id)?.name ?? id;
  const email = workflowDraft(appraisal, appraiser);
  function dispatch(action: PerformanceAction) {
    const failure = dispatchPerformance(action);
    setError(failure ?? '');
    if (!failure) toast('Appraisal updated.');
  }

  return <>
    <Button asChild variant="ghost" size="sm" className="mb-2"><a href={returnPath}><ArrowLeft size={16} />{returnLabel}</a></Button>
    <div className="page-heading flex-wrap">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={appraisal.employeeName} />
        <div className="min-w-0"><h1 className="page-title break-words">{appraisal.employeeName}</h1>
          <p className="mt-1 break-words text-sm text-ink/70">{appraisal.employeeId} · {appraisal.position} · {appraisal.department}</p></div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={appraisal.stage === 'published' ? 'green' : 'purple'}>{performanceStages[appraisal.stage]}</Badge>
        {selectedTab !== stageTab && appraisal.stage !== 'published' &&
          <Button type="button" variant="outline" size="sm" onClick={() => setSelection({ stage: appraisal.stage, tab: stageTab })}>Go to current step</Button>}
      </div>
    </div>
    <div className="mb-4 flex flex-wrap gap-3 text-sm text-ink/70">
      <span>{cycle.name}</span><span>{appraisal.appraisalClass}</span>
      {policy !== appraisal.appraisalClass && <span className="min-w-0 [overflow-wrap:anywhere]">{policy}</span>}
      <span>{dateText(cycle.startDate)} – {dateText(cycle.endDate)}</span>
    </div>
    <Tabs value={selectedTab} onValueChange={tab => {
      const next = tabs.find(item => item.id === tab);
      if (next) setSelection({ stage: appraisal.stage, tab: next.id });
    }} className="min-w-0">
      <TabsList ref={tabList} aria-label="Appraisal sections"
        className="mb-4 flex h-auto w-full justify-start overflow-x-auto overscroll-x-contain rounded-none border-b border-line bg-transparent p-0 [scrollbar-color:#b5cbc0_transparent] [scrollbar-width:thin]">
        {tabs.map(({ id, label }) => <TabsTrigger key={id} value={id}
          className="min-h-11 shrink-0 rounded-none border-b-2 border-transparent px-2.5 py-2 text-[13px] font-semibold focus-visible:ring-inset data-[state=active]:border-brand data-[state=active]:bg-transparent data-[state=active]:shadow-none">
          {label}
        </TabsTrigger>)}
      </TabsList>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(17rem,22rem)]">
        <div className="min-w-0">
          {tabs.map(({ id }) => {
            const currentStep = id === stageTab;
            const editing = currentStep && actionable;
            return <TabsContent key={id} value={id} className="mt-0" forceMount={editing ? true : undefined} hidden={selectedTab !== id}>
              <div className="grid min-w-0 gap-4">
                {id === 'goal-plan' && !(editing && appraisal.stage === 'goal-draft') && <GoalPlan appraisal={appraisal} />}
                {id === 'goal-assessment' && !editing && <GoalResults appraisal={appraisal} />}
                {id === 'officer-grading' && !(editing && appraisal.stage === 'department-assessment') &&
                  <AssessmentResults appraisal={appraisal} kind="officer" />}
                {id === 'hr-grading' && !editing && <AssessmentResults appraisal={appraisal} kind="hr" />}
                {id === 'calculation' && <AppraisalCalculation appraisal={appraisal} cycle={cycle} />}
                {id === 'history' && <PerformanceSalaryHistory appraisal={appraisal} cycle={cycle} />}
                {currentStep && appraisal.stage !== 'published' && <Section title={performanceStages[appraisal.stage]}>
                  {editing ? <>
                    {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
                    {earlySelfReview && <p className="mb-3 text-sm text-ink/70">The administrator can demonstrate this step early. Employees can submit after {dateText(cycle.endDate)}.</p>}
                    <StageForm key={`${appraisal.stage}:${appraisal.activity.length}`} appraisal={appraisal} cycle={cycle} dispatch={dispatch} />
                  </> : <p className="text-sm text-ink/70">{earlySelfReview && actor.employeeId === appraisal.employeeId
                    ? `Self-review opens after ${dateText(cycle.endDate)}.` : 'Waiting for the assigned reviewer to complete this step.'}</p>}
                </Section>}
                {id === 'calculation' && <CompensationFormulaReference appraisal={appraisal} cycle={cycle} />}
              </div>
            </TabsContent>;
          })}
        </div>
      <aside className="grid min-w-0 gap-4">
        <Section title={appraisal.appraisalClass === 'Class A' && (cycle.corporateGoals || appraisal.departmentGoal || appraisal.teamGoal)
          ? 'Goal alignment and reviewers' : 'Appraisal reviewers'}>
          <dl className="grid gap-3">
            {([
              ['Corporate goals', cycle.corporateGoals], ['Department goal', appraisal.departmentGoal], ['Team or section goal', appraisal.teamGoal],
              ['Department officer', appraiser(appraisal.departmentOfficerId)], ['HR officer', appraiser(appraisal.hrOfficerId)],
              ['Admin & HR officer', appraiser(appraisal.compensationApproverId)],
              ...(appraisal.ceoApproverId ? [['CEO approver', appraiser(appraisal.ceoApproverId)]] : []),
              ...(appraisal.appraisalClass === 'Class B' ? [['Department evaluator', appraiser(appraisal.preparerId)], ['Manager reviewer', appraiser(appraisal.managerId)]] : []),
            ]).filter(([, value]) => value).map(([label, value]) => <div key={label}>
              <dt className="text-xs text-ink/70">{label}</dt><dd className="whitespace-pre-wrap break-words text-sm font-semibold text-ink">{value}</dd>
            </div>)}
          </dl>
        </Section>
        <Section title="Workflow activity">
          {recent.length ? <ol className="grid gap-4" aria-label="Appraisal activity">
            {recent.map((event, index) => <li key={`${event.date}-${index}`} className="flex min-w-0 gap-2.5">
              <CheckCircle2 className="mt-0.5 shrink-0 text-brand" size={16} aria-hidden="true" />
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-ink">{event.title}</p>
                <p className="text-xs text-ink/70">{dateText(event.date.slice(0, 10))}</p>
                {event.notes && <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-ink/70">{event.notes}</p>}
              </div>
            </li>)}
          </ol> : <p className="flex items-center gap-2 text-sm text-ink/70"><History size={16} />No workflow activity recorded yet.</p>}
        </Section>
        {email && <EmailDraft key={email.key} value={email.text} />}
      </aside>
      </div>
    </Tabs>
  </>;
}
