import { useState, type ReactNode } from 'react';
import { ArrowRight, Download, Plus, Search } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Badge, EmptyState } from '../components/ui';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { formatDate, money } from '../data';
import {
  calculatePerformanceCompensation, calculatePerformanceScore, performanceAssessmentCriteria, performanceAssessmentMetrics, performanceCompensationRecommendation,
  performanceGoalMetrics, performanceGradePoints, performanceGrades, performanceScoringWeights, performanceStages, smartHrGradePolicy,
  type PerformanceAppraisal, type PerformanceCycle, type PerformanceGrade, type PerformanceScoringPolicy,
} from '../performance';
import { useStore } from '../store';

const consoles = {
  goals: { title: 'Goals & action plans', description: 'Annual objectives and goal achievement', minWidth: 'min-w-[48rem]' },
  'officer-appraisal': { title: 'Officer appraisal', description: 'Officer competency grading by appraisal cycle', minWidth: 'min-w-[49rem]' },
  'hr-appraisal': { title: 'HR appraisal', description: 'HR grading by appraisal cycle', minWidth: 'min-w-[49rem]' },
  'final-appraisal': { title: 'Final composite & increments', description: 'Weighted scores, salary increment recommendations, and annual bonus multipliers', minWidth: 'min-w-[53rem]' },
  overview: { title: 'Composite appraisals', description: 'Goal achievement, officer appraisal, and HR appraisal', minWidth: 'min-w-[58rem]' },
  reports: { title: 'Performance reports', description: 'Grade distribution and salary increment budget impact', minWidth: 'min-w-[49rem]' },
};
type ConsoleView = keyof typeof consoles;

export function isPerformanceConsole(view?: string): view is ConsoleView {
  return Boolean(view && Object.hasOwn(consoles, view));
}

type AppraisalRow = {
  appraisal: PerformanceAppraisal;
  cycle: PerformanceCycle;
  goal: ReturnType<typeof performanceGoalMetrics>;
  officer: ReturnType<typeof performanceAssessmentMetrics>;
  hr: ReturnType<typeof performanceAssessmentMetrics>;
  score: ReturnType<typeof calculatePerformanceScore>;
  weights: ReturnType<typeof performanceScoringWeights>;
};

type Column = { label: string; render: (row: AppraisalRow) => ReactNode };
const formatNumber = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const points = (value?: number) => value === undefined ? 'Pending' : formatNumber.format(value);
const percent = (value?: number) => value === undefined ? 'Pending' : `${points(value)}%`;
const mmk = (value?: number) => value === undefined ? 'Unavailable' : `MMK ${money(value)}`;
const gradeTone = { A: 'green', B: 'purple', C: 'orange', D: 'gray', E: 'red' } as const;

function describeConsole(view: ConsoleView, cycle?: PerformanceCycle) {
  const description = consoles[view].description;
  if (!cycle) return description;
  const weights = performanceScoringWeights({ appraisalClass: 'Class A', customScoringPolicy: cycle.customScoringPolicy });
  if (view === 'goals') return `${description} · ${percent(weights.goal)} of the composite score`;
  const departmentWeight = cycle.scoringPolicy === 'smarthr' ? percent(weights.department)
    : `${percent(weights.department)} for Class A or ${percent(performanceScoringWeights({ appraisalClass: 'Class B' }).department)} for Class B`;
  if (view === 'hr-appraisal' || view === 'officer-appraisal') {
    const hr = view === 'hr-appraisal';
    const count = performanceAssessmentCriteria(cycle, hr ? 'hr' : 'officer').length;
    const hrWeight = cycle.customScoringPolicy && weights.hr !== 20 ? `${percent(weights.hr)} for Class A or 20% for Class B` : percent(weights.hr);
    return `${count} questions · ${count * performanceGradePoints.A} possible points · ${hr ? hrWeight : departmentWeight} of the composite score`;
  }
  if (view === 'overview') return `Goal achievement (${percent(weights.goal)} for Class A), officer appraisal (${departmentWeight}), and HR appraisal (${percent(weights.hr)})`;
  return description;
}

function weightedPoints(weighted: number | undefined, maximum: number) {
  return weighted === undefined ? 'Pending' : <span className="font-semibold text-brand">{points(weighted)} / {points(maximum)}</span>;
}

