import { useState } from 'react';
import { ArrowLeft, ArrowRight, Plus, Search } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Badge, EmptyState } from '../components/ui';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { formatDate } from '../data';
import { performanceGroupLink } from '../navigation';
import { performanceStages, type PerformanceActor, type PerformanceAppraisal, type PerformanceCycle } from '../performance';
import { useStore } from '../store';
import { PerformanceAppraisalTable } from './PerformanceAppraisalTable';
import { PerformanceGroupRunForm } from './PerformanceGroupRunForm';

const dates = (cycle: PerformanceCycle) => `${formatDate(cycle.startDate, { dateStyle: 'medium' })} – ${formatDate(cycle.endDate, { dateStyle: 'medium' })}`;

function GroupMembers({ cycle, appraisals, cycles, actor, onRun }: {
  cycle: PerformanceCycle;
  appraisals: readonly PerformanceAppraisal[];
  cycles: ReadonlyMap<string, PerformanceCycle>;
  actor: PerformanceActor;
  onRun?: () => void;
}) {
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [stage, setStage] = useState('');
  const search = query.trim().toLowerCase();
  const departments = [...new Set(appraisals.map(appraisal => appraisal.department))].sort((a, b) => a.localeCompare(b));
  const filtered = appraisals.filter(appraisal => (!department || appraisal.department === department)
    && (!stage || appraisal.stage === stage)
    && `${appraisal.employeeName} ${appraisal.employeeId} ${appraisal.department} ${appraisal.position}`.toLowerCase().includes(search));
  const paging = usePagination(filtered, JSON.stringify([query, department, stage]), 8);
  const published = appraisals.filter(appraisal => appraisal.stage === 'published').length;
  const stats = [
    ['Employees', appraisals.length], ['In progress', appraisals.length - published], ['Published', published],
  ] as const;

  return <>
    <Button asChild variant="ghost" size="sm" className="mb-2">
      <a href={performanceGroupLink()}><ArrowLeft size={16} />Back to appraisal groups</a>
    </Button>
    <div className="page-heading flex-wrap">
      <div className="min-w-0">
        <h1 className="page-title break-words">{cycle.name}</h1>
        <p className="page-subtitle">{dates(cycle)}</p>
      </div>
      {onRun && <Button onClick={onRun}><Plus size={16} />{appraisals.length ? 'Add employees' : 'Run cycle'}</Button>}
    </div>
    <dl className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
      {stats.map(([label, count]) => <div key={label} className="panel min-w-0 p-3 sm:p-4">
        <dt className="text-xs text-ink/70 sm:text-sm">{label}</dt>
        <dd className="mt-1 text-xl font-bold text-ink">{count}</dd>
      </div>)}
    </dl>
    <section className="panel" aria-label="Group employees">
      {appraisals.length > 0 && <div className="toolbar grid gap-3 sm:grid-cols-3">
        <label className="field">Search employees
          <span className="relative block">
            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <Input type="search" className="pl-9" placeholder="Employee, ID, or department" value={query} onChange={event => setQuery(event.target.value)} />
          </span>
        </label>
        <SearchableComboboxField id="appraisal-group-department" label="Filter by department" value={department} onValueChange={setDepartment}
          options={[{ value: '', label: 'All departments' }, ...departments.map(value => ({ value, label: value }))]} />
        <SearchableComboboxField id="appraisal-group-stage" label="Filter by stage" value={stage} onValueChange={setStage}
          options={[{ value: '', label: 'All stages' }, ...Object.entries(performanceStages).map(([value, label]) => ({ value, label }))]} />
      </div>}
      {paging.total ? <PerformanceAppraisalTable appraisals={paging.items} cycles={cycles} actor={actor} groupCycle={cycle} />
        : appraisals.length ? <EmptyState title="No matching employees" description="Change the search or filters to see more appraisals." />
          : <EmptyState title="No employees in this group" description="Employees assigned to this appraisal cycle appear here." />}
      <Pagination {...paging} />
    </section>
  </>;
}

