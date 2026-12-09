import { lazy, Suspense, useId, useState, type Ref } from 'react';
import { Plus, Search } from 'lucide-react';
import { demoAttendanceCreatedAt } from '../attendanceDemoSamples';
import { Pagination, usePagination } from '../components/pagination';
import { EmptyState, Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { NativeSelect, NativeSelectOption } from '../components/ui/native-select';
import { employeeOptionName, formatDate, type Employee } from '../data';
import { formatEmployeeCatalogDate } from '../lib/employee-record-date';
import { sortByStaffNumber } from '../lib/staff-order';
import { useStore } from '../store';
import { AttendanceRegisterFilter, useAttendanceRegisterFilter } from './AttendanceRegisterFilter';
import { ProfileEditor, ProfileRemoveDialog, profileSecondaryButton, type ProfileFormField } from './EmployeeProfileEditor';

const FingerprintEmployeePicker = lazy(() => import('./FingerprintEmployeePicker'));

type AssignmentKind = 'fingerprint' | 'shift';
type AssignmentAction = { kind: 'add' } | { kind: 'edit' | 'remove'; employeeId: string };
const fingerprintFields = [
  { label: 'Staff No', read: (employee: Employee) => employee.staffNo || employee.id },
  { label: 'Staff Name', read: (employee: Employee) => employee.name },
  { label: 'Finger Print No', read: (employee: Employee) => employee.fingerprintId },
  { label: 'Created Date', date: true, read: (employee: Employee) => employee.fingerprintAssignedAt },
  { label: 'Updated Date', date: true, read: (employee: Employee) => employee.fingerprintUpdatedAt },
];

function EmployeeAssignments({ kind, sectionRef }: { kind: AssignmentKind; sectionRef?: Ref<HTMLElement> }) {
  const { attendanceShifts, departments, employees, toast, updateEmployeeProfile, isWorkspaceAdmin, assignStaffNumbersAsFingerprints } = useStore();
  const [query, setQuery] = useState('');
  const [action, setAction] = useState<AssignmentAction | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkError, setBulkError] = useState('');
  const employeeFieldId = useId();
  const isShift = kind === 'shift';
  const heading = isShift ? 'Shift assignments' : 'Finger Print Assign';
  const label = isShift ? 'Shift' : 'Finger Print No';
  const assignment = `${kind} assignment`;
  const valueFor = (employee: Employee) => isShift ? employee.shift : employee.fingerprintId ?? '';
  const availableEmployees = employees.filter(employee => !valueFor(employee));
  const selectableEmployees = isShift ? employees : availableEmployees;
  const assignments = employees.filter(employee => valueFor(employee));
  const sampleAssignment = assignments.find(employee => employee.fingerprintAssignedAt === demoAttendanceCreatedAt);
  const sampleDate = sampleAssignment?.fingerprintAssignedAt?.slice(0, 10);
  const canAssign = !!selectableEmployees.length && (!isShift || !!attendanceShifts.length);
  const description = isShift ? 'Assign a saved shift to each employee.' : 'Link an attendance device’s fingerprint ID to an employee.';
  const assignmentLabel = (employee: Employee) => isShift
    ? (employee.shiftSchedule ? 'Saved weekly schedule' : employeeOptionName(employee.shift, attendanceShifts))
    : valueFor(employee);
  const search = query.trim().toLowerCase();
  const fingerprintFilter = useAttendanceRegisterFilter(fingerprintFields, assignments);
  const filtered = isShift ? assignments.filter(employee => [employee.name, employee.id, employee.department, assignmentLabel(employee)]
    .join(' ').toLowerCase().includes(search)) : fingerprintFilter.filtered;
  const paging = usePagination(filtered, isShift ? query : JSON.stringify(fingerprintFilter.applied), isShift ? 5 : 10);
  const showList = isShift || !!fingerprintFilter.applied;
  const selected = action && 'employeeId' in action ? assignments.find(employee => employee.id === action.employeeId) : undefined;
  const adding = action?.kind === 'add';
  const valueField: ProfileFormField = isShift ? {
    name: 'value', label, required: true,
    renderControl: ({ name, defaultValue, autoFocus, onValueChange }) => <div className="grid gap-2">
      <label htmlFor={`${employeeFieldId}-shift`} className="text-sm font-semibold text-ink">Shift</label>
      <NativeSelect id={`${employeeFieldId}-shift`} name={name} defaultValue={defaultValue} required autoFocus={autoFocus} onChange={onValueChange}>
        <NativeSelectOption value="">Select a saved shift</NativeSelectOption>
        {attendanceShifts.map(shift => <NativeSelectOption key={shift.id} value={shift.id}>{shift.name}</NativeSelectOption>)}
      </NativeSelect>
    </div>,
  } : { name: 'value', label, required: true, maxLength: 60 };
  const employeeField: ProfileFormField = isShift ? {
    name: 'employeeId', label: 'Employee', required: true,
    renderControl: ({ name, defaultValue, autoFocus, onValueChange }) => <div className="grid gap-2">
      <label htmlFor={employeeFieldId} className="text-sm font-semibold text-ink">Employee</label>
      <NativeSelect id={employeeFieldId} name={name} defaultValue={defaultValue} required autoFocus={autoFocus} onChange={onValueChange}>
        <NativeSelectOption value="">Select an employee</NativeSelectOption>
        {sortByStaffNumber(selectableEmployees).map(employee => <NativeSelectOption key={employee.id} value={employee.id}>
          {employee.name} · {employee.staffNo || employee.id}
        </NativeSelectOption>)}
      </NativeSelect>
    </div>,
  } : {
    name: 'employeeId', label: 'Staff No', required: true,
    renderControl: control => <Suspense fallback={<p className="text-sm text-ink/70" role="status">Loading employee picker…</p>}>
      <FingerprintEmployeePicker {...control} employees={availableEmployees} departments={departments} open={pickerOpen} onOpenChange={setPickerOpen}
        onUseStaffNo={employee => {
          const error = save({ employeeId: employee.id, value: employee.staffNo || employee.id });
          if (!error) closeAction(false);
          return error;
        }} />
    </Suspense>,
  };

  function closeAction(open: boolean) {
    if (!open) {
      setAction(null);
      setPickerOpen(false);
    }
  }

  function save({ employeeId, value }: Record<string, string>) {
    const employee = adding ? selectableEmployees.find(item => item.id === employeeId) : selected;
    if (!employee) return 'Choose an employee available for this assignment.';
    const error = updateEmployeeProfile(employee.id, isShift ? { shift: value } : { fingerprintId: value });
    if (!error) {
      if (adding && isShift) setQuery(employee.id);
      toast(`${label} assigned.`);
    }
    return error;
  }

  function remove() {
    if (!selected) return 'Choose an assignment to remove.';
    const error = updateEmployeeProfile(selected.id, isShift ? { shift: '' } : { fingerprintId: '' });
    if (!error) toast(`${label} removed.`);
    return error;
  }

  function assignAll() {
    const { assigned, skipped, error } = assignStaffNumbersAsFingerprints();
    if (error) { setBulkError(error); return; }
    setBulkOpen(false);
    if (!assigned && !skipped) {
      toast('All eligible staff already have a fingerprint number.');
      return;
    }
    toast(`Assigned ${assigned} fingerprint ${assigned === 1 ? 'number' : 'numbers'}.${skipped ? ` ${skipped} staff skipped because their numbers were invalid or already in use.` : ''}`);
  }

  return <>
    <section ref={sectionRef} tabIndex={sectionRef ? -1 : undefined} className="panel scroll-mt-4" aria-label={heading}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
        <div>
          <h2 className="text-base font-extrabold text-ink">{heading}</h2>
          <p className="mt-1 text-sm text-ink/70">{description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" className="focus-visible:ring-sidebar-ring"
            disabled={!canAssign} onClick={() => setAction({ kind: 'add' })}>
            <Plus aria-hidden="true" /> {isShift ? 'Assign shift' : 'For One Staff'}
          </Button>
          {!isShift && isWorkspaceAdmin && <Button type="button" variant="outline" onClick={() => {
            setBulkError('');
            setBulkOpen(true);
          }}>For All Staff</Button>}
        </div>
      </div>
      {isShift && assignments.length > 0 && <div className="toolbar">
        <label className="register-search">
          <Search size={16} aria-hidden="true" />
          <Input aria-label={`Search ${heading.toLowerCase()}`} placeholder="Search employee or assignment…" value={query}
            onChange={event => setQuery(event.target.value)} className="border-line bg-surface pl-9 text-sm focus-visible:ring-sidebar-ring" />
        </label>
      </div>}
      {!isShift && <AttendanceRegisterFilter fields={fingerprintFields} onApply={fingerprintFilter.setApplied}
        sample={sampleDate ? { field: 'Created Date', query: sampleDate,
          label: `Fingerprint assignments created ${formatDate(sampleDate, { day: 'numeric', month: 'short', year: 'numeric' })}` } : undefined} />}
      {showList && (filtered.length > 0 || !isShift) && <div className="table-wrap"><table className="data-table" aria-label={heading}>
        <thead><tr>{isShift ? <><th scope="col">Employee</th><th scope="col">Department</th><th scope="col">{label}</th></>
          : fingerprintFields.map(field => <th scope="col" key={field.label}>{field.label}</th>)}
          <th scope="col"><span className={isShift ? undefined : 'sr-only'}>Actions</span></th></tr></thead>
        <tbody>{paging.items.map(employee => {
          return <tr key={employee.id}>
            {isShift ? <>
            <td><span className="block font-semibold">{employee.name}</span><span className="person-meta">{employee.id}</span></td>
            <td>{employee.department}</td>
            <td><span className="block whitespace-normal break-words">{assignmentLabel(employee)}</span></td>
            </> : <>
              <td>{employee.staffNo || employee.id}</td>
              <td>{employee.name}</td>
              <td>{employee.fingerprintId}</td>
              <td>{employee.fingerprintAssignedAt ? formatEmployeeCatalogDate(employee.fingerprintAssignedAt) : 'Not recorded'}</td>
              <td>{employee.fingerprintUpdatedAt ? formatEmployeeCatalogDate(employee.fingerprintUpdatedAt) : 'Unchanged'}</td>
            </>}
            <td><div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" className={profileSecondaryButton} aria-label={`Edit ${assignment} for ${employee.name}`}
                onClick={() => setAction({ kind: 'edit', employeeId: employee.id })}>Edit</Button>
              <Button type="button" size="sm" variant="outline" className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100 focus-visible:ring-sidebar-ring"
                aria-label={`Remove ${assignment} for ${employee.name}`} onClick={() => setAction({ kind: 'remove', employeeId: employee.id })}>Remove</Button>
            </div></td>
          </tr>;
        })}
          {!isShift && !filtered.length && <tr><td colSpan={fingerprintFields.length + 1}>No matching fingerprint assignments.</td></tr>}
        </tbody>
      </table></div>}
      {isShift && !filtered.length && <EmptyState
        title={assignments.length ? 'No matching assignments' : `No ${heading.toLowerCase()} yet`}
        description={assignments.length ? 'Try another employee or assignment.' : isShift && !attendanceShifts.length
          ? 'Create a shift in the Shifts tab to start assigning it.' : `Use Assign ${kind} to add a record.`} />}
      {paging.total > paging.pageSize && <Pagination {...paging} />}
    </section>
    <ProfileEditor open={adding || (action?.kind === 'edit' && !!selected)} onOpenChange={closeAction}
      title={adding ? `Assign ${kind}` : `Edit ${assignment}`}
      description={selected ? `${selected.name} · ${selected.staffNo || selected.id}` : heading}
      dialogProps={adding && !isShift ? {
        className: pickerOpen ? '!overflow-visible' : undefined,
        onEscapeKeyDown: event => {
          if (pickerOpen) {
            event.preventDefault();
            setPickerOpen(false);
          }
        },
      } : undefined}
      fields={adding ? [employeeField, valueField] : [valueField]} values={selected && !(isShift && selected.shiftSchedule) ? { value: valueFor(selected) } : {}}
      saveLabel={`Save ${assignment}`} onSave={save} />
    {bulkOpen && <Modal open onOpenChange={setBulkOpen} title="For All Staff"
      description="Use each staff member’s Staff No as their fingerprint number where an assignment is missing. Existing assignments are kept.">
      {bulkError && <p role="alert" className="text-sm text-red-700">{bulkError}</p>}
      <div className="modal-actions">
        <Button type="button" variant="outline" onClick={() => setBulkOpen(false)}>Cancel</Button>
        <Button type="button" onClick={assignAll}>Assign staff numbers</Button>
      </div>
    </Modal>}
    <ProfileRemoveDialog open={action?.kind === 'remove' && !!selected} onOpenChange={closeAction}
      title={`Remove ${assignment}`} description={`Remove the ${assignment} for ${selected?.name ?? 'this employee'}?`}
      removeLabel={`Remove ${assignment}`} onRemove={remove} />
  </>;
}

export function FingerprintAssignments() {
  return <EmployeeAssignments kind="fingerprint" />;
}

export function ShiftAssignments({ sectionRef }: { sectionRef: Ref<HTMLElement> }) {
  return <EmployeeAssignments kind="shift" sectionRef={sectionRef} />;
}