function gradeLabel(grade: PerformanceGrade, smartHr: boolean) {
  return smartHr && grade !== 'E' ? `${grade} · ${smartHrGradePolicy[grade].label}` : grade;
}

function Grade({ row }: { row: AppraisalRow }) {
  return row.score ? <Badge tone={gradeTone[row.score.grade]}>{gradeLabel(row.score.grade, row.cycle.scoringPolicy === 'smarthr')}</Badge> : 'Pending';
}

function stageBadge(appraisal: PerformanceAppraisal) {
  return <Badge tone={appraisal.stage === 'published' ? 'green' : 'gray'}>{performanceStages[appraisal.stage]}</Badge>;
}

const staff: Column[] = [
  { label: 'Staff ID', render: ({ appraisal }) => <span className="whitespace-nowrap font-semibold">{appraisal.employeeId}</span> },
  { label: 'Employee name', render: ({ appraisal }) => <span className="font-semibold text-ink">{appraisal.employeeName}</span> },
];
const department: Column = { label: 'Department', render: ({ appraisal }) => appraisal.department };
const cycleName: Column = { label: 'Appraisal cycle', render: ({ cycle }) => cycle.name };
const finalScore: Column = { label: 'Final composite (100%)', render: ({ score }) => <span className="font-bold text-brand">{percent(score?.total)}</span> };
const grade: Column = { label: 'Rating grade', render: row => <Grade row={row} /> };

function assessmentColumns(kind: 'officer' | 'hr'): Column[] {
  const isHr = kind === 'hr';
  const pendingStage = isHr ? 'hr-assessment' : 'department-assessment';
  return [
    { label: 'Total points', render: row => row[kind] ? `${row[kind].earned} / ${row[kind].possible}` : 'Pending' },
    { label: 'Percentage', render: row => percent(row[kind]?.percentage) },
    { label: 'Weighted score', render: row => {
      const key = isHr ? 'hr' : 'department';
      return weightedPoints(row[kind]?.weighted ?? row.score?.[key], row.weights[key]);
    } },
    { label: 'Status', render: row => {
      if (row.appraisal.stage === pendingStage || (!isHr && ['manager-review', 'officer-review'].includes(row.appraisal.stage))) {
        return stageBadge(row.appraisal);
      }
      return row[kind] || row.score
        ? <Badge>{isHr ? 'HR completed' : 'Officer completed'}</Badge> : stageBadge(row.appraisal);
    } },
  ];
}

function recommendation(row: AppraisalRow) {
  return row.score && row.appraisal.baseSalary !== null
    ? performanceCompensationRecommendation(row.appraisal, row.cycle, row.score) : undefined;
}

const finalColumns: Column[] = [
  { label: 'Goals', render: row => weightedPoints(row.score?.goal, row.weights.goal) },
  { label: 'Officer', render: row => weightedPoints(row.score?.department, row.weights.department) },
  { label: 'HR', render: row => weightedPoints(row.score?.hr, row.weights.hr) },
  finalScore, grade,
  { label: 'Salary increment', render: row => percent(recommendation(row)?.increment) },
  { label: 'Annual bonus', render: row => {
    const multiplier = recommendation(row)?.bonus;
    return multiplier === undefined ? 'Unavailable' : `${points(multiplier)}×`;
  } },
];

function scoreWithWeight(raw: ReactNode, weighted: number | undefined, maximum: number) {
  return <>{raw}{weighted !== undefined && <div className="person-meta">{points(weighted)} / {points(maximum)} weighted pts</div>}</>;
}

