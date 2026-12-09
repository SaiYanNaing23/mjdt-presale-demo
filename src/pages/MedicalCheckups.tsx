import { useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import { Badge, EmptyState, Modal } from '../components/ui';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { formatDate, medicalCheckupStatuses, type MedicalCheckup, type MedicalCheckupStatus } from '../data';
import { formatEmployeeRecordDate, readEmployeeRecordDate } from '../lib/employee-record-date';
import { sortByStaffNumber } from '../lib/staff-order';
import { downloadCsv } from '../lib/utils';
import { useStore } from '../store';
import { canAccessWorkspacePath } from '../navigation';
import { ProfileEditor, ProfileFields, ProfileRemoveDialog, profileSecondaryButton, type ProfileFormField } from './EmployeeProfileEditor';
import { MedicalReview } from './MedicalReview';

type CheckupAction = { kind: 'add' } | { kind: 'view' | 'edit' | 'remove'; id: string };

const columns = ['Staff no.', 'Employee', 'Position', 'Checkup', 'Appointment', 'Status', 'Remark', 'Created date', 'Updated date'];
const appointmentFormat = { day: 'numeric', month: 'short', year: 'numeric' } as const;

export function MedicalCheckupsPage() {
  const { employees, medicalCheckups, saveMedicalCheckup, removeMedicalCheckup, canManageUsers, isWorkspaceAdmin, currentRole, currentUser, toast } = useStore();
  const medicalRecruitmentPath = 'recruitment/medical-checks';
  const canViewMedicalRecruitment = canAccessWorkspacePath(medicalRecruitmentPath, currentRole, isWorkspaceAdmin, currentUser?.employeeId);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [action, setAction] = useState<CheckupAction | null>(null);
  const [editorStaffId, setEditorStaffId] = useState('');
  const employeesById = new Map(employees.map(employee => [employee.id, employee]));
  const employeeName = (employeeId: string) => employeesById.get(employeeId)?.name ?? 'Employee unavailable';
  const staffNo = (employeeId: string) => employeesById.get(employeeId)?.staffNo || employeeId;
  const position = (employeeId: string) => employeesById.get(employeeId)?.role ?? 'Not assigned';
  const search = query.trim().toLowerCase();
  const filtered = medicalCheckups.filter(record => (!statusFilter || record.status === statusFilter) && [
    record.employeeId, staffNo(record.employeeId), employeeName(record.employeeId), position(record.employeeId), record.checkup,
    record.appointment, formatDate(record.appointment, appointmentFormat), record.status, record.remark,
  ].join(' ').toLowerCase().includes(search));
  const paging = usePagination(filtered, `${query}:${statusFilter}`);
  const selected = action && 'id' in action ? medicalCheckups.find(record => record.id === action.id) : undefined;
  const adding = action?.kind === 'add';
  const fields: readonly ProfileFormField[] = [
    { name: 'employeeId', label: 'Employee', required: true, searchable: true, onInputChange: setEditorStaffId,
      options: sortByStaffNumber(employees).map(employee => ({ value: employee.id, label: `${employee.name} · ${staffNo(employee.id)}` })) },
    { name: 'position', label: 'Position', renderControl: () => editorStaffId
      ? <ProfileFields fields={{ Position: position(editorStaffId) }} /> : null },
    { name: 'checkup', label: 'Checkup type', required: true, maxLength: 120 },
    { name: 'appointment', label: 'Appointment date', type: 'date', required: true },
    { name: 'status', label: 'Status', required: true, options: medicalCheckupStatuses.map(value => ({ value, label: value })) },
    { name: 'remark', label: 'Remark', maxLength: 500 },
  ];

  function closeAction(open: boolean) {
    if (!open) setAction(null);
  }

  function edit(record?: MedicalCheckup) {
    setEditorStaffId(record?.employeeId ?? '');
    setAction(record ? { kind: 'edit', id: record.id } : { kind: 'add' });
  }

  function save({ employeeId, checkup, appointment, status, remark }: Record<string, string>) {
    const error = saveMedicalCheckup({ employeeId, checkup, appointment, status: status as MedicalCheckupStatus, remark }, selected?.id);
    if (!error) {
      if (adding) {
        setQuery('');
        setStatusFilter('');
        paging.setPage(1);
      }
      toast('Checkup saved.');
    }
    return error;
  }

  function remove() {
    if (!selected) return 'Checkup could not be found.';
    const error = removeMedicalCheckup(selected.id);
    if (!error) toast('Checkup removed.');
    return error;
  }

  function exportCheckups() {
    downloadCsv('medical.csv', [columns, ...filtered.map(record => [
      staffNo(record.employeeId), employeeName(record.employeeId), position(record.employeeId), record.checkup,
      formatDate(record.appointment), record.status, record.remark ?? '',
      readEmployeeRecordDate(record.createdAt) ?? '', readEmployeeRecordDate(record.updatedAt) ?? '',
    ])]);
    toast('Medical checkups exported.');
  }

  return <>
    <div className="page-heading">
      <h1 className="page-title">Medical checkups</h1>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className={profileSecondaryButton} onClick={exportCheckups}><Download aria-hidden="true" />Export</Button>
        {canViewMedicalRecruitment && <Button asChild variant="outline"><a href={`#/${medicalRecruitmentPath}`}>Pre-employment medical</a></Button>}
        {canManageUsers && <><MedicalReview /><Button type="button" className="focus-visible:ring-sidebar-ring"
          onClick={() => edit()}><Plus aria-hidden="true" />Add checkup</Button></>}
      </div>
    </div>
    <section className="panel" aria-label="Medical checkups">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3 sm:px-5">
        <label className="register-search">
          <Search size={16} aria-hidden="true" />
          <Input aria-label="Search medical checkups" placeholder="Search checkups…" value={query} onChange={event => setQuery(event.target.value)}
            className="border-line bg-surface pl-9 text-sm focus-visible:ring-sidebar-ring" />
        </label>
        <select className="select w-full sm:w-40" aria-label="Filter checkups by status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
          <option value="">All statuses</option>
          {medicalCheckupStatuses.map(status => <option key={status}>{status}</option>)}
        </select>
      </div>
      <div className="table-wrap" role="region" aria-label="Medical checkups table" tabIndex={0}><table className="data-table" aria-label="Medical checkup records">
        <thead><tr>{columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
        <tbody>{paging.items.map(record => <tr key={record.id}>
          <td>{staffNo(record.employeeId)}</td>
          <td className="font-semibold">{employeeName(record.employeeId)}</td>
          <td>{position(record.employeeId)}</td>
          <td><Button type="button" variant="link" className="h-auto p-0 text-left text-xs font-bold text-brand focus-visible:ring-sidebar-ring"
            aria-label={`View checkup: ${record.checkup} for ${employeeName(record.employeeId)}`} onClick={() => setAction({ kind: 'view', id: record.id })}>
            <span className="max-w-56 whitespace-normal break-words">{record.checkup}</span>
          </Button></td>
          <td>{formatDate(record.appointment, appointmentFormat)}</td>
          <td><Badge tone={record.status === 'Completed' ? 'green' : 'gray'}>{record.status}</Badge></td>
          <td><span className="inline-block max-w-64 whitespace-normal break-words">{record.remark || 'No remark'}</span></td>
          <td>{formatEmployeeRecordDate(record.createdAt, 'Not recorded')}</td>
          <td>{formatEmployeeRecordDate(record.updatedAt, 'Not yet updated')}</td>
        </tr>)}</tbody>
      </table></div>
      {!filtered.length && <EmptyState title="No checkups found" description="Try another search or status." />}
      <Pagination {...paging} />
    </section>
    <Modal open={action?.kind === 'view' && !!selected} onOpenChange={closeAction} title="Checkup details"
      description={selected ? `${employeeName(selected.employeeId)} · ${staffNo(selected.employeeId)}` : 'Medical checkup'}>
      {selected && <div className="space-y-5">
        <ProfileFields fields={{
          Position: position(selected.employeeId),
          'Checkup type': selected.checkup,
          'Appointment date': formatDate(selected.appointment, appointmentFormat),
          Status: <Badge tone={selected.status === 'Completed' ? 'green' : 'gray'}>{selected.status}</Badge>,
          Remark: selected.remark || 'No remark',
        }} />
        <div className="modal-actions flex-wrap">
          <Button type="button" variant="outline" className={profileSecondaryButton} onClick={() => setAction(null)}>Close</Button>
          {canManageUsers && <><Button type="button" variant="outline" className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100 focus-visible:ring-sidebar-ring"
            onClick={() => setAction({ kind: 'remove', id: selected.id })}>Remove checkup</Button>
          <Button type="button" className="focus-visible:ring-sidebar-ring" onClick={() => edit(selected)}>Edit checkup</Button></>}
        </div>
      </div>}
    </Modal>
    <ProfileEditor open={adding || (action?.kind === 'edit' && !!selected)} onOpenChange={closeAction}
      title={adding ? 'Add checkup' : 'Edit checkup'} description={selected ? employeeName(selected.employeeId) : 'Schedule an employee checkup.'}
      fields={fields} values={selected ?? { status: 'Scheduled' }} saveLabel="Save checkup" onSave={save} />
    <ProfileRemoveDialog open={action?.kind === 'remove' && !!selected} onOpenChange={closeAction} title="Remove checkup"
      description={selected ? `Remove ${selected.checkup} for ${employeeName(selected.employeeId)}?` : 'Remove this checkup?'}
      removeLabel="Remove checkup" onRemove={remove} />
  </>;
}
