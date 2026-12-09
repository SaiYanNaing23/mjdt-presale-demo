import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { CalendarRange, ClipboardCheck, Plus, Search, Target, Users } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Badge, EmptyState, Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { formatDate } from '../data';
import { canAccessWorkspacePath, performanceGroupLink } from '../navigation';
import {
  canActOnPerformance, performanceAssessmentCriteria, performanceStages,
  type AppraisalClass, type PerformanceActor, type PerformanceAppraisalDraft, type PerformanceCycle, type PerformanceCycleDraft,
} from '../performance';
import { useStore } from '../store';
import { PerformanceAppraisalDetail } from './PerformanceAppraisal';
import { PerformanceAppraisalGroups } from './PerformanceAppraisalGroups';
import { PerformanceAppraisalTable } from './PerformanceAppraisalTable';
import { isPerformanceConsole, PerformanceConsole } from './PerformanceConsoles';
import { PerformanceGroupRunForm } from './PerformanceGroupRunForm';
import { PerformanceScoringPolicies } from './PerformanceScoringPolicies';

const dateOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
const scoreNumber = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const percentText = (value: number) => `${scoreNumber.format(value)}%`;
const dateText = (date: string) => formatDate(date, dateOptions);
const cycleDates = (cycle: PerformanceCycle) => `${dateText(cycle.startDate)} – ${dateText(cycle.endDate)}`;
const classOptions = ['Class A', 'Class B'].map(value => ({ value, label: value }));