const columns: Record<ConsoleView, Column[]> = {
  goals: [...staff, department, { ...cycleName, label: 'Target period' },
    { label: 'Goal achievement', render: ({ goal }) => percent(goal?.percentage) },
    { label: 'Weighted score', render: ({ goal, weights }) => weightedPoints(goal?.weighted, weights.goal) },
    { label: 'Supervisor approval', render: ({ appraisal }) =>
      ['goal-draft', 'goal-acknowledgment', 'goal-approval'].includes(appraisal.stage) ? stageBadge(appraisal) : <Badge>Approved</Badge> },
  ],
  'officer-appraisal': [...staff, department, ...assessmentColumns('officer')],
  'hr-appraisal': [...staff, department, ...assessmentColumns('hr')],
  'final-appraisal': [...staff, ...finalColumns],
  overview: [...staff, department,
    { label: 'Goals', render: ({ goal, score, weights }) => scoreWithWeight(percent(goal?.percentage), score?.goal, weights.goal) },
    { label: 'Officer', render: ({ officer, score, weights }) => scoreWithWeight(officer ? `${officer.earned} / ${officer.possible} (${percent(officer.percentage)})` : 'Pending', score?.department, weights.department) },
    { label: 'HR', render: ({ hr, score, weights }) => scoreWithWeight(hr ? `${hr.earned} / ${hr.possible} (${percent(hr.percentage)})` : 'Pending', score?.hr, weights.hr) },
    ...finalColumns.slice(3),
  ],
  reports: [...staff, department, cycleName, finalScore, grade,
    { label: 'Increment (MMK)', render: ({ appraisal }) => mmk(appraisal.compensation?.increment) },
    { label: 'Bonus (MMK)', render: ({ appraisal }) => mmk(appraisal.compensation?.bonus) },
  ],
};

function GradePolicy({ custom }: { custom?: PerformanceScoringPolicy }) {
  const policy: Partial<PerformanceScoringPolicy['grades']> = custom?.grades ?? smartHrGradePolicy;
  const bands = performanceGrades.flatMap(grade => {
    const band = policy[grade];
    return band ? [{ grade, ...band }] : [];
  });
  const title = `${custom?.name ?? 'SmartHR'} grade policy`;
  return <section className="panel mb-4 p-4" aria-label={title}>
    <h2 className="break-words text-sm font-bold text-ink">{title}</h2>
    <ul className={`mt-3 grid gap-2 sm:grid-cols-2 ${custom ? 'xl:grid-cols-5' : 'xl:grid-cols-4'}`}>
      {bands.map(({ grade, minimum, increment, bonus }, index) => {
        const higher = bands[index - 1];
        const range = !higher ? `${percent(minimum)} and above`
          : minimum === 0 ? `Below ${percent(higher.minimum)}` : `${percent(minimum)} to under ${percent(higher.minimum)}`;
        return <li key={grade} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink/75">
          <Badge tone={gradeTone[grade]}>{grade}</Badge>
          <span>{range}</span><span>{percent(increment)} increment · {points(bonus)}× bonus</span>
        </li>;
      })}
    </ul>
  </section>;
}

function ReportTotals({ rows, smartHr }: { rows: readonly AppraisalRow[]; smartHr: boolean }) {
  const pay = rows.flatMap(({ appraisal, cycle }) => {
    if (appraisal.baseSalary === null) return [];
    const compensation = appraisal.compensation ?? calculatePerformanceCompensation(appraisal, cycle, { notes: '' });
    return compensation ? [{ ...compensation, base: appraisal.baseSalary }] : [];
  });
  const average = pay.filter(item => item.base > 0).map(item => item.increment / item.base * 100);
  const totals = [
    { label: 'Average increment', value: average.length ? percent(average.reduce((sum, value) => sum + value, 0) / average.length) : 'Unavailable' },
    { label: 'Total monthly budget increase', value: pay.length ? mmk(pay.reduce((sum, item) => sum + item.increment, 0)) : 'Unavailable' },
    { label: 'Annual bonus provision', value: pay.length ? mmk(pay.reduce((sum, item) => sum + item.bonus, 0)) : 'Unavailable' },
  ];
  return <div className="mb-4 grid gap-4 lg:grid-cols-2">
    <section className="panel p-4">
      <h2 className="text-sm font-bold text-ink">Grade distribution</h2>
      <dl className="mt-3 space-y-2">
        {performanceGrades.filter(grade => !smartHr || grade !== 'E').map(grade => {
          const count = rows.filter(row => row.score?.grade === grade).length;
          const share = rows.length ? count / rows.length * 100 : 0;
          return <div key={grade} className="flex items-center justify-between gap-3 text-sm">
            <dt>{`Grade ${gradeLabel(grade, smartHr)}`}</dt>
            <dd className="flex items-center justify-end gap-3">
              <span aria-hidden="true" className="h-1.5 w-16 overflow-hidden rounded-full bg-brand-light">
                <span className="block h-full rounded-full bg-brand" style={{ width: `${share}%` }} />
              </span>
              <span className="w-16 text-right font-bold tabular-nums">{percent(share)}</span>
            </dd>
          </div>;
        })}
      </dl>
    </section>
    <section className="panel p-4">
      <h2 className="text-sm font-bold text-ink">Salary increment budget impact</h2>
      <dl className="mt-3 space-y-2">
        {totals.map(item => <div key={item.label} className="flex flex-wrap justify-between gap-x-3 text-sm">
          <dt>{item.label}</dt><dd className="font-bold tabular-nums">{item.value}</dd>
        </div>)}
      </dl>
    </section>
  </div>;
}

