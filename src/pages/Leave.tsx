import { lazy, Suspense, useState, type FormEvent } from 'react';
import { ArrowUpRight, CalendarDays, Check, Clock3, Download, Plus, Search, X } from 'lucide-react';
import { Avatar, Badge, Button, EmptyState, Modal } from '../components/ui';
import { usePagination, Pagination } from '../components/pagination';
import { DEMO_DATE, formatDate, isEmployeeOperator, statusTone, type LeaveRequest } from '../data';
import { downloadLeaveCertificate } from '../leaveCertificate';
import { formatEmployeeCatalogDate } from '../lib/employee-record-date';
import { useStore } from '../store';
import { ConfiguredRequestApprovers } from './ApproverAssignments';
import { LeaveHandover } from './LeaveHandover';
import { LeaveRequestAlert } from './LeaveRequestAlert';

type Filter = 'Pending' | 'Approved' | 'Rejected' | 'All requests';
const filters: Filter[] = ['Pending', 'Approved', 'Rejected', 'All requests'];
const LeaveRequestForm = lazy(() => import('./LeaveRequestForm'));
const requestDateFormat = { day: '2-digit', month: '2-digit', year: 'numeric' } as const;
const requestColumns = [
  'Staff No', 'Staff Name', 'Position', 'Leave Type', 'Shift', 'From Date', 'To Date', 'Half Or Full',
  'No Of Day', 'Reason', 'Certify letter attachment', 'Created Date', 'Updated Date',
];

