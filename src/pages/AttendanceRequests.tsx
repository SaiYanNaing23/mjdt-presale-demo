import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { ArrowRight, Check, MapPin, Plus, Search, X } from 'lucide-react';
import { Avatar, Badge, Button, EmptyState, Modal } from '../components/ui';
import { Pagination, usePagination } from '../components/pagination';
import { ATTENDANCE_REVIEWER_ID, canReviewAttendanceRequest, type AttendanceRequest } from '../attendanceRequests';
import { employeeOptionName, formatDate, statusTone } from '../data';
import { attendanceRequestPath } from '../navigation';
import { useStore } from '../store';

type StatusFilter = AttendanceRequest['status'] | 'All statuses';
const historyMarker = '__peopleAttendanceRequest';
const AddAttendanceRequestForm = lazy(() => import('./AddAttendanceRequestForm').then(module => ({
  default: module.AddAttendanceRequestForm,
})));

function subscribeToRequest(callback: () => void) {
  window.addEventListener('hashchange', callback);
  window.addEventListener('popstate', callback);
  return () => {
    window.removeEventListener('hashchange', callback);
    window.removeEventListener('popstate', callback);
  };
}

function requestFromLocation() {
  return new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('request') ?? '';
}

function notifyLocationChange(oldURL: string) {
  window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: window.location.href }));
}

function RequestDetails({ request }: { request: AttendanceRequest }) {
  const { employees, attendanceShifts, decideAttendanceRequest, canManageUsers, currentUser, isWorkspaceAdmin } = useStore();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const person = employees.find(employee => employee.id === request.employeeId);
  const approver = employees.find(employee => employee.id === request.approverId);
  const submitter = employees.find(employee => employee.id === request.submittedById);
  const reviewerId = isWorkspaceAdmin ? ATTENDANCE_REVIEWER_ID : currentUser?.employeeId;
  const canReview = canManageUsers && !!reviewerId && canReviewAttendanceRequest(request, reviewerId);
  const approverName = approver?.name ?? (isWorkspaceAdmin ? request.approverId : 'Attendance reviewer');

  function approve() {
    const result = decideAttendanceRequest(request.id, 'Approved');
    if (result) return setError(result);
    setError('');
    setRejecting(false);
  }

  function reject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reason.trim()) return setError('Enter a reason for rejection.');
    const result = decideAttendanceRequest(request.id, 'Rejected', reason.trim());
    if (result) return setError(result);
    setError('');
    setRejecting(false);
  }

  return <div className="modal-form">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-background p-4">
      <div className="person-cell">
        <Avatar name={person?.name ?? request.employeeId} />
        <div><h3 className="person-name">{person?.name ?? request.employeeId}</h3><p className="person-meta">{person?.department ?? request.employeeId}</p></div>
      </div>
      <Badge tone={statusTone(request.status)}>{request.status}</Badge>
    </div>

    <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
      {[
        ['Request type', `Free ${request.action.toLowerCase()}`],
        ['Requested date', formatDate(request.date, { day: 'numeric', month: 'long', year: 'numeric' })],
        ['Requested time', request.time],
        ['Shift', employeeOptionName(request.shift, attendanceShifts) || 'Unscheduled'],
        ['Assigned approver', approverName],
        ['Employee ID', request.employeeId],
      ].map(([label, value]) => <div key={label}>
        <dt className="text-xs text-muted">{label}</dt>
        <dd className="mt-1 break-words text-sm font-semibold leading-relaxed">{value}</dd>
      </div>)}
      {request.submittedById && (submitter || isWorkspaceAdmin) && <div>
        <dt className="text-xs text-muted">Submitted by</dt>
        <dd className="mt-1 break-words text-sm font-semibold leading-relaxed">{submitter?.name ?? request.submittedById}</dd>
      </div>}
    </dl>

    <div className="rounded-xl border border-line p-4">
      <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-muted"><MapPin size={15} />Submitted location</h3>
      <p className="break-words text-sm leading-relaxed">{request.location}</p>
      {request.reason && <>
        <h3 className="mb-2 mt-4 text-xs font-semibold text-muted">Request reason</h3>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{request.reason}</p>
      </>}
    </div>

    {request.decisionNote && <div className={`rounded-xl p-4 ${request.status === 'Rejected' ? 'bg-red-50 text-red-800' : 'bg-background'}`}>
      <h3 className="mb-2 text-xs font-bold">{request.status === 'Rejected' ? 'Reason for rejection' : 'Review note'}</h3>
      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{request.decisionNote}</p>
    </div>}

    {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}

    {canReview && (rejecting ? <form onSubmit={reject} className="space-y-4 border-t border-line pt-4">
      <label className="field">Reason for rejection
        <textarea className="input min-h-24 resize-y" rows={3} required maxLength={1000} autoFocus
          value={reason} onChange={event => { setReason(event.target.value); setError(''); }} />
      </label>
      <div className="modal-actions">
        <Button type="button" variant="outline" onClick={() => { setRejecting(false); setError(''); }}>Cancel rejection</Button>
        <Button type="submit" variant="danger"><X size={16} />Confirm rejection</Button>
      </div>
    </form> : <div className="modal-actions border-t border-line pt-4">
      <Button variant="outline" onClick={() => { setRejecting(true); setError(''); }}><X size={16} />Reject</Button>
      <Button onClick={approve}><Check size={16} />Approve</Button>
    </div>)}

    {request.status === 'Pending' && !canReview && <p className="text-xs leading-relaxed text-muted">
      {request.employeeId === reviewerId
        ? 'You cannot review your own request.'
        : `Assigned approver is ${approverName}.`}
    </p>}
  </div>;
}

