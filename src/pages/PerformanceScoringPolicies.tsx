import { useId, useState, type FormEvent } from 'react';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../components/ui/collapsible';
import { Input } from '../components/ui/input';
import { performanceAssessmentCriteria, performanceGrades, type PerformanceScoringPolicy, type PerformanceScoringPolicyDraft } from '../performance';
import { useStore } from '../store';

const weightFields = [
  { key: 'goal', label: 'Goals weight (%)' },
  { key: 'department', label: 'Officer weight (%)' },
  { key: 'hr', label: 'HR weight (%)' },
] as const;

const gradeFields = [
  { key: 'minimum', label: 'minimum score (%)', heading: 'Minimum score (%)' },
  { key: 'increment', label: 'increment (%)', heading: 'Increment (%)' },
  { key: 'bonus', label: 'bonus multiplier', heading: 'Bonus multiplier' },
] as const;

const assessmentGroups = [
  { kind: 'officer', label: 'Officer' },
  { kind: 'hr', label: 'HR' },
] as const;
type AssessmentKind = typeof assessmentGroups[number]['kind'];
type CriterionDraft = { id: string; label: string };

const defaultPolicy: PerformanceScoringPolicyDraft = {
  name: '', weights: { goal: 40, department: 40, hr: 20 }, grades: {
    A: { minimum: 85, increment: 15, bonus: 2.5 },
    B: { minimum: 70, increment: 10, bonus: 1.5 },
    C: { minimum: 55, increment: 5, bonus: 1 },
    D: { minimum: 30, increment: 0, bonus: 0 },
    E: { minimum: 0, increment: 0, bonus: 0 },
  },
};

