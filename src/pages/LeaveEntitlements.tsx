import { useId, useState } from 'react';
import { Plus } from 'lucide-react';
import type { LeaveEntitlement } from '../attendanceSetup';
import { Pagination, usePagination } from '../components/pagination';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Button, EmptyState, Modal } from '../components/ui';
import { Checkbox } from '../components/ui/checkbox';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { type Employee, type LeaveTypePolicy } from '../data';
import { getEmploymentStatus } from '../leavePolicy';
import { formatEmployeeCatalogDate } from '../lib/employee-record-date';
import { sortByStaffNumber } from '../lib/staff-order';
import { useStore } from '../store';
import { ProfileFields, ProfileRemoveDialog } from './EmployeeProfileEditor';

const columns = [
  { value: 'staffNo', label: 'Staff No', date: false },
  { value: 'staffName', label: 'Staff Name', date: false },
  { value: 'department', label: 'Department', date: false },
  { value: 'position', label: 'Position', date: false },
  { value: 'leaveType', label: 'Leave Type', date: false },
  { value: 'startDate', label: 'Entitle Start Date', date: true },
  { value: 'endDate', label: 'Entitle End Date', date: true },
  { value: 'createdAt', label: 'Created Date', date: true },
  { value: 'updatedAt', label: 'Updated Date', date: true },
] as const;

type EntitlementFilter = { field: typeof columns[number]['value']; query: string; match: 'full' | 'contains' };
const emptyFilter: EntitlementFilter = { field: 'staffNo', query: '', match: 'full' };
const formatDay = (value: string) => value.split('-').reverse().join('/');
const leaveTypeLabel = (type: LeaveTypePolicy) => type.setup?.description || type.name;

function defaultDays(type?: LeaveTypePolicy, employee?: Employee) {
  const configured = type?.setup?.entitlementDays;
  const days = configured === undefined && employee ? type?.annualDays[getEmploymentStatus(employee)] : configured;
  return days == null ? '' : String(days);
}

