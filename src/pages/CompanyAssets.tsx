import { useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Badge, EmptyState, Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { demoEmployeeProgramRoster, employeeAssets, formatDate, isCalendarDate, type EmployeeAsset } from '../data';
import { formatEmployeeRecordDate, readEmployeeRecordDate } from '../lib/employee-record-date';
import { downloadCsv } from '../lib/utils';
import { useStore } from '../store';
import { currentMovementDate } from '../staffMovement';
import { ProfileEditor, ProfileFields, ProfileRemoveDialog, profileSecondaryButton, type ProfileFormField } from './EmployeeProfileEditor';
import { assetFields } from './EmployeeProfileLists';

type AssetAction = { kind: 'add' } | { kind: 'view' | 'edit' | 'return' | 'remove'; employeeId: string; assetId: string };

const columns = ['Staff no.', 'Employee', 'Asset', 'Asset tag', 'Issued', 'Returned', 'Status', 'Created date', 'Updated date'];
const issuedDateFormat = { day: 'numeric', month: 'short', year: 'numeric' } as const;

function issuedDate(issued: string) {
  return issued ? formatDate(issued, issuedDateFormat) : 'Not recorded';
}

export function CompanyAssetsPage() {
  const { employees, employeeCodeRecords, updateEmployeeProfile, canManageUsers, toast } = useStore();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [action, setAction] = useState<AssetAction | null>(null);
  const roster = demoEmployeeProgramRoster(employees);
  const rosterIds = new Set(roster.map(employee => employee.id));
  const orderedEmployees = [...roster, ...employees.filter(employee => !rosterIds.has(employee.id))];
  const assignments = orderedEmployees.flatMap(employee => employeeAssets(employee).map(record => ({ employee, record })));
  const search = query.trim().toLowerCase();
  const filtered = assignments.filter(({ employee, record }) => (!status || status === (record.returned ? 'Returned' : 'Active')) && [
    employee.id, employee.staffNo, employee.name, record.asset, record.assetTag, record.issued, issuedDate(record.issued),
  ].join(' ').toLowerCase().includes(search));
  const paging = usePagination(filtered, `${query}:${status}`);
  const selected = action && 'assetId' in action ? assignments.find(({ employee, record }) => (
    employee.id === action.employeeId && record.id === action.assetId
  )) : undefined;
  const adding = action?.kind === 'add';
  const propertyTypes = employeeCodeRecords['property-type'];
  const fields = assetFields(propertyTypes);
  const employeeField: ProfileFormField = {
    name: 'employeeId', label: 'Employee', required: true, options: [
      { value: '', label: 'Select an employee' },
      ...employees.map(employee => ({ value: employee.id, label: `${employee.name} · ${employee.id}` })),
    ],
  };

  function closeAction(open: boolean) {
    if (!open) setAction(null);
  }

  function save({ employeeId, asset, assetTag, issued, returned, propertyTypeId }: Record<string, string>) {
    if (!adding && !selected) return 'Asset could not be found.';
    const record: EmployeeAsset = { id: selected?.record.id ?? crypto.randomUUID(), asset, assetTag, issued, returned: returned || undefined,
      propertyTypeId: propertyTypeId || undefined };
    const error = updateEmployeeProfile(selected?.employee.id ?? employeeId, current => {
      const records = employeeAssets(current);
      return { assets: adding ? [record, ...records] : records.map(existing => existing.id === record.id ? record : existing) };
    });
    if (!error) {
      if (adding) {
        setQuery(assetTag);
        setStatus('');
        paging.setPage(1);
      }
      toast('Asset saved.');
    }
    return error;
  }

  function returnAsset({ returned }: Record<string, string>) {
    if (!selected) return 'Asset could not be found.';
    if (!isCalendarDate(returned)) return 'Choose a return date.';
    const error = updateEmployeeProfile(selected.employee.id, current => ({
      assets: employeeAssets(current).map(record => record.id === selected.record.id ? { ...record, returned } : record),
    }));
    if (!error) toast('Asset return saved.');
    return error;
  }

  function remove() {
    if (!selected) return 'Asset could not be found.';
    const error = updateEmployeeProfile(selected.employee.id, current => ({
      assets: employeeAssets(current).filter(record => record.id !== selected.record.id),
    }));
    if (!error) toast('Asset removed.');
    return error;
  }

  function exportAssets() {
    downloadCsv('assets.csv', [columns, ...filtered.map(({ employee, record }) => [
      employee.staffNo || employee.id, employee.name, record.asset, record.assetTag, issuedDate(record.issued),
      record.returned ?? '', record.returned ? 'Returned' : 'Active',
      readEmployeeRecordDate(record.createdAt) ?? '', readEmployeeRecordDate(record.updatedAt) ?? '',
    ])]);
    toast('Company assets exported.');
  }

  return <>
    <div className="page-heading">
      <h1 className="page-title">Company assets</h1>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className={profileSecondaryButton} onClick={exportAssets}><Download aria-hidden="true" />Export</Button>
        {canManageUsers && <Button type="button" className="focus-visible:ring-sidebar-ring" onClick={() => setAction({ kind: 'add' })}><Plus aria-hidden="true" />Add asset</Button>}
      </div>
    </div>
    <section className="panel" aria-label="Company assets">
      <div className="toolbar">
        <label className="register-search">
          <Search size={16} aria-hidden="true" />
          <Input aria-label="Search company assets" placeholder="Search assets…" value={query} onChange={event => setQuery(event.target.value)}
            className="border-line bg-surface pl-9 text-sm focus-visible:ring-sidebar-ring" />
        </label>
        <SearchableComboboxField id="asset-status-filter" label="Status" className="w-full sm:w-40" value={status} onValueChange={setStatus}
          options={[{ value: '', label: 'All records' }, { value: 'Active', label: 'Active' }, { value: 'Returned', label: 'Returned' }]} />
      </div>
      <div className="table-wrap" role="region" aria-label="Company assets table" tabIndex={0}><table className="data-table" aria-label="Company asset records">
        <thead><tr>{columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
        <tbody>{paging.items.map(({ employee, record }) => <tr key={`${employee.id}:${record.id}`}>
          <td>{employee.staffNo || employee.id}</td>
          <td className="font-semibold">{employee.name}</td>
          <td><Button type="button" variant="link" className="h-auto p-0 text-left text-xs font-bold text-brand focus-visible:ring-sidebar-ring"
            aria-label={`View asset: ${record.asset} for ${employee.name}`}
            onClick={() => setAction({ kind: 'view', employeeId: employee.id, assetId: record.id })}>
            <span className="max-w-56 whitespace-normal break-words">{record.asset}</span>
          </Button></td>
          <td>{record.assetTag}</td>
          <td>{issuedDate(record.issued)}</td>
          <td>{record.returned ? issuedDate(record.returned) : 'Not returned'}</td>
          <td><Badge tone={record.returned ? 'gray' : 'green'}>{record.returned ? 'Returned' : 'Active'}</Badge></td>
          <td>{formatEmployeeRecordDate(record.createdAt, 'Not recorded')}</td>
          <td>{formatEmployeeRecordDate(record.updatedAt, 'Not yet updated')}</td>
        </tr>)}</tbody>
      </table></div>
      {!filtered.length && <EmptyState title={assignments.length ? 'No matching assets' : 'No assets assigned'}
        description={assignments.length ? 'Try another search.' : 'Add an asset to record its assignment.'} />}
      <Pagination {...paging} />
    </section>
    <Modal open={action?.kind === 'view' && !!selected} onOpenChange={closeAction} title="Asset details"
      description={selected ? `${selected.employee.name} · ${selected.employee.id}` : 'Company asset'}>
      {selected && <div className="space-y-5">
        <ProfileFields fields={{ Asset: selected.record.asset, 'Asset tag': selected.record.assetTag, 'Issued date': issuedDate(selected.record.issued),
          'Returned date': selected.record.returned ? issuedDate(selected.record.returned) : 'Not returned',
          Status: selected.record.returned ? 'Returned' : 'Active',
          ...(selected.record.propertyTypeId && { 'Property type': propertyTypes.find(type => type.id === selected.record.propertyTypeId)?.name ?? 'Unavailable' }),
        }} />
        <div className="modal-actions flex-wrap">
          <Button type="button" variant="outline" className={profileSecondaryButton} onClick={() => setAction(null)}>Close</Button>
          {canManageUsers && <><Button type="button" variant="outline" className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100 focus-visible:ring-sidebar-ring"
            onClick={() => setAction({ kind: 'remove', employeeId: selected.employee.id, assetId: selected.record.id })}>Remove asset</Button>
          <Button type="button" className="focus-visible:ring-sidebar-ring"
            onClick={() => setAction({ kind: 'edit', employeeId: selected.employee.id, assetId: selected.record.id })}>Edit asset</Button>
          {!selected.record.returned && <Button type="button" variant="outline" onClick={() =>
            setAction({ kind: 'return', employeeId: selected.employee.id, assetId: selected.record.id })}>Return asset</Button>}</>}
        </div>
      </div>}
    </Modal>
    <ProfileEditor open={adding || (action?.kind === 'edit' && !!selected)} onOpenChange={closeAction}
      title={adding ? 'Add asset' : 'Edit asset'} description={selected?.employee.name ?? 'Assign an asset to an employee.'}
      fields={adding ? [employeeField, ...fields] : fields} values={selected?.record ?? {}} saveLabel="Save asset" onSave={save} />
    <ProfileEditor open={action?.kind === 'return' && !!selected} onOpenChange={closeAction}
      title="Return asset" description={selected?.record.asset ?? 'Asset return'}
      fields={[{ name: 'returned', label: 'Returned date', type: 'date', required: true, min: selected?.record.issued }]}
      values={{ returned: currentMovementDate() }} saveLabel="Record return" onSave={returnAsset} />
    <ProfileRemoveDialog open={action?.kind === 'remove' && !!selected} onOpenChange={closeAction} title="Remove asset"
      description={selected ? `Remove ${selected.record.asset} from ${selected.employee.name}’s profile?` : 'Remove this asset assignment?'}
      removeLabel="Remove asset" onRemove={remove} />
  </>;
}