function ScoringPolicyForm({ policy, close }: { policy?: PerformanceScoringPolicy; close: () => void }) {
  const { dispatchPerformance, toast } = useStore();
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState<AssessmentKind | null>(null);
  const [criteria, setCriteria] = useState<Record<AssessmentKind, CriterionDraft[]>>(() => {
    const rows = (kind: AssessmentKind) => performanceAssessmentCriteria({ customScoringPolicy: policy }, kind)
      .map((label, index) => ({ id: `${kind}-${index}`, label }));
    return { officer: rows('officer'), hr: rows('hr') };
  });
  const id = useId();
  const values = policy ?? defaultPolicy;

  function updateCriteria(kind: AssessmentKind, update: (rows: CriterionDraft[]) => CriterionDraft[]) {
    setCriteria(current => ({ ...current, [kind]: update(current[kind]) }));
    setError('');
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amount = (key: string) => Number(form.get(key));
    const grades = Object.fromEntries(performanceGrades.map(grade => [grade, {
      minimum: amount(`${grade}-minimum`), increment: amount(`${grade}-increment`), bonus: amount(`${grade}-bonus`),
    }])) as PerformanceScoringPolicyDraft['grades'];
    const result = dispatchPerformance({ type: 'save-scoring-policy', id: policy?.id, draft: {
      name: String(form.get('name') ?? ''), grades,
      weights: { goal: amount('goal'), department: amount('department'), hr: amount('hr') },
      criteria: { officer: criteria.officer.map(row => row.label), hr: criteria.hr.map(row => row.label) },
    } });
    if (result) setError(result);
    else {
      toast('Scoring policy saved.');
      close();
    }
  }

  return <Modal open onOpenChange={open => { if (!open) close(); }} title={policy ? 'Edit scoring policy' : 'New scoring policy'}
    description="Set the appraisal questions, weights, and compensation recommendations.">
    <form className="space-y-4" onSubmit={save} onChange={() => setError('')}>
      <label className="field">Policy name<Input name="name" required maxLength={100} defaultValue={values.name} /></label>
      <fieldset className="space-y-2" aria-describedby={`${id}-weight-help`}>
        <legend className="text-sm font-bold text-ink">Class A scoring weights</legend>
        <p id={`${id}-weight-help`} className="text-xs text-muted">Enter three weights that add up to 100%. Class B uses 80% Officer and 20% HR.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {weightFields.map(({ key, label }) => <label key={key} className="field min-w-0">{label}
            <Input name={key} type="number" min="0" max="100" step="any" required defaultValue={values.weights[key]} />
          </label>)}
        </div>
      </fieldset>
      <fieldset className="min-w-0 space-y-2">
        <legend className="text-sm font-bold text-ink">Assessment criteria</legend>
        <p className="text-xs text-muted">These questions apply to both appraisal classes.</p>
        {assessmentGroups.map(({ kind, label }) => <Collapsible key={kind} open={expanded === kind}
          onOpenChange={open => setExpanded(open ? kind : null)} className="rounded-lg border border-line">
          <CollapsibleTrigger render={<Button type="button" variant="ghost" />} aria-label={`${label} criteria`} aria-describedby={`${id}-${kind}-count`}
            className="group h-auto min-h-11 w-full justify-between gap-3 px-3 py-2 text-left">
            <span className="font-semibold">{label} criteria</span>
            <span id={`${id}-${kind}-count`} className="ml-auto flex items-center gap-2 text-xs text-muted">
              {criteria[kind].length} questions
              <ChevronDown aria-hidden="true" className="transition-transform group-data-[panel-open]:rotate-180" />
            </span>
          </CollapsibleTrigger>
          <CollapsibleContent className="border-t border-line">
            <ol className="max-h-72 space-y-2 overflow-y-auto overscroll-contain p-3">
              {criteria[kind].map((row, index) => <li key={row.id} className="flex min-w-0 items-center gap-2">
                <span className="w-5 shrink-0 text-right text-xs tabular-nums text-muted" aria-hidden="true">{index + 1}</span>
                <Input value={row.label} aria-label={`${label} criterion ${index + 1}`} maxLength={240} className="min-w-0"
                  autoFocus={!row.label} onChange={event => {
                    const label = event.currentTarget.value;
                    updateCriteria(kind, rows => rows.map(item => item.id === row.id ? { ...item, label } : item));
                  }} />
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${label} criterion ${index + 1}`}
                  className="shrink-0 text-muted" disabled={criteria[kind].length === 1}
                  onClick={() => updateCriteria(kind, rows => rows.filter(item => item.id !== row.id))}>
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>)}
            </ol>
            <div className="border-t border-line px-3 py-2">
              <Button type="button" variant="outline" size="sm" aria-label={`Add ${label} criterion`}
                onClick={() => updateCriteria(kind, rows => [...rows, { id: crypto.randomUUID(), label: '' }])}>
                <Plus aria-hidden="true" />Add criterion
              </Button>
            </div>
          </CollapsibleContent>
        </Collapsible>)}
      </fieldset>
      <fieldset className="space-y-2" aria-describedby={`${id}-grade-help`}>
        <legend className="text-sm font-bold text-ink">Grade bands</legend>
        <p id={`${id}-grade-help`} className="text-xs text-muted">Enter minimum scores in descending order. Grade E starts at 0%.</p>
        <div className="rounded-lg border border-line">
          <table className="w-full table-fixed text-left text-xs sm:text-sm">
            <thead className="border-b border-line bg-background"><tr>
              <th scope="col" className="w-12 px-2 py-2">Grade</th>
              {gradeFields.map(({ key, heading }) => <th key={key} scope="col" className="px-1 py-2 sm:px-2">{heading}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-line">{performanceGrades.map(grade => <tr key={grade}>
              <th scope="row" className="px-2 py-1.5">{grade}</th>
              {gradeFields.map(({ key, label }) => <td key={key} className="px-1 py-1.5 sm:px-2">
                <Input className="h-9 min-w-0 px-1.5 tabular-nums" name={`${grade}-${key}`} aria-label={`${grade} ${label}`}
                  type="number" min="0" max="100" step="any" required defaultValue={values.grades[grade][key]} />
              </td>)}
            </tr>)}</tbody>
          </table>
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="modal-actions">
        <Button type="button" variant="outline" onClick={close}>Cancel</Button>
        <Button type="submit">Save scoring policy</Button>
      </div>
    </form>
  </Modal>;
}

export function PerformanceScoringPolicies() {
  const { performance } = useStore();
  const [editing, setEditing] = useState<PerformanceScoringPolicy | 'new' | null>(null);
  const builtInPolicies = [
    { id: 'smarthr', name: 'SmartHR annual appraisal (40/40/20)', weights: { goal: '40%', department: '40%', hr: '20%' } },
    { id: 'workbook', name: 'People HR workbook appraisal', weights: { goal: '40% for Class A', department: '40% for Class A, 80% for Class B', hr: '20%' } },
  ];
  const policies = [...builtInPolicies.map(policy => ({ ...policy, source: undefined })), ...(performance.scoringPolicies ?? []).map(policy => ({
    id: policy.id, name: policy.name, source: policy,
    weights: { goal: `${policy.weights.goal}%`, department: `${policy.weights.department}%`, hr: `${policy.weights.hr}%` },
  }))];
  const paging = usePagination(policies, '', 10);

  return <>
    <div className="page-heading flex-wrap">
      <div><h1 className="page-title">Scoring policies</h1><p className="page-subtitle">Create appraisal templates with questions, scoring weights, and grade bands. Each cycle keeps its saved template.</p></div>
      <Button type="button" onClick={() => setEditing('new')}><Plus size={16} aria-hidden="true" />New scoring policy</Button>
    </div>
    <section className="panel" aria-label="Scoring policies">
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Scoring policies table">
        <table className="data-table min-w-[33rem]">
          <thead><tr>{['Policy', 'Goals', 'Officer', 'HR', 'Actions'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{paging.items.map(({ id, name, weights, source }) => <tr key={id}>
            <td className="font-semibold text-ink">{name}</td><td>{weights.goal}</td>
            <td>{weights.department}<span className="block text-xs text-muted">{performanceAssessmentCriteria({ customScoringPolicy: source }, 'officer').length} questions</span></td>
            <td>{weights.hr}<span className="block text-xs text-muted">{performanceAssessmentCriteria({ customScoringPolicy: source }, 'hr').length} questions</span></td>
            <td>{source ? <Button type="button" variant="outline" size="sm" aria-label={`Edit ${name}`}
              onClick={() => setEditing(source)}>Edit</Button> : <span className="text-muted">Built in</span>}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <Pagination {...paging} />
    </section>
    {editing && <ScoringPolicyForm policy={editing === 'new' ? undefined : editing} close={() => setEditing(null)} />}
  </>;
}