function EntitlementEditor({ record, onClose }: { record?: LeaveEntitlement; onClose: () => void }) {
  const { employees, leaveTypes, saveLeaveEntitlement, toast } = useStore();
  const [employeeId, setEmployeeId] = useState(record?.employeeId ?? '');
  const [leaveTypeId, setLeaveTypeId] = useState(record?.leaveTypeId ?? '');
  const [days, setDays] = useState(record?.entitlementDays == null ? '' : String(record.entitlementDays));
  const [startDate, setStartDate] = useState(record?.startDate ?? '');
  const [endDate, setEndDate] = useState(record?.endDate ?? '');
  const [error, setError] = useState('');
  const id = useId();
  const employee = employees.find(person => person.id === employeeId);
  const leaveType = leaveTypes.find(type => type.id === leaveTypeId);

  return <Modal open onOpenChange={open => { if (!open) onClose(); }} title={record ? 'Edit leave entitlement' : 'Add leave entitlement'}
    description="Set the employee’s entitlement days and dates.">
    <form className="modal-form" onChange={() => setError('')} onSubmit={event => {
      event.preventDefault();
      const result = saveLeaveEntitlement({ employeeId, leaveTypeId, startDate, endDate,
        entitlementDays: days.trim() ? Number(days) : undefined }, record?.id);
      if (result) return setError(result);
      toast(record ? 'Leave entitlement updated.' : 'Leave entitlement saved.');
      onClose();
    }}>
      {!record && <SearchableComboboxField id={`${id}-staff`} label="Staff No" value={employeeId} required
        options={sortByStaffNumber(employees).map(person => ({ value: person.id, label: `${person.name} · ${person.staffNo || person.id}` }))}
        onValueChange={value => {
          setEmployeeId(value);
          setDays(defaultDays(leaveType, employees.find(person => person.id === value)));
          setError('');
        }} />}
      {employee && <ProfileFields fields={{
        ...(record ? { 'Staff No': employee.staffNo || employee.id } : {}),
        'Staff Name': employee.name, Department: employee.department, Position: employee.role,
      }} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <SearchableComboboxField id={`${id}-type`} label="Leave Type" value={leaveTypeId} required
          options={leaveTypes.map(type => ({ value: type.id, label: leaveTypeLabel(type) }))}
          onValueChange={value => {
            setLeaveTypeId(value);
            setDays(defaultDays(leaveTypes.find(type => type.id === value), employee));
            setError('');
          }} />
        <label className="field min-w-0">Entitle Day(s)
          <Input type="number" min="0" step="any" value={days} onChange={event => setDays(event.currentTarget.value)} />
        </label>
        <DatePicker label="Entitle Start Date" value={startDate} required onValueChange={value => { setStartDate(value); setError(''); }} />
        <DatePicker label="Entitle End Date" value={endDate} min={startDate || undefined} required
          onValueChange={value => { setEndDate(value); setError(''); }} />
      </div>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <div className="modal-actions">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit">{record ? 'Update entitlement' : 'Save entitlement'}</Button>
      </div>
    </form>
  </Modal>;
}

export function LeaveEntitlementsPage() {
  const { employees, leaveTypes, attendanceSetup, canManageUsers, removeLeaveEntitlements, toast } = useStore();
  const [filterOpen, setFilterOpen] = useState(false);
  const [draft, setDraft] = useState<EntitlementFilter>(emptyFilter);
  const [applied, setApplied] = useState<EntitlementFilter>(emptyFilter);
  const [editing, setEditing] = useState<LeaveEntitlement | 'new' | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [removing, setRemoving] = useState(false);
  const id = useId();
  const employeeById = new Map(employees.map(employee => [employee.id, employee]));
  const typeById = new Map(leaveTypes.map(type => [type.id, leaveTypeLabel(type)]));
  const query = applied.query.trim().toLowerCase();
  const rows = attendanceSetup.leaveEntitlements.flatMap(record => {
    const person = employeeById.get(record.employeeId);
    if (!person) return [];
    const cells = {
      staffNo: person.staffNo || person.id, staffName: person.name, department: person.department, position: person.role,
      leaveType: typeById.get(record.leaveTypeId) ?? 'Leave type unavailable',
      startDate: formatDay(record.startDate), endDate: formatDay(record.endDate),
      createdAt: formatEmployeeCatalogDate(record.createdAt), updatedAt: record.updatedAt ? formatEmployeeCatalogDate(record.updatedAt) : 'Unchanged',
    };
    let value = cells[applied.field].toLowerCase();
    if (applied.field === 'createdAt' || applied.field === 'updatedAt') value = value.slice(0, 10);
    const matches = !query || (applied.match === 'full' ? value === query : value.includes(query));
    return matches ? [{ record, cells }] : [];
  });
  const paging = usePagination(rows, JSON.stringify(applied), 10);
  const pageIds = paging.items.map(({ record }) => record.id);
  const checkedOnPage = pageIds.filter(recordId => selectedIds.includes(recordId)).length;
  const draftColumn = columns.find(column => column.value === draft.field) ?? columns[0];
  const sampleDate = attendanceSetup.leaveEntitlements.find(record =>
    ['LE-1001', 'LE-1002', 'LE-1003'].includes(record.id) && employeeById.has(record.employeeId))?.startDate;

  function applyFilter(criteria: EntitlementFilter) {
    setApplied(criteria);
    setSelectedIds([]);
    paging.setPage(1);
  }

  function toggleSelection(ids: string[], checked: boolean) {
    setSelectedIds(current => checked ? [...new Set([...current, ...ids])] : current.filter(recordId => !ids.includes(recordId)));
  }

  return <>
    <div className="page-heading flex-wrap">
      <h1 className="page-title">Leave Balance Listing</h1>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline"><a href="#/leave/reports?report=leave-balance">Leave balances</a></Button>
        {canManageUsers && <Button type="button" disabled={!employees.length || !leaveTypes.length} onClick={() => setEditing('new')}>
          <Plus size={16} aria-hidden="true" /> Add entitlement
        </Button>}
      </div>
    </div>
    <section className="panel" aria-label="Leave entitlements">
      <div className="toolbar flex-wrap justify-between">
        <Button type="button" variant="outline" aria-expanded={filterOpen} aria-controls={`${id}-filters`}
          onClick={() => setFilterOpen(current => !current)}>Filter</Button>
        {canManageUsers && selectedIds.length > 0 && <Button type="button" variant="danger" onClick={() => setRemoving(true)}>
          Delete selected ({selectedIds.length})
        </Button>}
      </div>
      {filterOpen && sampleDate && <div className="px-4 py-2 sm:px-6">
        <DemoFilterHint onApply={() => setDraft({ field: 'startDate', query: sampleDate, match: 'full' })}>
          Entitlements starting {formatDay(sampleDate)}
        </DemoFilterHint>
      </div>}
      <form hidden={!filterOpen} id={`${id}-filters`} className={filterOpen ? 'toolbar flex-wrap items-end' : 'hidden'} aria-label="Filter leave entitlements"
        onSubmit={event => {
          event.preventDefault();
          applyFilter(draftColumn.date ? { ...draft, query: formatDay(draft.query), match: 'full' } : draft);
        }}>
        <SearchableComboboxField id={`${id}-field`} label="Filter by" className="w-full sm:w-52" options={columns} value={draft.field}
          onValueChange={value => {
            const field = columns.find(column => column.value === value);
            if (field) setDraft(current => ({ ...current, field: field.value, query: '' }));
          }} />
        {draftColumn.date ? <DatePicker label={draftColumn.label} className="w-full sm:w-48" value={draft.query}
          onValueChange={query => setDraft(current => ({ ...current, query }))} />
          : <>
            <SearchableComboboxField id={`${id}-match`} label="Match" className="w-full sm:w-36" value={draft.match}
              options={[{ value: 'full', label: 'Full Text' }, { value: 'contains', label: 'Contains' }]}
              onValueChange={value => setDraft(current => ({ ...current, match: value === 'contains' ? 'contains' : 'full' }))} />
            <label className="field w-full sm:w-52">Search text
              <Input type="search" value={draft.query} onChange={event => {
                const query = event.currentTarget.value;
                setDraft(current => ({ ...current, query }));
              }} />
            </label>
          </>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">Search</Button>
          <Button type="button" variant="outline" onClick={() => { setDraft(emptyFilter); applyFilter(emptyFilter); }}>Clear</Button>
        </div>
      </form>
      {paging.total ? <div className="table-wrap"><table className="data-table" aria-label="Leave Balance Listing">
        <thead><tr>
          {canManageUsers && <th scope="col"><Checkbox aria-label="Select all entitlements on this page"
            checked={checkedOnPage === pageIds.length ? true : checkedOnPage > 0 ? 'indeterminate' : false}
            onCheckedChange={checked => toggleSelection(pageIds, checked === true)} /></th>}
          {columns.map(column => <th key={column.value} scope="col">{column.label}</th>)}
          {canManageUsers && <th scope="col"><span className="sr-only">Actions</span></th>}
        </tr></thead>
        <tbody>{paging.items.map(({ record, cells }) => <tr key={record.id}>
          {canManageUsers && <td><Checkbox aria-label={`Select ${cells.leaveType} entitlement for ${cells.staffName}`}
            checked={selectedIds.includes(record.id)} onCheckedChange={checked => toggleSelection([record.id], checked === true)} /></td>}
          {columns.map(column => <td key={column.value}>{cells[column.value]}</td>)}
          {canManageUsers && <td><Button type="button" variant="ghost" size="sm"
            aria-label={`Edit ${cells.leaveType} entitlement for ${cells.staffName}`} onClick={() => setEditing(record)}>Edit</Button></td>}
        </tr>)}</tbody>
      </table></div> : <EmptyState title="No leave entitlements found"
        description={query ? 'Try another filter.' : 'Saved entitlement dates appear here.'} />}
      <Pagination {...paging} />
    </section>
    {editing && <EntitlementEditor record={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    {removing && <ProfileRemoveDialog open onOpenChange={setRemoving} title="Delete leave entitlements"
      description={`Delete ${selectedIds.length} selected ${selectedIds.length === 1 ? 'entitlement' : 'entitlements'}?`} removeLabel="Delete entitlements"
      onRemove={() => {
        const result = removeLeaveEntitlements(selectedIds);
        if (!result) {
          setSelectedIds([]);
          toast('Leave entitlements deleted.');
        }
        return result;
      }} />}
  </>;
}
