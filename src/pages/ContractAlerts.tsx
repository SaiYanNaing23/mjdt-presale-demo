import { useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import { Badge, EmptyState, Modal } from '../components/ui';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { contractAlertStatuses, formatDate, type ContractAlert, type ContractAlertStatus } from '../data';
import { contractAlertDate, isContractReviewDue } from '../contractPolicy';
import { downloadCsv } from '../lib/utils';
import { employeeProfilePath } from '../navigation';
import { useStore } from '../store';
import { currentMovementDate } from '../staffMovement';
import { ProfileEditor, ProfileFields, ProfileRemoveDialog, profileSecondaryButton, type ProfileFormField } from './EmployeeProfileEditor';

type ContractAction = { kind: 'add' } | { kind: 'view' | 'edit' | 'review' | 'remove'; id: string };

const columns = ['Staff no.', 'Employee', 'Department', 'Start date', 'Expiry date', 'Alert date', 'Status'];
const statusTone = { 'Due for review': 'orange', Accepted: 'green', Extended: 'purple' } as const;
const statusOptions = contractAlertStatuses.map(value => ({ value, label: value }));

export function ContractAlertsPage({ targetEmployeeId = null }: { targetEmployeeId?: string | null }) {
  const { employees, contractAlerts, saveContractAlert, removeContractAlert, canManageUsers, toast } = useStore();
  const employeesById = new Map(employees.map(employee => [employee.id, employee]));
  const scopedEmployee = targetEmployeeId === null ? undefined : employeesById.get(targetEmployeeId);
  const scopedAlerts = targetEmployeeId === null ? contractAlerts : contractAlerts.filter(record => record.employeeId === targetEmployeeId);
  const employeeContract = scopedEmployee ? scopedAlerts[0] : undefined;
  const canAdd = canManageUsers && !employeeContract;
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [reviewOnly, setReviewOnly] = useState('');
  const [action, setAction] = useState<ContractAction | null>(() => {
    if (employeeContract) return { kind: 'view', id: employeeContract.id };
    return scopedEmployee && canAdd ? { kind: 'add' } : null;
  });
  const [reviewError, setReviewError] = useState('');
  const employeeName = (employeeId: string) => employeesById.get(employeeId)?.name ?? 'Employee unavailable';
  const departmentName = (employeeId: string) => employeesById.get(employeeId)?.department ?? 'Not recorded';
  const search = query.trim().toLowerCase();
  const today = currentMovementDate();
  const rows = scopedAlerts.map(record => ({
    record,
    ready: isContractReviewDue(record, today),
    values: [employeesById.get(record.employeeId)?.staffNo || record.employeeId, employeeName(record.employeeId),
      departmentName(record.employeeId), record.starts ?? '', record.expires, contractAlertDate(record.expires), record.status],
  }));
  const filtered = rows.filter(({ record, values, ready }) =>
    (!statusFilter || record.status === statusFilter) && (!reviewOnly || ready) && values.join(' ').toLowerCase().includes(search)
  );
  const paging = usePagination(filtered, `${query}:${statusFilter}:${reviewOnly}`);
  const selected = action && 'id' in action ? scopedAlerts.find(record => record.id === action.id) : undefined;
  const adding = action?.kind === 'add' && canAdd;
  const reviewRecord = action?.kind === 'review' ? selected : undefined;
  const fields: readonly ProfileFormField[] = [
    ...(!scopedEmployee ? [{ name: 'employeeId', label: 'Employee', required: true, searchable: true, options: [
      { value: '', label: 'Select an employee' },
      ...employees.map(employee => ({ value: employee.id, label: `${employee.name} · ${employee.staffNo || employee.id}` })),
    ] }] : []),
    { name: 'starts', label: 'Start date', type: 'date', required: adding || Boolean(selected?.starts) },
    { name: 'expires', label: 'Expiry date', type: 'date', required: true },
    { name: 'status', label: 'Status', required: true, searchable: true, options: statusOptions },
  ];

  function closeAction(open: boolean) {
    if (!open) {
      setAction(null);
      setReviewError('');
    }
  }

  function save({ employeeId, starts, expires, status }: Record<string, string>) {
    const error = saveContractAlert({ employeeId: scopedEmployee?.id ?? employeeId, starts, expires, status: status as ContractAlertStatus }, selected?.id);
    if (!error) {
      if (adding) {
        setQuery('');
        setStatusFilter('');
        setReviewOnly('');
        paging.setPage(1);
      }
      toast('Contract alert saved.');
    }
    return error;
  }

  function remove() {
    if (!selected) return 'Contract alert could not be found.';
    const error = removeContractAlert(selected.id);
    if (!error) toast('Contract alert removed.');
    return error;
  }

  function saveDecision(record: ContractAlert, status: 'Accepted' | 'Extended', expires: string) {
    if (status === 'Extended' && expires <= record.expires) {
      setReviewError('Select a date after the current expiry date.');
      return;
    }
    const error = saveContractAlert({ employeeId: record.employeeId, starts: record.starts, expires, status }, record.id);
    if (error) {
      setReviewError(error);
      return;
    }
    closeAction(false);
    toast(`Contract ${status.toLowerCase()}.`);
  }

  function exportAlerts() {
    downloadCsv('contracts.csv', [columns, ...filtered.map(({ values }) => values)]);
    toast('Contract alerts exported.');
  }

  if (targetEmployeeId !== null && !scopedEmployee) return <section className="panel p-5">
    <EmptyState title="Employee unavailable" description="Choose an employee from the contract alerts list." />
    <Button asChild variant="outline"><a href="#/employees/contracts">All contract alerts</a></Button>
  </section>;

  return <>
    {scopedEmployee && <a className="mb-3 inline-block rounded-sm text-sm font-semibold text-brand underline-offset-4 hover:underline"
      href={`#/${employeeProfilePath(scopedEmployee.id)}`}>Back to staff profile</a>}
    <div className="page-heading">
      <div><h1 className="page-title">Contract alerts</h1>{scopedEmployee && <p className="mt-1 text-sm text-muted">{scopedEmployee.name}</p>}</div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className={profileSecondaryButton} onClick={exportAlerts}>
          <Download aria-hidden="true" />Export
        </Button>
        {canAdd && <Button type="button" className="focus-visible:ring-sidebar-ring" onClick={() => setAction({ kind: 'add' })}>
          <Plus aria-hidden="true" />Add contract alert
        </Button>}
      </div>
    </div>
    <section className="panel" aria-label="Contract alerts">
      {!scopedEmployee && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3 sm:px-5">
        <label className="register-search">
          <Search size={16} aria-hidden="true" />
          <Input aria-label="Search contract alerts" placeholder="Search contracts…" value={query} onChange={event => setQuery(event.target.value)}
            className="border-line bg-surface pl-9 text-sm focus-visible:ring-sidebar-ring" />
        </label>
        <SearchableComboboxField id="contract-alert-status" label="Filter contract alerts by status" className="w-full sm:w-48"
          value={statusFilter} onValueChange={setStatusFilter} options={[{ value: '', label: 'All statuses' }, ...statusOptions]} />
        <SearchableComboboxField id="contract-alert-window" label="Alert window" className="w-full sm:w-48" value={reviewOnly} onValueChange={setReviewOnly}
          options={[{ value: '', label: 'All contracts' }, { value: 'due', label: 'Review now' }]} />
      </div>}
      <div className="table-wrap"><table className="data-table" aria-label="Contract alert records">
        <thead><tr>{columns.map(column => <th key={column}>{column}</th>)}<th>Action</th></tr></thead>
        <tbody>{paging.items.map(({ record, ready, values: [staffNo, name, department, starts, expires, alert, status] }) => <tr key={record.id}>
          <td>{staffNo}</td>
          <td><Button type="button" variant="link" className="h-auto p-0 text-left text-xs font-bold text-brand focus-visible:ring-sidebar-ring"
            aria-label={`View contract alert: ${name}`} onClick={() => setAction({ kind: 'view', id: record.id })}>{name}</Button></td>
          <td>{department}</td>
          <td>{starts || 'Not recorded'}</td>
          <td>{expires}</td>
          <td>{alert || 'Not recorded'}</td>
          <td><Badge tone={statusTone[record.status]}>{status}</Badge>{ready && <p className="mt-1 text-xs text-ink/70">Alert active</p>}</td>
          <td>{canManageUsers && record.status === 'Due for review' && <Button type="button" variant="outline" size="sm" className={profileSecondaryButton}
            onClick={() => setAction({ kind: 'review', id: record.id })}>Review</Button>}</td>
        </tr>)}</tbody>
      </table></div>
      {!filtered.length && <EmptyState title="No contract alerts found"
        description={scopedAlerts.length ? 'Try another search or status.' : 'Add a contract alert to track an upcoming expiry.'} />}
      <Pagination {...paging} />
    </section>
    <Modal open={action?.kind === 'view' && !!selected} onOpenChange={closeAction} title="Contract alert details"
      description={selected ? `${employeeName(selected.employeeId)} · ${selected.employeeId}` : 'Contract expiry and review status'}>
      {selected && <div className="space-y-5">
        <ProfileFields fields={{
          Department: departmentName(selected.employeeId),
          'Start date': selected.starts || 'Not recorded',
          'Alert date': contractAlertDate(selected.expires) || 'Not recorded',
          'Expiry date': formatDate(selected.expires, { day: 'numeric', month: 'short', year: 'numeric' }),
          Status: <Badge tone={statusTone[selected.status]}>{selected.status}</Badge>,
        }} />
        <div className="modal-actions flex-wrap">
          <Button type="button" variant="outline" className={profileSecondaryButton} onClick={() => closeAction(false)}>Close</Button>
          {canManageUsers && selected.status === 'Due for review' && <Button type="button" variant="outline" className={profileSecondaryButton}
            onClick={() => setAction({ kind: 'review', id: selected.id })}>Review</Button>}
          {canManageUsers && <><Button type="button" variant="outline" className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100 focus-visible:ring-sidebar-ring"
            onClick={() => setAction({ kind: 'remove', id: selected.id })}>Remove contract alert</Button>
          <Button type="button" className="focus-visible:ring-sidebar-ring" onClick={() => setAction({ kind: 'edit', id: selected.id })}>Edit contract alert</Button></>}
        </div>
      </div>}
    </Modal>
    <ProfileEditor open={adding || (canManageUsers && action?.kind === 'edit' && !!selected)} onOpenChange={closeAction}
      title={adding ? 'Add contract alert' : 'Edit contract alert'}
      description={scopedEmployee?.name ?? (selected ? employeeName(selected.employeeId) : 'Track an employee contract expiry.')}
      fields={fields} values={selected ?? { status: 'Due for review' }} saveLabel="Save contract alert" onSave={save} />
    <ProfileRemoveDialog open={action?.kind === 'remove' && !!selected} onOpenChange={closeAction} title="Remove contract alert"
      description={selected ? `Remove the contract alert for ${employeeName(selected.employeeId)}?` : 'Remove this contract alert?'}
      removeLabel="Remove contract alert" onRemove={remove} />
    <Modal open={!!reviewRecord} onOpenChange={closeAction} title="Review contract"
      description={reviewRecord ? `${employeeName(reviewRecord.employeeId)} · Expires ${reviewRecord.expires}` : 'Review the contract expiry.'}>
      {reviewRecord && <form className="space-y-5" onSubmit={event => {
        event.preventDefault();
        const expires = String(new FormData(event.currentTarget).get('expires') ?? '');
        saveDecision(reviewRecord, 'Extended', expires);
      }}>
        <DatePicker label="New expiry date" name="expires" required onValueChange={() => setReviewError('')}
          min={new Date(Date.parse(reviewRecord.expires) + 86400000).toISOString().slice(0, 10)} />
        {reviewError && <p className="text-sm text-red-700" role="alert">{reviewError}</p>}
        <div className="modal-actions flex-wrap">
          <Button type="button" variant="outline" className={profileSecondaryButton}
            onClick={() => saveDecision(reviewRecord, 'Accepted', reviewRecord.expires)}>Accept current expiry</Button>
          <Button type="submit" className="focus-visible:ring-sidebar-ring">Extend contract</Button>
        </div>
      </form>}
    </Modal>
  </>;
}