export function AttendanceRequestsPage() {
  const { attendanceRequests, employees, attendanceShifts, canManageUsers, currentUser, isWorkspaceAdmin } = useStore();
  const reviewerId = isWorkspaceAdmin ? ATTENDANCE_REVIEWER_ID : currentUser?.employeeId;
  const canCreate = employees.some(employee => employee.id !== ATTENDANCE_REVIEWER_ID) || employees.length > 1;
  const [status, setStatus] = useState<StatusFilter>('Pending');
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const requestId = useSyncExternalStore(subscribeToRequest, requestFromLocation);
  const statusRef = useRef<HTMLSelectElement>(null);
  const previousRequest = useRef(requestId);
  const selected = attendanceRequests.find(request => request.id === requestId);

  useEffect(() => {
    if (previousRequest.current && !requestId) statusRef.current?.focus();
    previousRequest.current = requestId;
  }, [requestId]);

  const filtered = attendanceRequests.filter(request => {
    const person = employees.find(employee => employee.id === request.employeeId);
    return (status === 'All statuses' || request.status === status)
      && [person?.name, person?.department, request.employeeId, request.id, request.action, request.location, request.reason]
        .join(' ').toLowerCase().includes(search.trim().toLowerCase());
  });
  const paging = usePagination(filtered, `${status}:${search}`);

  function onSubmitted() {
    setAddOpen(false);
    setStatus('Pending');
    setSearch('');
    paging.setPage(1);
  }

  function openRequest(id: string) {
    const oldURL = window.location.href;
    const currentState = window.history.state && typeof window.history.state === 'object' ? window.history.state : {};
    window.history.pushState({ ...currentState, [historyMarker]: { id, from: window.location.hash } }, '', `#/${attendanceRequestPath(id)}`);
    notifyLocationChange(oldURL);
  }

  function closeRequest() {
    const marker = window.history.state?.[historyMarker];
    if (marker?.id === requestId && marker.from?.split('?')[0] === `#/${attendanceRequestPath()}`) {
      window.history.back();
      return;
    }
    const oldURL = window.location.href;
    const currentState = window.history.state && typeof window.history.state === 'object' ? { ...window.history.state } : {};
    delete currentState[historyMarker];
    window.history.replaceState(currentState, '', `#/${attendanceRequestPath()}`);
    notifyLocationChange(oldURL);
  }

  function action(request: AttendanceRequest) {
    const reviewable = canManageUsers && !!reviewerId && canReviewAttendanceRequest(request, reviewerId);
    return <button className="text-button" aria-label={`${reviewable ? 'Review' : 'View'} attendance request ${request.id}`}
      onClick={() => openRequest(request.id)}>{reviewable ? 'Review' : 'View'}<ArrowRight size={14} /></button>;
  }

  return <>
    <div className="page-heading">
      <h1 className="page-title">Attendance requests</h1>
      {canCreate && <Button onClick={() => setAddOpen(true)}><Plus size={16} />Add attendance request</Button>}
    </div>
    <section className="panel">
      <div className="panel-header"><h2 className="panel-title">Free check-in / check-out</h2><span className="text-xs text-muted">{filtered.length} requests</span></div>
      <div className="toolbar flex-wrap">
        <label className="relative min-w-48 flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input pl-10" aria-label="Search attendance requests" placeholder="Search employee or request…"
            value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <select ref={statusRef} className="select" aria-label="Filter attendance requests by status"
          value={status} onChange={event => setStatus(event.target.value as StatusFilter)}>
          <option>Pending</option><option>Approved</option><option>Rejected</option><option>All statuses</option>
        </select>
      </div>

      {filtered.length ? <>
        <div className="table-wrap hidden md:block"><table className="data-table">
          <thead><tr><th>Employee</th><th>Request type</th><th>Requested date / time</th><th>Shift</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{paging.items.map(request => {
            const index = employees.findIndex(employee => employee.id === request.employeeId);
            const person = employees[index];
            return <tr key={request.id}>
              <td><div className="person-cell"><Avatar name={person?.name ?? request.employeeId} index={index} small /><div><span className="person-name">{person?.name ?? request.employeeId}</span><span className="person-meta">{request.id}</span></div></div></td>
              <td>{request.action}</td>
              <td><span className="font-semibold">{formatDate(request.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span><span className="person-meta">{request.time}</span></td>
              <td>{employeeOptionName(request.shift, attendanceShifts) || 'Unscheduled'}</td>
              <td><Badge tone={statusTone(request.status)}>{request.status}</Badge></td>
              <td>{action(request)}</td>
            </tr>;
          })}</tbody>
        </table></div>

        <ul className="divide-y divide-line md:hidden" aria-label="Attendance requests">
          {paging.items.map(request => {
            const index = employees.findIndex(employee => employee.id === request.employeeId);
            const person = employees[index];
            return <li className="space-y-4 p-4" key={request.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="person-cell min-w-0"><Avatar name={person?.name ?? request.employeeId} index={index} small /><div className="min-w-0"><span className="person-name break-words">{person?.name ?? request.employeeId}</span><span className="person-meta">{request.id}</span></div></div>
                <Badge tone={statusTone(request.status)}>{request.status}</Badge>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div><dt className="mb-1 text-muted">Request type</dt><dd className="font-semibold">{request.action}</dd></div>
                <div><dt className="mb-1 text-muted">Requested date / time</dt><dd className="font-semibold leading-relaxed">{formatDate(request.date)} · {request.time}</dd></div>
              </dl>
              <div className="flex items-center justify-between gap-3"><span className="text-xs text-muted">{employeeOptionName(request.shift, attendanceShifts) || 'Unscheduled'}</span>{action(request)}</div>
            </li>;
          })}
        </ul>
      </> : <EmptyState title="No attendance requests found" description="Adjust the search or status filter." />}
      <Pagination {...paging} />
    </section>

    {addOpen && <Suspense fallback={<Modal open onOpenChange={setAddOpen}
      title="Add attendance request" description="Submit a check-in or check-out for review.">
      <p className="p-4 text-sm text-muted" role="status">Loading the request form…</p>
    </Modal>}>
      <AddAttendanceRequestForm onCancel={() => setAddOpen(false)} onSubmitted={onSubmitted} />
    </Suspense>}
    <Modal open={!!requestId} onOpenChange={open => { if (!open) closeRequest(); }}
      title={selected ? 'Attendance request details' : 'Attendance request not found'} description={selected?.id ?? requestId}>
      {selected ? <RequestDetails key={selected.id} request={selected} /> : <div className="modal-form"><p className="text-sm text-muted">This attendance request is unavailable.</p><div className="modal-actions"><Button variant="outline" onClick={closeRequest}>Close</Button></div></div>}
    </Modal>
  </>;
}