export function LeavePage({ view, requestId = null }: { view?: string; requestId?: string | null } = {}) {
  const { employees, leaves, leaveHandoverDirectory, decideLeave, canManageUsers, canApproveRequests, currentUser, isWorkspaceAdmin } = useStore();
  const approving = view === 'approve';
  const decisions = view === 'decisions';
  const heading = view === 'operations' ? 'Operator & housekeeping leave'
    : approving ? 'Leave Approve' : decisions ? 'Leave Approve/Reject Check' : 'Leave requests';
  const visibleFilters: readonly Filter[] = approving ? ['Pending'] : decisions ? ['All requests', 'Approved', 'Rejected'] : filters;
  const staff = new Map(employees.map(employee => [employee.id, employee]));
  const eligibleEmployees = employees.filter(employee => view !== 'operations' || isEmployeeOperator(employee) || employee.role.toLowerCase() === 'housekeeper');
  const eligibleIds = new Set(eligibleEmployees.map(employee => employee.id));
  const scopedLeaves = leaves.filter(leave => eligibleIds.has(leave.employeeId)
    && (!decisions || leave.status === 'Approved' || leave.status === 'Rejected'));
  const [filter, setFilter] = useState<Filter>(decisions ? 'All requests' : 'Pending');
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(requestId);
  const selected = scopedLeaves.find(leave => leave.id === selectedId);
  const selectedCertificate = selected?.certificate;
  const editing = scopedLeaves.find(leave => leave.id === editingId);
  const [rejecting, setRejecting] = useState<LeaveRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [reviewError, setReviewError] = useState('');
  const pending = scopedLeaves.filter(leave => leave.status === 'Pending').length;
  const approvedDays = scopedLeaves.filter(leave => leave.status === 'Approved' && leave.from.slice(0, 7) === DEMO_DATE.slice(0, 7)).reduce((sum, leave) => sum + leave.days, 0);
  const matching = scopedLeaves.filter(leave => {
    const employee = staff.get(leave.employeeId);
    return (filter === 'All requests' || leave.status === filter)
      && [employee?.staffNo, employee?.name, employee?.department, employee?.role, leave.employeeId, leave.type, leave.id, leave.reason]
        .join(' ').toLowerCase().includes(search.trim().toLowerCase());
  });
  const paging = usePagination(matching, `${view}|${filter}|${search}`, 5);
  const canRequest = !approving && !decisions && eligibleEmployees.some(employee =>
    leaveHandoverDirectory.some(person => person.isActive && person.id !== employee.id));
  const canReview = (leave: LeaveRequest) => !decisions && canManageUsers && canApproveRequests && leave.status === 'Pending'
    && (isWorkspaceAdmin || leave.employeeId !== currentUser?.employeeId);
  const canEdit = (leave: LeaveRequest) => !approving && !decisions && leave.status === 'Pending'
    && (canManageUsers || leave.employeeId === currentUser?.employeeId);

  function closeRequestForm() {
    setCreating(false);
    setEditingId(null);
  }

  function showSavedRequest() {
    closeRequestForm();
    setFilter('Pending');
    setSearch('');
    paging.setPage(1);
  }

  function reject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rejecting || !canReview(rejecting) || !rejectionReason.trim()) return;
    const problem = decideLeave(rejecting.id, 'Rejected', rejectionReason.trim());
    if (problem) return setReviewError(problem);
    setRejecting(null);
    setSelectedId(null);
    setRejectionReason('');
  }

  function openRejection(leave: LeaveRequest) {
    setSelectedId(null);
    setRejectionReason('');
    setRejecting(leave);
  }

  function approve(leave: LeaveRequest) {
    const problem = decideLeave(leave.id, 'Approved');
    if (problem) setReviewError(problem);
    else setSelectedId(null);
  }

  if (approving && (!canManageUsers || !canApproveRequests)) return <>
    <div className="page-heading"><h1 className="page-title">{heading}</h1></div>
    <section className="panel"><EmptyState title="Approval access required" description="An administrator with leave access can review requests." /></section>
  </>;
  return <>
    <div className="page-heading"><h1 className="page-title">{heading}</h1>{canRequest && <Button onClick={() => setCreating(true)}><Plus size={17} /> Request leave</Button>}</div>
    <div className="stat-grid">
      <div className="stat-card"><span className="stat-icon bg-orange-50 text-orange-600"><Clock3 size={20} /></span><span className="stat-label">Pending requests</span><strong className="stat-value">{pending}</strong></div>
      <div className="stat-card"><span className="stat-icon bg-green-50 text-green-700"><Check size={20} /></span><span className="stat-label">Approved requests</span><strong className="stat-value">{scopedLeaves.filter(leave => leave.status === 'Approved').length}</strong></div>
      <div className="stat-card"><span className="stat-icon bg-purple-50 text-purple-600"><CalendarDays size={20} /></span><span className="stat-label">Approved days in November</span><strong className="stat-value">{approvedDays}</strong></div>
    </div>
    <section className="panel min-w-0">
      <div className="panel-header"><h2 className="panel-title">{approving ? 'Pending requests' : decisions ? 'Reviewed requests' : 'Leave Request Listing'}</h2><span className="text-xs text-slate-500">{approving ? pending : scopedLeaves.length} total</span></div>
      <div className="toolbar flex-wrap"><div className="tabs" aria-label="Filter leave requests">{visibleFilters.map(item => <button key={item} className={`tab ${filter === item ? 'tab-active' : ''}`} aria-pressed={filter === item} onClick={() => setFilter(item)}>{decisions && item === 'All requests' ? 'All decisions' : item} <span className="ml-1.5 text-xs opacity-70">{item === 'All requests' ? scopedLeaves.length : scopedLeaves.filter(leave => leave.status === item).length}</span></button>)}</div><label className="relative min-w-48"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" aria-label="Search leave requests" placeholder="Search requests…" value={search} onChange={event => setSearch(event.target.value)} /></label></div>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Leave request results">
        <table className="data-table" aria-label="Leave Request Listing">
          <thead><tr>{requestColumns.map(label => <th key={label} scope="col">{label}</th>)}
            <th scope="col"><span className="sr-only">Actions</span></th>
          </tr></thead>
          <tbody>{paging.items.map((leave, index) => {
            const employee = staff.get(leave.employeeId);
            const certificate = leave.certificate;
            return <tr key={leave.id}>
              <td>{employee?.staffNo || leave.employeeId}</td>
              <td><div className="person-cell"><Avatar name={employee?.name ?? 'Employee'} index={index} small />
                <span className="person-name">{employee?.name ?? leave.employeeId}</span></div></td>
              <td>{employee?.role ?? 'Position unavailable'}</td>
              <td className="font-medium">{leave.type}</td>
              <td>{leave.shift || 'No scheduled shift'}</td>
              <td>{formatDate(leave.from, requestDateFormat)}</td>
              <td>{formatDate(leave.to, requestDateFormat)}</td>
              <td>{leave.period === 'Full day' ? 'Full' : 'Half'}</td>
              <td className="tabular-nums">{leave.days.toFixed(2)}</td>
              <td><span className="block min-w-40 max-w-72 whitespace-pre-wrap break-words">{leave.reason}</span></td>
              <td>{certificate ? <button type="button" className="text-button inline-flex items-center gap-2"
                aria-label={`Download certificate for ${leave.id}`} onClick={() => downloadLeaveCertificate(certificate)}>
                <Download size={15} aria-hidden="true" /> Download</button> : 'No attachment'}</td>
              <td>{leave.createdAt ? formatEmployeeCatalogDate(leave.createdAt) : 'Not recorded'}</td>
              <td>{leave.updatedAt ? formatEmployeeCatalogDate(leave.updatedAt) : 'Unchanged'}</td>
              <td><div className="flex items-center gap-1">
                <Badge tone={statusTone(leave.status)}>{leave.status}</Badge>
                {canEdit(leave) && <Button type="button" variant="ghost" size="sm" aria-label={`Edit ${leave.id}`} onClick={() => setEditingId(leave.id)}>Edit</Button>}
                <Button type="button" variant="ghost" size="icon" aria-label={`View ${leave.id}`} onClick={() => setSelectedId(leave.id)}><ArrowUpRight size={17} /></Button>
                {canReview(leave) && <>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Approve ${leave.id}`} title="Approve request"
                    onClick={() => approve(leave)}><Check size={17} className="text-green-700" /></Button>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Reject ${leave.id}`} title="Reject request"
                    onClick={() => openRejection(leave)}><X size={17} className="text-red-500" /></Button>
                </>}
              </div></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      {!matching.length && <EmptyState title="No requests found" description={search ? 'Try another search.' : `No ${filter === 'All requests' ? '' : filter.toLowerCase()} requests.`} />}
      <Pagination {...paging} />
    </section>

    {((creating && canRequest) || (editing && canEdit(editing))) && <Suspense fallback={<Modal open
      onOpenChange={open => { if (!open) closeRequestForm(); }} title={editing ? 'Edit leave request' : 'Request time off'} description="Loading the request form…">
      <p className="sr-only" role="status">Loading the request form…</p>
    </Modal>}>
      <LeaveRequestForm key={editing?.id ?? 'new'} existing={editing} eligibleEmployees={eligibleEmployees} onCancel={closeRequestForm} onSaved={showSavedRequest} />
    </Suspense>}
    <Modal open={Boolean(selected)} onOpenChange={open => { if (!open) setSelectedId(null); }} title="Leave request details" description={selected ? `${selected.id} · ${employees.find(employee => employee.id === selected.employeeId)?.name ?? selected.employeeId}` : ''}>
      {selected && <div className="modal-form">
        <div className="flex justify-between items-center"><h3 className="font-semibold">{selected.type}</h3><Badge tone={statusTone(selected.status)}>{selected.status}</Badge></div>
        <div className="form-grid">
          <div><span className="person-meta">Dates</span><p className="mt-1 text-sm">{formatDate(selected.from)} – {formatDate(selected.to)}</p></div>
          <div><span className="person-meta">Duration</span><p className="mt-1 text-sm">{selected.days} days · {selected.period}</p></div>
        </div>
        <div><span className="person-meta">Reason & handover notes</span><p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{selected.reason}</p></div>
        {selectedCertificate && <div>
          <span className="person-meta">Certify letter attachment</span>
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => downloadLeaveCertificate(selectedCertificate)}>
            <Download size={15} aria-hidden="true" /> Download certificate
          </Button>
        </div>}
        <LeaveHandover key={selected.id} request={selected} />
        <ConfiguredRequestApprovers workflow="Leave" employeeId={selected.employeeId} />
        {selected.note && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800"><strong>Review note</strong><p className="mt-1 whitespace-pre-wrap">{selected.note}</p></div>}
        {canReview(selected) && <>
          <div className="modal-actions">
            <Button variant="danger" onClick={() => openRejection(selected)}>Reject request</Button>
            <Button onClick={() => approve(selected)}><Check size={16} /> Approve request</Button>
          </div>
        </>}
      </div>}
    </Modal>
    <Modal open={!!rejecting && canReview(rejecting)} onOpenChange={open => { if (!open) setRejecting(null); }} title="Reject leave request" description="A rejection reason is required."><form className="modal-form" onSubmit={reject}><label className="field">Reason for rejection<textarea className="input min-h-24" required maxLength={1000} autoFocus value={rejectionReason} onChange={event => setRejectionReason(event.target.value)} placeholder="Reason" /></label><div className="modal-actions"><Button type="button" variant="outline" onClick={() => setRejecting(null)}>Cancel</Button><Button type="submit" variant="danger" disabled={!rejectionReason.trim()}>Reject request</Button></div></form></Modal>
    <LeaveRequestAlert error={reviewError} onClose={() => setReviewError('')} title="Unable to review leave request" />
  </>;
}
