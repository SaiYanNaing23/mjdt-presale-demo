import { WORKSPACE_ADMIN_ID } from '../accessControl';
import type { Employee, OvertimeApproval, OvertimePlan } from '../data';

export function OvertimeApprovalProgress({ approval, status, employees }: {
  approval: OvertimeApproval; status: OvertimePlan['status']; employees: readonly Employee[];
}) {
  const name = (id: string) => id === WORKSPACE_ADMIN_ID ? 'Workspace administrator'
    : employees.find(employee => employee.id === id)?.name ?? 'Assigned reviewer';
  return <section aria-label="Approval order" className="rounded-lg border border-line p-3">
    <h3 className="mb-2 text-sm font-semibold text-ink">Approval order</h3>
    <ol className="space-y-2 text-sm">
      {approval.approverIds.map((id, index) => {
        const done = approval.completed[index];
        const next = status === 'Pending' && index === approval.completed.length;
        return <li key={id} className="break-words">
          <span className="font-semibold">Level {index + 1} · {name(id)}</span>
          <span className="ml-2 text-ink/70">{done ? 'Approved' : next ? 'Awaiting review' : status === 'Pending' ? 'Queued' : 'Closed'}</span>
          {done?.reviewedBy !== undefined && done.reviewedBy !== id && <p className="person-meta">Recorded by {name(done.reviewedBy)}</p>}
          {done?.note && <p className="mt-1 whitespace-pre-wrap text-ink/70">{done.note}</p>}
        </li>;
      })}
    </ol>
  </section>;
}