export function PerformanceConsole({ view, onCreate }: { view: ConsoleView; onCreate?: (cycleId: string) => void }) {
  const { performance, toast } = useStore();
  const report = view === 'reports';
  const composite = view === 'final-appraisal' || view === 'overview';
  const configuration = consoles[view];
  const cycles = [...performance.cycles].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const smartHrCycle = cycles.find(cycle => cycle.scoringPolicy === 'smarthr');
  const sampleCycle = smartHrCycle && performance.appraisals.some(item => item.id.startsWith('annual-appraisal-')
    && item.cycleId === smartHrCycle.id) ? smartHrCycle : undefined;
  const [cycleId, setCycleId] = useState(report ? '' : smartHrCycle?.id ?? '');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const selectedCycle = cycles.find(cycle => cycle.id === cycleId);
  const cyclesById = new Map(cycles.map(cycle => [cycle.id, cycle]));
  const goals = view === 'goals';
  const departmentOptions = [...new Set(performance.appraisals
    .filter(appraisal => !goals || appraisal.appraisalClass === 'Class A')
    .map(appraisal => appraisal.department))].sort((a, b) => a.localeCompare(b));
  const search = query.trim().toLowerCase();
  const rows = performance.appraisals.flatMap(appraisal => {
    const cycle = cyclesById.get(appraisal.cycleId);
    if (!cycle || (cycleId && cycle.id !== cycleId) || (stage && appraisal.stage !== stage)) return [];
    if ((goals && appraisal.appraisalClass !== 'Class A') || (classFilter && classFilter !== appraisal.appraisalClass)) return [];
    if (departmentFilter && departmentFilter !== appraisal.department) return [];
    if (!`${appraisal.employeeName} ${appraisal.employeeId} ${appraisal.department} ${appraisal.position}`.toLowerCase().includes(search)) return [];
    const score = calculatePerformanceScore(appraisal);
    if ((report || composite) && !score) return [];
    return [{ appraisal, cycle, score, goal: performanceGoalMetrics(appraisal), weights: performanceScoringWeights(appraisal),
      officer: performanceAssessmentMetrics(appraisal, 'officer'), hr: performanceAssessmentMetrics(appraisal, 'hr') }];
  });
  const paging = usePagination(rows, JSON.stringify([query, cycleId, stage, departmentFilter, classFilter]), 8);

  async function exportResults() {
    setExporting(true);
    setExportError('');
    try {
      const { default: writeWorkbook } = await import('write-excel-file/browser');
      const headers = ['Employee ID', 'Employee', 'Department', 'Cycle', 'Appraisal class', 'Status', 'Goals', 'Department score', 'HR score',
        'Total', 'Grade', 'Current salary (MMK)', 'Increment (MMK)', 'Increased salary (MMK)', 'Effective date', 'Bonus (MMK)'];
      const values = rows.map(({ appraisal, cycle, score }) => {
        const compensation = appraisal.compensation;
        return [appraisal.employeeId, appraisal.employeeName, appraisal.department, cycle.name, appraisal.appraisalClass,
          performanceStages[appraisal.stage], score?.goal ?? '', score?.department ?? '', score?.hr ?? '', score?.total ?? '', score?.grade ?? '',
          appraisal.baseSalary ?? '', compensation?.increment ?? '', compensation?.increasedSalary ?? '', compensation?.increaseEffectiveDate ?? '', compensation?.bonus ?? ''];
      });
      await writeWorkbook([headers.map(value => ({ value, fontWeight: 'bold' as const })), ...values],
        { sheet: 'Appraisal results', stickyRowsCount: 1, columns: headers.map(() => ({ width: 22 })) }).toFile('performance-appraisal-results.xlsx');
      toast('Appraisal workbook downloaded.');
    } catch {
      setExportError('The appraisal workbook could not be exported. Try again.');
    } finally {
      setExporting(false);
    }
  }

  return <>
    <div className="page-heading flex-wrap">
      <div><h1 className="page-title">{configuration.title}</h1>
        <p className="mt-1 text-sm text-ink/70">{describeConsole(view, selectedCycle)}</p>
      </div>
      {view === 'goals' && onCreate && <Button onClick={() => onCreate(cycleId)}><Plus size={16} />Create appraisal</Button>}
      {view === 'final-appraisal' && <Button asChild variant="outline"><a href="#/performance/overview">Composite appraisals <ArrowRight size={16} /></a></Button>}
      {report && <Button onClick={exportResults} disabled={!rows.length || exporting}><Download size={16} />{exporting ? 'Preparing workbook…' : 'Export Excel'}</Button>}
    </div>
    {exportError && <p role="alert" className="mb-4 text-sm text-red-700">{exportError}</p>}
    <section className="panel mb-4" aria-label="Appraisal filters">
      {report && sampleCycle && <div className="px-4 pt-4">
        <DemoFilterHint onApply={() => {
          setCycleId(sampleCycle.id);
          setStage('');
          setQuery('');
          setDepartmentFilter('');
          setClassFilter('');
        }} actionLabel="Use sample appraisal cycle">
          {sampleCycle.name} · {formatDate(sampleCycle.startDate)} to {formatDate(sampleCycle.endDate)}
        </DemoFilterHint>
      </div>}
      <div className="toolbar grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="field">Search appraisals
          <span className="relative block">
            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <Input type="search" aria-label="Search appraisals" placeholder="Employee, ID, or department" className="pl-9"
              value={query} onChange={event => setQuery(event.target.value)} />
          </span>
        </label>
        <SearchableComboboxField id="performance-console-cycle" label="Filter by cycle" value={cycleId} onValueChange={setCycleId}
          options={[{ value: '', label: 'All cycles' }, ...cycles.map(cycle => ({ value: cycle.id, label: cycle.name }))]} />
        <SearchableComboboxField id="performance-console-department" label="Filter by department" value={departmentFilter} onValueChange={setDepartmentFilter}
          options={[{ value: '', label: 'All departments' }, ...departmentOptions.map(label => ({ value: label, label }))]} />
        {!goals && <SearchableComboboxField id="performance-console-class" label="Filter by appraisal class" value={classFilter} onValueChange={setClassFilter}
          options={[{ value: '', label: 'All classes' }, { value: 'Class A', label: 'Class A' }, { value: 'Class B', label: 'Class B' }]} />}
        {(goals || report) && <SearchableComboboxField id="performance-console-stage" label="Filter by stage" value={stage} onValueChange={setStage}
          options={[{ value: '', label: 'All stages' }, ...Object.entries(performanceStages).map(([value, label]) => ({ value, label }))]} />}
      </div>
    </section>
    {composite && selectedCycle?.scoringPolicy && <GradePolicy custom={selectedCycle.customScoringPolicy} />}
    {report && <ReportTotals rows={rows} smartHr={selectedCycle?.scoringPolicy === 'smarthr'} />}
    <section className="panel" aria-label={configuration.title}>
      {paging.total ? <div className="table-wrap" role="region" aria-label={`${configuration.title} register`} tabIndex={0}>
        <table className={`data-table ${configuration.minWidth}`} aria-label={configuration.title}>
          <thead><tr>{columns[view].map(column => <th scope="col" key={column.label}>{column.label}</th>)}
            <th scope="col"><span className="sr-only">Open appraisal</span></th>
          </tr></thead>
          <tbody>{paging.items.map(row => <tr key={row.appraisal.id}>
            {columns[view].map(column => <td key={column.label}>{column.render(row)}</td>)}
            <td><Button asChild variant="ghost" size="sm"><a href={`#/performance/${view}?appraisal=${encodeURIComponent(row.appraisal.id)}`}
              aria-label={`Open appraisal for ${row.appraisal.employeeName}`}>Open <ArrowRight size={15} /></a></Button></td>
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState title={report || composite ? 'No appraisal results' : 'No matching appraisals'}
        description={report || composite ? 'Completed appraisals in your staff scope appear here.' : 'Choose another cycle or search for a different employee.'} />}
      <Pagination {...paging} />
    </section>
  </>;
}
