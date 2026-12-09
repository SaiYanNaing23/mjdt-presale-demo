import { ArrowRight } from 'lucide-react';
import { Avatar, Badge } from '../components/ui';
import { Button } from '../components/ui/button';
import { performanceGroupLink } from '../navigation';
import { canActOnPerformance, performanceStages, type PerformanceActor, type PerformanceAppraisal, type PerformanceCycle } from '../performance';

export function PerformanceAppraisalTable({ appraisals, cycles, actor, groupCycle }: {
  appraisals: readonly PerformanceAppraisal[];
  cycles: ReadonlyMap<string, PerformanceCycle>;
  actor: PerformanceActor;
  groupCycle?: PerformanceCycle;
}) {
  return <div className="table-wrap" role="region" aria-label={groupCycle ? 'Group employee register' : 'Appraisal register'} tabIndex={0}>
    <table className={`data-table ${groupCycle ? 'min-w-[36rem]' : 'min-w-[48rem]'}`}>
      <thead><tr><th scope="col">Employee</th>{!groupCycle && <th scope="col">Cycle</th>}
        <th scope="col">Class</th><th scope="col">Stage</th><th scope="col">Action</th>
        <th scope="col"><span className="sr-only">Open appraisal</span></th>
      </tr></thead>
      <tbody>{appraisals.map(appraisal => {
        const cycle = groupCycle ?? cycles.get(appraisal.cycleId);
        const href = groupCycle ? performanceGroupLink(groupCycle.id, appraisal.id) : `#/performance?appraisal=${encodeURIComponent(appraisal.id)}`;
        return <tr key={appraisal.id}>
          <td><div className="flex min-w-0 items-center gap-2.5"><Avatar name={appraisal.employeeName} small />
            <div><p className="font-semibold text-ink">{appraisal.employeeName}</p><p className="person-meta">{appraisal.employeeId} · {appraisal.department}</p></div>
          </div></td>
          {!groupCycle && <td>{cycle?.name ?? 'Cycle unavailable'}</td>}
          <td>{appraisal.appraisalClass}</td>
          <td><Badge tone={appraisal.stage === 'published' ? 'green' : appraisal.stage === 'goal-draft' ? 'gray' : 'purple'}>
            {performanceStages[appraisal.stage]}
          </Badge></td>
          <td>{canActOnPerformance(appraisal, actor, cycle) ? 'Available' : 'No action due'}</td>
          <td><Button asChild variant="ghost" size="sm"><a href={href} aria-label={`Open appraisal for ${appraisal.employeeName}`}>
            Open <ArrowRight size={15} />
          </a></Button></td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}
