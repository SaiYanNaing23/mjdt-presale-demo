import { useState, type FormEvent } from 'react';
import { Mail } from 'lucide-react';
import { Button, Modal } from '../components/ui';
import { formatDate, type Employee, type LeaveRequest } from '../data';
import type { LeaveHandoverAssignment } from '../leavePolicy';
import { useStore } from '../store';
import { ProfileFields } from './EmployeeProfileEditor';

function handoverDates({ from, to }: Pick<LeaveRequest, 'from' | 'to'>) {
  const dateFormat = { day: 'numeric', month: 'short', year: 'numeric' } as const;
  const start = formatDate(from, dateFormat);
  return from === to ? start : `${start} – ${formatDate(to, dateFormat)}`;
}

export function leaveHandoverMailLink(request: LeaveRequest, employees: readonly Pick<Employee, 'id' | 'name' | 'email'>[]) {
  const matchingPeople = employees.filter(person => request.handoverId
    ? person.id === request.handoverId
    : person.name === request.handover);
  if (matchingPeople.length !== 1) return undefined;
  const [recipient] = matchingPeople;
  const address = recipient.email.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) return undefined;

  const employee = employees.find(person => person.id === request.employeeId);
  const subject = `Leave handover ${request.id}`;
  const body = [
    `Hi ${recipient.name},`,
    '',
    `You are the handover person for ${employee?.name ?? request.employeeId} during ${handoverDates(request)} (${request.period}).`,
    `Please reply with any handover remarks for request ${request.id}.`,
  ].join('\r\n');
  return `mailto:${encodeURIComponent(address).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function LeaveHandover({ request }: { request: LeaveRequest }) {
  const { leaveHandoverDirectory, canManageUsers } = useStore();
  const mailLink = leaveHandoverMailLink(request, leaveHandoverDirectory);

  return <section className="space-y-3 rounded-lg border border-line p-4" aria-label="Handover">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="text-sm font-semibold">Handover to</h3>
        <p className="mt-1 text-sm">{request.handover}</p>
      </div>
      {mailLink && <Button asChild variant="outline" size="sm">
        <a href={mailLink} title="Open an email draft for the handover person"><Mail size={14} aria-hidden="true" /> Send mail</a>
      </Button>}
    </div>
    <HandoverRemark request={request} canEdit={canManageUsers} hint={`Record the remark on behalf of ${request.handover}.`} />
  </section>;
}

export function LeaveHandoverAssignmentDialog({ assignment, onClose }: {
  assignment: LeaveHandoverAssignment;
  onClose: () => void;
}) {
  return <Modal open onOpenChange={open => { if (!open) onClose(); }} title="Leave handover"
    description={`You are the handover person for ${assignment.employeeName} (${assignment.id}).`}>
    <div className="space-y-4">
      <ProfileFields fields={{ Dates: handoverDates(assignment), Period: assignment.period, Status: assignment.status }} />
      <HandoverRemark request={assignment} canEdit />
    </div>
  </Modal>;
}

function HandoverRemark({ request, canEdit, hint }: {
  request: Pick<LeaveRequest, 'id' | 'handoverRemark'>;
  canEdit: boolean;
  hint?: string;
}) {
  const { setLeaveHandoverRemark } = useStore();
  const [editing, setEditing] = useState(false);
  const [remark, setRemark] = useState('');
  const [error, setError] = useState('');

  function editRemark() {
    setRemark(request.handoverRemark ?? '');
    setError('');
    setEditing(true);
  }

  function saveRemark(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const failure = setLeaveHandoverRemark(request.id, remark);
    if (failure) {
      setError(failure);
      return;
    }
    setEditing(false);
  }

  return editing && canEdit ? <form className="space-y-3" onSubmit={saveRemark}>
      <label className="field">Handover remark
        <textarea className="input min-h-20 resize-y" autoFocus maxLength={1000} value={remark}
          onChange={event => { setRemark(event.target.value); setError(''); }} />
      </label>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)}>Cancel</Button>
        <Button type="submit" size="sm">Save remark</Button>
      </div>
    </form> : <div className="space-y-3">
      <div>
        <h4 className="text-xs font-semibold">Handover remark</h4>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{request.handoverRemark || 'No remark recorded.'}</p>
      </div>
      {canEdit && <Button type="button" variant="outline" size="sm" onClick={editRemark}>
        {request.handoverRemark ? 'Edit remark' : 'Add remark'}
      </Button>}
    </div>;
}
