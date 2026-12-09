import { useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Badge, EmptyState, Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { formatDate, isCalendarDate, trainingStatuses, type TrainingStatus } from '../data';
import { formatEmployeeRecordDate, readEmployeeRecordDate } from '../lib/employee-record-date';
import { sortByStaffNumber } from '../lib/staff-order';
import { downloadCsv } from '../lib/utils';
import { useStore } from '../store';
import { employeeCatalogChoices } from './EmployeeCatalogField';
import { ProfileEditor, ProfileFields, ProfileRemoveDialog, profileSecondaryButton, type ProfileFormField } from './EmployeeProfileEditor';
import { TrainingExcelImport } from './TrainingExcelImport';

type TrainingAction = { kind: 'add' } | { kind: 'view' | 'edit' | 'remove'; id: string };

const columns = ['Staff no.', 'Employee', 'Course', 'Training type', 'Status', 'Training date', 'Training hours', 'Created date', 'Updated date'];
const dateText = (date?: string) => date && isCalendarDate(date)
  ? formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not recorded';

export function TrainingTypesPage() {
  const { employees, employeeCodeRecords, trainingRecords, saveTrainingRecord, removeTrainingRecord, canManageUsers, toast } = useStore();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [action, setAction] = useState<TrainingAction | null>(null);
  const employeesById = new Map(employees.map(employee => [employee.id, employee]));
  const coursesById = new Map(employeeCodeRecords.course.map(course => [course.id, course]));
  const employeeName = (employeeId: string) => employeesById.get(employeeId)?.name ?? 'Employee unavailable';
  const search = query.trim().toLowerCase();
  const rows = trainingRecords.map(record => ({
    record,
    values: [employeesById.get(record.employeeId)?.staffNo || record.employeeId, employeeName(record.employeeId),
      record.course, record.trainingType, record.status, record.date ?? '', record.hours ?? ''],
  }));
  const filtered = rows.filter(({ record, values }) =>
    (!typeFilter || record.trainingType === typeFilter) &&
    [...values, record.courseId && coursesById.get(record.courseId)?.name].join(' ').toLowerCase().includes(search)
  );
  const paging = usePagination(filtered, `${query}:${typeFilter}`);
  const selected = action && 'id' in action ? trainingRecords.find(record => record.id === action.id) : undefined;
  const adding = action?.kind === 'add';
  const typeOptions = employeeCatalogChoices(employeeCodeRecords['training-type'], 'name');
  const fields: readonly ProfileFormField[] = [
    { name: 'employeeId', label: 'Employee', required: true, searchable: true, options: sortByStaffNumber(employees)
      .map(employee => ({ value: employee.id, label: `${employee.name} · ${employee.staffNo || employee.id}` })) },
    { name: 'course', label: 'Course', placeholder: 'Enter a name or choose a course below' },
    { name: 'courseId', label: 'Course from Code Setup', searchable: true, options: employeeCatalogChoices(employeeCodeRecords.course) },
    { name: 'trainingType', label: 'Training type', required: true, searchable: true, options: typeOptions },
    { name: 'status', label: 'Status', required: true, searchable: true, options: trainingStatuses.map(value => ({ value, label: value })) },
    { name: 'date', label: 'Training date', type: 'date' },
    { name: 'hours', label: 'Training hours', type: 'number', min: 0, step: 0.25 },
  ];

  function closeAction(open: boolean) {
    if (!open) setAction(null);
  }

  function save({ employeeId, course, courseId, trainingType, status, date, hours }: Record<string, string>) {
    const error = saveTrainingRecord({ employeeId, course, courseId, trainingType, status: status as TrainingStatus,
      date, hours: hours ? Number(hours) : undefined }, selected?.id);
    if (!error) {
      if (adding) {
        setQuery('');
        setTypeFilter('');
        paging.setPage(1);
      }
      toast('Training record saved.');
    }
    return error;
  }

  function remove() {
    if (!selected) return 'Training record could not be found.';
    const error = removeTrainingRecord(selected.id);
    if (!error) toast('Training record removed.');
    return error;
  }

  return <>
    <div className="page-heading">
      <h1 className="page-title">Training types</h1>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className={profileSecondaryButton}
          onClick={() => downloadCsv('training.csv', [columns, ...filtered.map(({ record, values }) => [
            ...values, readEmployeeRecordDate(record.createdAt) ?? '', readEmployeeRecordDate(record.updatedAt) ?? '',
          ])])}>
          <Download aria-hidden="true" />Export
        </Button>
        {canManageUsers && <><TrainingExcelImport /><Button type="button" className="focus-visible:ring-sidebar-ring" onClick={() => setAction({ kind: 'add' })}>
          <Plus aria-hidden="true" />Add training record
        </Button></>}
      </div>
    </div>
    <section className="panel" aria-label="Training types">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3 sm:px-5">
        <label className="register-search">
          <Search size={16} aria-hidden="true" />
          <Input aria-label="Search training types" placeholder="Search training records…" value={query}
            onChange={event => setQuery(event.target.value)} className="border-line bg-surface pl-9 text-sm focus-visible:ring-sidebar-ring" />
        </label>
        <SearchableComboboxField id="training-type-filter" label="Training type" className="w-full sm:w-48"
          options={[{ value: '', label: 'All types' }, ...typeOptions]} value={typeFilter} onValueChange={setTypeFilter} />
      </div>
      <div className="table-wrap" role="region" aria-label="Training records table" tabIndex={0}><table className="data-table" aria-label="Training records">
        <thead><tr>{columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
        <tbody>{paging.items.map(({ record, values: [id, name] }) => <tr key={record.id}>
          <td>{id}</td>
          <td className="font-semibold">{name}</td>
          <td><Button type="button" variant="link" className="h-auto p-0 text-left text-xs font-bold text-brand focus-visible:ring-sidebar-ring"
            aria-label={`View training record: ${record.course} for ${name}`} onClick={() => setAction({ kind: 'view', id: record.id })}>
            <span className="max-w-56 whitespace-normal break-words">{record.course}</span>
          </Button></td>
          <td>{record.trainingType}</td>
          <td><Badge tone={record.status === 'Completed' ? 'green' : record.status === 'In Progress' ? 'orange' : 'gray'}>{record.status}</Badge></td>
          <td>{dateText(record.date)}</td>
          <td>{record.hours ?? 'Not recorded'}</td>
          <td>{formatEmployeeRecordDate(record.createdAt, 'Not recorded')}</td>
          <td>{formatEmployeeRecordDate(record.updatedAt, 'Not yet updated')}</td>
        </tr>)}</tbody>
      </table></div>
      {!filtered.length && <EmptyState title="No training records found"
        description={trainingRecords.length ? 'Try another search or training type.' : 'Add a training record to get started.'} />}
      <Pagination {...paging} />
    </section>
    <Modal open={action?.kind === 'view' && !!selected} onOpenChange={closeAction} title="Training record details"
      description={selected ? `${employeeName(selected.employeeId)} · ${selected.employeeId}` : 'Training record'}>
      {selected && <div className="space-y-5">
        <ProfileFields fields={{ Course: selected.course,
          ...(selected.courseId && { 'Course from Code Setup': coursesById.get(selected.courseId)?.name ?? 'Unavailable' }),
          'Training type': selected.trainingType, Status: selected.status, 'Training date': dateText(selected.date), 'Training hours': selected.hours ?? 'Not recorded' }} />
        <div className="modal-actions flex-wrap">
          <Button type="button" variant="outline" className={profileSecondaryButton} onClick={() => setAction(null)}>Close</Button>
          {canManageUsers && <><Button type="button" variant="outline" className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100 focus-visible:ring-sidebar-ring"
            onClick={() => setAction({ kind: 'remove', id: selected.id })}>Remove training record</Button>
          <Button type="button" className="focus-visible:ring-sidebar-ring"
            onClick={() => setAction({ kind: 'edit', id: selected.id })}>Edit training record</Button></>}
        </div>
      </div>}
    </Modal>
    <ProfileEditor open={adding || (action?.kind === 'edit' && !!selected)} onOpenChange={closeAction}
      title={adding ? 'Add training record' : 'Edit training record'}
      description={selected ? employeeName(selected.employeeId) : 'Record training for an employee.'}
      fields={fields} values={selected ? { ...selected, hours: selected.hours?.toString() } : { status: 'Enrolled' }} saveLabel="Save training record" onSave={save} />
    <ProfileRemoveDialog open={action?.kind === 'remove' && !!selected} onOpenChange={closeAction} title="Remove training record"
      description={selected ? `Remove ${selected.course} for ${employeeName(selected.employeeId)}?` : 'Remove this training record?'}
      removeLabel="Remove training record" onRemove={remove} />
  </>;
}