export function PerformanceAppraisalGroups({ cycleId, actor }: { cycleId: string | null; actor: PerformanceActor }) {
  const { performance, canRunPerformanceCycle, isWorkspaceAdmin } = useStore();
  const [runningCycle, setRunningCycle] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const cycles = new Map(performance.cycles.map(cycle => [cycle.id, cycle]));
  const byCycle = new Map<string, PerformanceAppraisal[]>();
  for (const appraisal of performance.appraisals) {
    const members = byCycle.get(appraisal.cycleId);
    if (members) members.push(appraisal);
    else byCycle.set(appraisal.cycleId, [appraisal]);
  }
  const cycle = cycleId ? cycles.get(cycleId) : undefined;
  const groups = [...performance.cycles].filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b.startDate.localeCompare(a.startDate) || a.name.localeCompare(b.name));
  const paging = usePagination(groups, query, 9);
  const runForm = runningCycle !== null && canRunPerformanceCycle && <PerformanceGroupRunForm initialCycleId={runningCycle}
    onClose={() => setRunningCycle(null)} onCreated={id => {
      setRunningCycle(null);
      window.location.hash = performanceGroupLink(id);
    }} />;

  if (cycle) return <>
    <GroupMembers key={cycle.id} cycle={cycle} appraisals={byCycle.get(cycle.id) ?? []} cycles={cycles} actor={actor}
      onRun={canRunPerformanceCycle ? () => setRunningCycle(cycle.id) : undefined} />
    {runForm}
  </>;
  if (cycleId) return <section className="panel p-5">
    <EmptyState title="Appraisal group unavailable" description="Open a cycle from the appraisal groups you can access." />
    <Button variant="outline" asChild><a href={performanceGroupLink()}>Back to appraisal groups</a></Button>
  </section>;

  return <>
    <div className="page-heading flex-wrap">
      <div><h1 className="page-title">Appraisal groups</h1><p className="page-subtitle">Review employee progress by appraisal cycle.</p></div>
      <div className="flex flex-wrap gap-2">
        {isWorkspaceAdmin && <Button asChild variant="outline"><a href="#/performance/cycles">Appraisal cycles</a></Button>}
        {canRunPerformanceCycle && <Button onClick={() => setRunningCycle('')} disabled={!performance.cycles.length}><Plus size={16} />Run cycle</Button>}
      </div>
    </div>
    {performance.cycles.length > 0 && <label className="field mb-4 max-w-sm">Search groups
      <span className="relative block">
        <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <Input type="search" className="pl-9" placeholder="Cycle name" value={query} onChange={event => setQuery(event.target.value)} />
      </span>
    </label>}
    {paging.total ? <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Appraisal groups">
      {paging.items.map(item => {
        const appraisals = byCycle.get(item.id) ?? [];
        const published = appraisals.filter(appraisal => appraisal.stage === 'published').length;
        const complete = appraisals.length > 0 && published === appraisals.length;
        return <li key={item.id} className="panel flex min-w-0 flex-col gap-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="min-w-0 break-words text-sm font-bold text-ink">{item.name}</h2>
            <Badge tone={complete ? 'green' : appraisals.length ? 'purple' : 'gray'}>
              {complete ? 'Published' : appraisals.length ? 'In progress' : 'Not started'}
            </Badge>
          </div>
          <p className="text-sm text-ink/70">{dates(item)}</p>
          <p className="text-sm font-semibold text-ink">{appraisals.length} {appraisals.length === 1 ? 'employee' : 'employees'} · {published} published</p>
          <div className="mt-auto">
            <Button asChild variant="outline" size="sm"><a href={performanceGroupLink(item.id)} aria-label={`Open group for ${item.name}`}>
              Open group <ArrowRight size={16} />
            </a></Button>
          </div>
        </li>;
      })}
    </ul> : <section className="panel">
      <EmptyState title={query ? 'No matching groups' : 'No appraisal groups'}
        description={query ? 'Search by a different cycle name.' : 'Available appraisal cycles appear here.'} />
    </section>}
    {paging.total > paging.pageSize && <Pagination {...paging} />}
    {runForm}
  </>;
}