function subscribeToHash(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

function performanceHashQuery() {
  return window.location.hash.split('?')[1] ?? '';
}

function AppraisalForm({ initialCycleId, onClose }: { initialCycleId: string; onClose: () => void }) {
  const { performance, dispatchPerformance, employees, employeeClassTypes, toast } = useStore();
  const [employeeId, setEmployeeId] = useState('');
  const [preferredClass, setClass] = useState<AppraisalClass>('Class A');
  const [error, setError] = useState('');
  const orderedCycles = [...performance.cycles].sort((a, b) => b.startDate.localeCompare(a.startDate)
    || Number(b.scoringPolicy === 'smarthr') - Number(a.scoringPolicy === 'smarthr'));
  const cycleOptions = orderedCycles.map(cycle => ({ value: cycle.id, label: cycle.name }));
  const [cycleId, setCycleId] = useState(initialCycleId || cycleOptions[0]?.value || '');
  const scoringPolicy = orderedCycles.find(cycle => cycle.id === cycleId)?.scoringPolicy;
  const supportsClassB = scoringPolicy !== 'smarthr';
  const appraisalClass = supportsClassB ? preferredClass : 'Class A';
  const employeeOptions = employees.map(employee => ({ value: employee.id, label: `${employee.name} · ${employee.id}` }));
  const reviewers = employeeOptions.filter(employee => employee.value !== employeeId);

  function selectEmployee(value: string) {
    setEmployeeId(value);
    const employee = employees.find(item => item.id === value);
    const className = employeeClassTypes.find(item => item.id === employee?.classType)?.name ?? employee?.classType;
    setClass(className === 'Class B' ? 'Class B' : 'Class A');
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const get = (key: string) => String(form.get(key) ?? '');
    const draft: PerformanceAppraisalDraft = {
      cycleId, employeeId, appraisalClass, departmentOfficerId: get('officer'),
      hrOfficerId: get('hr'), compensationApproverId: get('compensation'), ceoApproverId: get('ceo') || undefined,
      preparerId: get('preparer'), managerId: get('manager'),
      acknowledgerIds: ['am', 'sam', 'dgm'].map(get).filter(Boolean),
      departmentGoal: get('departmentGoal'), teamGoal: get('teamGoal'), managerIncrement: form.has('cpiOnly'),
    };
    const failure = dispatchPerformance({ type: 'create-appraisal', draft });
    if (failure) setError(failure);
    else {
      onClose();
      toast('Appraisal created.');
    }
  }

  return <Modal open onOpenChange={open => { if (!open) onClose(); }} title="Create appraisal"
    description="Select the employee and assign the people responsible for each step.">
    <form className="space-y-4" onSubmit={save}>
      <div className="grid gap-3 sm:grid-cols-2">
        <SearchableComboboxField id="performance-cycle" label="Appraisal cycle" options={cycleOptions}
          value={cycleId} onValueChange={setCycleId} required />
        <SearchableComboboxField id="performance-employee" label="Employee" options={employeeOptions}
          value={employeeId} onValueChange={selectEmployee} required />
        {supportsClassB && <SearchableComboboxField id="performance-class" label="Appraisal class" options={classOptions}
          value={appraisalClass} onValueChange={value => { if (value === 'Class A' || value === 'Class B') setClass(value); }} required />}
        <SearchableComboboxField id="performance-officer" name="officer" label="Department officer" options={reviewers} required />
        <SearchableComboboxField id="performance-hr" name="hr" label="HR officer" options={reviewers} required />
        <SearchableComboboxField id="performance-approval" name="compensation" label="Compensation approver" options={reviewers} required />
        <SearchableComboboxField id="performance-ceo" name="ceo" label="CEO approver (optional)" options={reviewers} />
        {appraisalClass === 'Class B' && <>
          <SearchableComboboxField id="performance-preparer" name="preparer" label="Department evaluator" options={reviewers} required />
          <SearchableComboboxField id="performance-manager" name="manager" label="Manager reviewer" options={reviewers} required />
        </>}
      </div>
      {appraisalClass === 'Class A' && <details className="rounded-lg border border-line p-3">
        <summary className="cursor-pointer text-sm font-semibold text-ink">Goal alignment and acknowledgment</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="field">Department goal<Input name="departmentGoal" maxLength={600} /></label>
          <label className="field">Team or section goal<Input name="teamGoal" maxLength={600} /></label>
          <SearchableComboboxField id="performance-am" name="am" label="Assistant manager" options={reviewers} />
          <SearchableComboboxField id="performance-sam" name="sam" label="Senior assistant manager" options={reviewers} />
          <SearchableComboboxField id="performance-dgm" name="dgm" label="Deputy general manager" options={reviewers} />
        </div>
      </details>}
      {!scoringPolicy && <label className="flex items-center gap-2 text-sm text-ink">
        <Checkbox name="cpiOnly" /> Apply CPI only for manager-level increment
      </label>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="modal-actions">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit">Create appraisal</Button>
      </div>
    </form>
  </Modal>;
}

function CycleForm({ cycle, onClose, onSelectEmployees }: {
  cycle?: PerformanceCycle;
  onClose: () => void;
  onSelectEmployees?: (cycleName: string) => void;
}) {
  const { performance, dispatchPerformance, toast } = useStore();
  const [error, setError] = useState('');
  const [policyId, setPolicyId] = useState(cycle?.customScoringPolicyId ?? (cycle && !cycle.scoringPolicy ? 'workbook' : 'smarthr'));
  const savedPolicy = cycle?.customScoringPolicy;
  const policies = performance.scoringPolicies ?? [];
  const cyclePolicies = savedPolicy ? [savedPolicy, ...policies.filter(policy => policy.id !== savedPolicy.id)] : policies;
  const customPolicy = cyclePolicies.find(policy => policy.id === policyId);
  const policyOptions = [
    { value: 'smarthr', label: 'SmartHR annual appraisal (40/40/20)' },
    { value: 'workbook', label: 'People HR workbook appraisal' },
    ...cyclePolicies.map(policy => ({ value: policy.id, label: policy.name })),
  ];

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const get = (key: string) => String(form.get(key) ?? '');
    const draft: PerformanceCycleDraft = {
      name: get('name'), startDate: get('startDate'), endDate: get('endDate'), corporateGoals: get('goals'),
      cpiPercent: Number(get('cpi')), achievementPercent: get('achievement') ? Number(get('achievement')) : 100,
      bonusPeriod: get('bonus') === 'Six months' ? 'Six months' : 'Full',
      scoringPolicy: customPolicy ? 'custom' : policyId === 'smarthr' ? 'smarthr' : undefined,
      customScoringPolicyId: customPolicy?.id,
    };
    const failure = dispatchPerformance({ type: 'save-cycle', id: cycle?.id, draft });
    if (failure) setError(failure);
    else {
      const submitter = (event.nativeEvent as SubmitEvent).submitter;
      onClose();
      if (submitter instanceof HTMLButtonElement && submitter.value === 'select-employees') onSelectEmployees?.(draft.name.trim());
      toast('Appraisal cycle saved.');
    }
  }

  return <Modal open onOpenChange={open => { if (!open) onClose(); }} title={cycle ? 'Edit appraisal cycle' : 'New appraisal cycle'}
    description="Set the review period and compensation assumptions for this cycle.">
    <form className="space-y-4" onSubmit={save}>
      <label className="field">Cycle name<Input name="name" defaultValue={cycle?.name} maxLength={100} required /></label>
      <SearchableComboboxField id="cycle-scoring-policy" label="Scoring policy" value={policyId} onValueChange={setPolicyId}
        options={policyOptions} required />
      {customPolicy && <p className="text-sm text-muted">
        Class A · Goals {percentText(customPolicy.weights.goal)} · Officer {percentText(customPolicy.weights.department)} · HR {percentText(customPolicy.weights.hr)}
        <br />Class B · Officer 80% · HR 20%
        <br />{performanceAssessmentCriteria({ customScoringPolicy: customPolicy }, 'officer').length} Officer questions · {performanceAssessmentCriteria({ customScoringPolicy: customPolicy }, 'hr').length} HR questions
      </p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <DatePicker name="startDate" label="Start date" defaultValue={cycle?.startDate} required />
        <DatePicker name="endDate" label="End date" defaultValue={cycle?.endDate} required />
        {policyId === 'workbook' && <>
          <label className="field">CPI increase (%)<Input type="number" name="cpi" defaultValue={cycle?.cpiPercent ?? 0} min={0} max={100} step="any" required /></label>
          <label className="field">Company achievement (%)<Input type="number" name="achievement" defaultValue={cycle?.achievementPercent ?? 100} min={0} max={500} step="any" required /></label>
        </>}
      </div>
      {policyId === 'workbook' && <SearchableComboboxField id="cycle-bonus-period" name="bonus" label="Bonus period"
        options={[{ value: 'Full', label: 'Full bonus' }, { value: 'Six months', label: 'Six-month bonus' }]} defaultValue={cycle?.bonusPeriod ?? 'Full'} required />}
      <label className="field">Corporate goals<textarea className="input min-h-24 resize-y" name="goals" defaultValue={cycle?.corporateGoals} maxLength={1500} /></label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="modal-actions flex-wrap">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant={onSelectEmployees ? 'outline' : 'default'}>Save cycle</Button>
        {onSelectEmployees && <Button type="submit" value="select-employees">Save and select employees</Button>}
      </div>
    </form>
  </Modal>;
}

function PerformanceCycles({ canViewGroups }: { canViewGroups: boolean }) {
  const { performance, isWorkspaceAdmin, canRunPerformanceCycle } = useStore();
  const [editing, setEditing] = useState<PerformanceCycle | 'new' | null>(null);
  const [runCycleName, setRunCycleName] = useState<string | null>(null);
  const runCycle = runCycleName ? performance.cycles.find(cycle => cycle.name === runCycleName) : undefined;
  const paging = usePagination(performance.cycles, '', 8);

  return <>
    <div className="page-heading flex-wrap">
      <h1 className="page-title">Appraisal cycles</h1>
      {isWorkspaceAdmin && <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline"><a href="#/performance/scoring-policies">Scoring policies</a></Button>
        <Button onClick={() => setEditing('new')}><Plus size={16} />New cycle</Button>
      </div>}
    </div>
    <section className="panel" aria-label="Appraisal cycles">
      {paging.total ? <div className="table-wrap" role="region" aria-label="Appraisal cycles table" tabIndex={0}>
        <table className="data-table min-w-[44rem]">
          <thead><tr><th scope="col">Cycle</th><th scope="col">Review period</th><th scope="col">Scoring policy</th><th scope="col">CPI</th><th scope="col">Company achievement</th><th scope="col">Bonus period</th><th scope="col">Appraisals</th>{isWorkspaceAdmin && <th scope="col"><span className="sr-only">Actions</span></th>}</tr></thead>
          <tbody>{paging.items.map(cycle => {
            const count = performance.appraisals.filter(item => item.cycleId === cycle.id).length;
            return <tr key={cycle.id}>
              <td><span className="font-semibold text-ink">{cycle.name}</span></td><td>{cycleDates(cycle)}</td>
              <td>{cycle.customScoringPolicy?.name ?? (cycle.scoringPolicy === 'smarthr' ? 'SmartHR 40/40/20' : 'People HR workbook')}</td>
              <td>{cycle.scoringPolicy ? 'Not applicable' : percentText(cycle.cpiPercent)}</td>
              <td>{cycle.scoringPolicy ? 'Not applicable' : percentText(cycle.achievementPercent)}</td>
              <td>{cycle.scoringPolicy ? 'Annual' : cycle.bonusPeriod}</td>
              <td>{canViewGroups
                ? <a href={performanceGroupLink(cycle.id)} aria-label={`Open group for ${cycle.name}`} className="font-semibold text-brand underline underline-offset-2">
                  {count} <span className="ml-1">Open group</span>
                </a>
                : count}</td>
              {isWorkspaceAdmin && <td>{count ? <Badge tone="gray">In use</Badge> : <Button size="sm" variant="outline"
                aria-label={`Edit ${cycle.name}`} onClick={() => setEditing(cycle)}>Edit</Button>}</td>}
            </tr>;
          })}</tbody>
        </table>
      </div> : <EmptyState title="No appraisal cycles" description="Cycles with appraisals in your staff scope appear here." />}
      <Pagination {...paging} />
    </section>
    {editing && <CycleForm cycle={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)}
      onSelectEmployees={editing === 'new' && canRunPerformanceCycle ? setRunCycleName : undefined} />}
    {runCycle && canRunPerformanceCycle && <PerformanceGroupRunForm initialCycleId={runCycle.id} onClose={() => setRunCycleName(null)}
      onCreated={id => {
        setRunCycleName(null);
        window.location.hash = performanceGroupLink(id);
      }} />}
  </>;
}

export function PerformanceManagementPage({ view }: { view?: string }) {
  const { performance, employees, departments, currentUser, currentRole, isWorkspaceAdmin, canManageUsers } = useStore();
  const hashQuery = useSyncExternalStore(subscribeToHash, performanceHashQuery);
  const params = new URLSearchParams(hashQuery);
  const selectedId = params.get('appraisal');
  const groupId = view === 'groups' ? params.get('cycle') : null;
  const canViewGroups = canAccessWorkspacePath('performance/groups', currentRole, isWorkspaceAdmin, currentUser?.employeeId);
  const [query, setQuery] = useState('');
  const [cycleId, setCycleId] = useState('');
  const [stage, setStage] = useState('');
  const [creating, setCreating] = useState<string | null>(null);
  const actor: PerformanceActor = {
    userId: currentUser?.id ?? '', employeeId: currentUser?.employeeId, isWorkspaceAdmin, isAdministrator: canManageUsers, employees, departments,
  };
  const consoleView = isPerformanceConsole(view) ? view : undefined;
  const cycles = new Map(performance.cycles.map(item => [item.id, item]));
  const filtered = performance.appraisals.filter(item => (!cycleId || item.cycleId === cycleId)
    && (!stage || stage === item.stage)
    && `${item.employeeName} ${item.employeeId} ${item.department} ${item.position}`.toLowerCase().includes(query.trim().toLowerCase()));
  const paging = usePagination(filtered, `${cycleId}:${stage}:${query}`, 8);
  const inProgress = performance.appraisals.filter(item => item.stage !== 'published');
  const pending = inProgress.filter(item => canActOnPerformance(item, actor, cycles.get(item.cycleId))).length;
  const published = performance.appraisals.length - inProgress.length;
  const selected = selectedId ? performance.appraisals.find(item => item.id === selectedId && (!groupId || groupId === item.cycleId)) : undefined;
  const cycle = selected ? cycles.get(selected.cycleId) : undefined;
  const returnPath = view === 'groups' ? performanceGroupLink(groupId && cycles.has(groupId) ? groupId : cycle?.id)
    : consoleView ? `#/performance/${consoleView}` : '#/performance';
  const returnLabel = view === 'groups' ? 'Back to appraisal group' : 'Back to appraisals';

  if (view === 'cycles') return <PerformanceCycles canViewGroups={canViewGroups} />;
  if (view === 'scoring-policies') return <PerformanceScoringPolicies />;
  if (selected && cycle) return <PerformanceAppraisalDetail key={`${view}:${selected.id}`} appraisal={selected} cycle={cycle} actor={actor}
    returnPath={returnPath} returnLabel={returnLabel} />;
  if (selectedId) return <section className="panel p-5">
    <EmptyState title="Appraisal unavailable" description="Open an appraisal from your staff scope." />
    <Button variant="outline" asChild><a href={returnPath}>{returnLabel}</a></Button>
  </section>;
  if (view === 'groups') return <PerformanceAppraisalGroups cycleId={groupId} actor={actor} />;
  const canCreate = canManageUsers && Boolean(performance.cycles.length && employees.length);
  if (consoleView) return <>
    <PerformanceConsole view={consoleView} onCreate={canCreate ? setCreating : undefined} />
    {creating !== null && <AppraisalForm initialCycleId={creating} onClose={() => setCreating(null)} />}
  </>;

  return <>
    <div className="page-heading flex-wrap">
      <h1 className="page-title">Performance Management</h1>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" asChild><a href="#/performance/cycles"><CalendarRange size={16} />Appraisal cycles</a></Button>
        {canViewGroups && <Button variant="outline" asChild><a href={performanceGroupLink()}><Users size={16} />Appraisal groups</a></Button>}
        {canManageUsers && <Button onClick={() => setCreating('')} disabled={!canCreate}><Plus size={16} />Create appraisal</Button>}
      </div>
    </div>
    <div className="mb-5 grid gap-3 sm:grid-cols-3">
      {[
        { label: 'In progress', value: inProgress.length, Icon: Target },
        { label: 'Actions available', value: pending, Icon: ClipboardCheck },
        { label: 'Published results', value: published, Icon: CalendarRange },
      ].map(({ label, value, Icon }) => <div key={label} className="panel flex items-center gap-3 p-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-light text-brand"><Icon size={17} aria-hidden="true" /></span>
        <div><p className="text-xs text-ink/70">{label}</p><p className="text-xl font-bold text-ink">{value}</p></div>
      </div>)}
    </div>
    <section className="panel" aria-label="Employee appraisals">
      <div className="toolbar grid gap-3 sm:grid-cols-3">
        <label className="field">Search appraisals
          <span className="relative block">
            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <Input type="search" aria-label="Search appraisals" placeholder="Employee, ID, or department" className="pl-9"
              value={query} onChange={event => setQuery(event.target.value)} />
          </span>
        </label>
        <SearchableComboboxField id="appraisal-filter-cycle" label="Filter by cycle" value={cycleId} onValueChange={setCycleId}
          options={[{ value: '', label: 'All cycles' }, ...performance.cycles.map(cycle => ({ value: cycle.id, label: cycle.name }))]} />
        <SearchableComboboxField id="appraisal-filter-status" label="Filter by stage" value={stage} onValueChange={setStage}
          options={[{ value: '', label: 'All stages' }, ...Object.entries(performanceStages).map(([value, label]) => ({ value, label }))]} />
      </div>
      {paging.total ? <PerformanceAppraisalTable appraisals={paging.items} cycles={cycles} actor={actor} />
        : <EmptyState title="No matching appraisals" description="Choose another filter or create an appraisal for an employee." />}
      <Pagination {...paging} />
    </section>
    {creating !== null && <AppraisalForm initialCycleId={creating} onClose={() => setCreating(null)} />}
  </>;
}
