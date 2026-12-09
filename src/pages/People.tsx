import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, Building2, Download, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { Avatar, Badge, Button, EmptyState, Modal } from '../components/ui';
import { Checkbox } from '../components/ui/checkbox';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { Pagination, usePagination } from '../components/pagination';
import { employeeOptionName, formatDate, type AttendanceShift, type Employee, type EmployeeClassType } from '../data';
import { sortByStaffNumber } from '../lib/staff-order';
import { employeeProfilePath } from '../navigation';
import { companyForDepartment } from '../organizationGroups';
import { recruitmentHireChoices } from '../recruitment';
import { useStore } from '../store';
import { EmployeeEntryForm } from './EmployeeEntryForm';
import { EmployeeProfilePage } from './EmployeeProfilePage';
import { OrganizationEntry } from './OrganizationEntry';

function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="page-heading"><h1 className="page-title">{title}</h1>{children}</div>;
}

export function OrganizationPage() {
  return <>
    <PageHeading title="Organization Chart Entry" />
    <OrganizationEntry />
  </>;
}

export function DepartmentsPage() {
  const { employees, organization, organizationGroups, isWorkspaceAdmin } = useStore();
  const [companyId, setCompanyId] = useState('');
  const [department, setDepartment] = useState('');
  const [query, setQuery] = useState('');
  const [employeeAction, setEmployeeAction] = useState<{ kind: 'new' | 'existing'; department: string }>();
  const id = useId();
  const companies = organizationGroups.filter(group => group.kind === 'company');
  const company = companies.find(item => item.id === companyId) ?? companies[0];
  const departments = organization.filter(unit => company && companyForDepartment(organizationGroups, unit)?.id === company.id);
  const selectedDepartment = departments.some(unit => unit.name === department) ? department : '';
  const search = query.trim().toLowerCase();
  const filtered = departments.filter(unit => (!selectedDepartment || unit.name === selectedDepartment) && unit.name.toLowerCase().includes(search));
  const paging = usePagination(filtered, JSON.stringify([company?.id, selectedDepartment, search]), 6);
  return <section className="panel" aria-labelledby="departments-heading">
    <div className="panel-header">
      <h1 id="departments-heading" className="panel-title">Departments</h1>
      <span className="text-xs text-muted">{filtered.length} {filtered.length === 1 ? 'department' : 'departments'}</span>
    </div>
    <div className="toolbar flex-wrap items-end">
      <SearchableComboboxField id={`${id}-company`} label="Company" className="w-full sm:w-56" value={company?.id ?? ''}
        options={companies.map(item => ({ value: item.id, label: item.description }))}
        onValueChange={value => { setCompanyId(value); setDepartment(''); }} />
      <SearchableComboboxField id={`${id}-department`} label="Department" className="w-full sm:w-56" value={selectedDepartment}
        options={[{ value: '', label: 'All departments' }, ...departments.map(unit => ({ value: unit.name, label: unit.name }))]}
        onValueChange={setDepartment} />
      <label className="relative w-full max-w-sm">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input className="input pl-10" aria-label="Search departments" placeholder="Search departments…"
          value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      {query && <Button variant="ghost" onClick={() => setQuery('')}>Clear search</Button>}
    </div>
    <div className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
      {paging.items.map((unit, index) => {
        const members = employees.filter(person => person.department === unit.name);
        return <article className="panel flex min-w-0 flex-col p-5" key={unit.name}>
          <div className="mb-5 flex items-start justify-between"><span className={`flex h-11 w-11 items-center justify-center rounded-xl ${index % 3 === 0 ? 'bg-brand-light text-brand' : index % 3 === 1 ? 'bg-peach text-orange' : 'bg-lavender text-purple'}`}><Building2 size={21} /></span><Badge tone="gray">{members.length} {members.length === 1 ? 'person' : 'people'}</Badge></div>
          <h2 className="mb-1 text-sm font-bold leading-relaxed [overflow-wrap:anywhere]">{unit.name}</h2>
          {unit.description && <p className="mb-5 text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">{unit.description}</p>}
          <div className="mt-auto flex items-center justify-between border-t border-line pt-4"><div className="flex -space-x-2">{members.slice(0, 4).map((member, memberIndex) => <Avatar key={member.id} name={member.name} index={index + memberIndex} small />)}</div><span className="text-xs text-muted">{members.length ? members.length === 1 ? members[0].name : `${members.length} team members` : 'No employees assigned'}</span></div>
          {isWorkspaceAdmin && <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setEmployeeAction({ kind: 'new', department: unit.name })}>
              <Plus size={16} aria-hidden="true" />Add employee
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setEmployeeAction({ kind: 'existing', department: unit.name })}>
              Add existing employee
            </Button>
          </div>}
        </article>;
      })}
    </div>
    {!filtered.length && <EmptyState title="No departments found" description="Try another company, department, or search." />}
    <Pagination {...paging} />
    {isWorkspaceAdmin && employeeAction && <Modal open onOpenChange={open => { if (!open) setEmployeeAction(undefined); }}
      title={employeeAction.kind === 'existing' ? 'Add existing employee' : 'Add employee'}
      description={employeeAction.kind === 'existing' ? `Transfer an existing employee to ${employeeAction.department}.`
        : `Enter employee details for ${employeeAction.department}.`}>
      {employeeAction.kind === 'existing'
        ? <DepartmentEmployeeTransfer department={employeeAction.department} onClose={() => setEmployeeAction(undefined)} />
        : <EmployeeEntryForm defaultDepartment={employeeAction.department} lockDepartment
          onSaved={() => setEmployeeAction(undefined)} onCancel={() => setEmployeeAction(undefined)} />}
    </Modal>}
  </section>;
}

function DepartmentEmployeeTransfer({ department, onClose }: { department: string; onClose: () => void }) {
  const { employees, moveEmployee } = useStore();
  const id = useId();
  const [employeeId, setEmployeeId] = useState('');
  const [error, setError] = useState('');
  const candidates = employees.filter(person => person.department !== department && !person.employmentEndedOn);
  const selected = candidates.find(person => person.id === employeeId);
  const options = sortByStaffNumber(candidates).map(person => ({ value: person.id, label: `${person.name} · ${person.staffNo || person.id}` }));

  function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return setError('Choose an available employee.');
    const result = moveEmployee(selected.id, department);
    if (result) setError(result);
    else onClose();
  }

  return <form className="modal-form" onSubmit={assign}>
    {options.length ? <SearchableComboboxField id={id} label="Employee" placeholder="Search by name or staff number…"
      options={options} value={employeeId} onValueChange={value => { setEmployeeId(value); setError(''); }} required />
      : <p className="text-sm text-muted">No active employees from other departments are available to transfer.</p>}
    {selected && <dl className="rounded-lg border border-line bg-background p-3">
      <dt className="text-xs text-muted">Current department</dt>
      <dd className="mt-1 text-sm font-semibold [overflow-wrap:anywhere]">{selected.department}</dd>
    </dl>}
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    <div className="modal-actions">
      <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
      <Button type="submit" disabled={!selected}>Assign employee</Button>
    </div>
  </form>;
}

function exportEmployees(employees: Employee[], employeeClassTypes: readonly EmployeeClassType[], attendanceShifts: readonly AttendanceShift[]) {
  const cell = (value: string | number) => `"${String(value).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  const rows = [['Employee ID', 'Name', 'Role', 'Department', 'Email', 'Joined', 'Shift', 'Class', 'Staff no.'], ...employees.map(person => [person.id, person.name, person.role, person.department, person.email, person.joined, employeeOptionName(person.shift, attendanceShifts), employeeOptionName(person.classType, employeeClassTypes), person.staffNo || person.id])];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a'); link.href = url; link.download = 'people-employee-directory.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function EmployeesPage({ view = 'directory', employeeProfileId, recruitmentCandidateId }: {
  view?: string; employeeProfileId?: string; recruitmentCandidateId?: string;
}) {
  const { employees, departments, employeeClassTypes, attendanceShifts, recruitment, moveEmployee, toast, isWorkspaceAdmin } = useStore();
  const linkedCandidate = isWorkspaceAdmin && recruitmentCandidateId ? recruitmentHireChoices(recruitment).find(candidate => candidate.id === recruitmentCandidateId) : undefined;
  const [entryCandidateId, setEntryCandidateId] = useState(linkedCandidate?.id);
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [employeeClass, setEmployeeClass] = useState('All employees');
  const [recordStatus, setRecordStatus] = useState('all');
  const [selection, setSelection] = useState<{ key: string; ids: Set<string> }>();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const [addOpen, setAddOpen] = useState(Boolean(linkedCandidate));
  const [movingId, setMovingId] = useState<string | null>(null);
  const [destination, setDestination] = useState('');
  const [moveError, setMoveError] = useState('');
  const directoryVisible = employeeProfileId === undefined;
  const profileEmployee = employees.find(person => person.id === employeeProfileId);
  const moving = isWorkspaceAdmin ? employees.find(person => person.id === movingId) ?? null : null;
  const viewClass = view === 'class-a' ? 'Class A' : view === 'class-b' ? 'Class B' : null;
  const activeFilterCount = Number(department !== '') + Number(!viewClass && employeeClass !== 'All employees') + Number(recordStatus !== 'all');
  const search = query.trim().toLowerCase();
  const filtered = employees.filter(person => (!viewClass || person.classType === viewClass) && (!department || person.department === department)
    && (viewClass || employeeClass === 'All employees' || person.classType === employeeClass)
    && (recordStatus === 'all' || Boolean(person.employmentEndedOn) === (recordStatus === 'ended'))
    && `${person.name} ${person.id} ${person.staffNo ?? ''} ${person.email} ${person.role}`.toLowerCase().includes(search));
  const filterKey = JSON.stringify([view, search, department, employeeClass, recordStatus]);
  const paging = usePagination(filtered, filterKey, 10);
  const selectedIds = selection?.key === filterKey ? selection.ids : undefined;
  if (selection && selection.key !== filterKey) setSelection(undefined);
  const selectedEmployees = selectedIds ? filtered.filter(person => selectedIds.has(person.id)) : [];
  const selectedCount = selectedEmployees.length;
  const allSelected = selectedCount > 0 && selectedCount === filtered.length;

  useEffect(() => {
    if (tableScrollRef.current) tableScrollRef.current.scrollTop = 0;
  }, [filterKey, paging.page]);

  function clearFilters() {
    setDepartment('');
    setEmployeeClass('All employees');
    setRecordStatus('all');
  }

  function toggleEmployee(personId: string, checked: boolean) {
    setSelection(previous => {
      const ids = new Set(previous?.key === filterKey ? previous.ids : undefined);
      if (checked) ids.add(personId);
      else ids.delete(personId);
      return { key: filterKey, ids };
    });
  }

  function finishEntry(email: string) {
    setAddOpen(false);
    setQuery(email);
    clearFilters();
  }
  function openMove(person: Employee) {
    setMovingId(person.id);
    setDestination('');
    setMoveError('');
  }
  function submitMove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!moving) return setMoveError('This employee is no longer available.');
    if (!destination) return setMoveError('Select a destination department.');
    const result = moveEmployee(moving.id, destination);
    if (result) return setMoveError(result);
    setMovingId(null);
    setMoveError('');
    setQuery(moving.id);
    setDepartment(destination);
    setEmployeeClass('All employees');
    setRecordStatus('all');
    paging.setPage(1);
  }

  return <>
    {directoryVisible && <section className="panel flex min-h-0 flex-1 flex-col rounded-none border-0" aria-label="Employee directory">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-line px-3 py-2 sm:gap-3 sm:px-5 sm:py-3">
        <label className="register-search min-w-36 flex-1 sm:max-w-sm">
          <Search size={16} aria-hidden="true" />
          <input className="input text-sm" placeholder="Search by name or staff number…" aria-label="Search employees" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        <p className="text-xs text-ink/70" role="status">
          {filtered.length} {filtered.length === 1 ? 'employee' : 'employees'}{selectedCount > 0 && ` · ${selectedCount} selected`}
        </p>
        <div className="employee-directory-actions ml-auto flex w-full flex-wrap items-center justify-end gap-1.5 sm:w-auto sm:gap-2" role="group" aria-label="Employee actions">
          <Button type="button" variant="outline" aria-expanded={filtersOpen} aria-controls={filtersId} onClick={() => setFiltersOpen(open => !open)}>
            <SlidersHorizontal size={16} aria-hidden="true" />
            Filters{activeFilterCount > 0 && ` (${activeFilterCount})`}
          </Button>
          <Button type="button" variant="outline" disabled={!selectedCount} onClick={() => {
            exportEmployees(selectedEmployees, employeeClassTypes, attendanceShifts);
            toast(`${selectedCount} ${selectedCount === 1 ? 'employee' : 'employees'} exported.`);
          }}>
            <Download size={16} aria-hidden="true" />Export
          </Button>
          {isWorkspaceAdmin && <Button type="button" onClick={() => { setEntryCandidateId(undefined); setAddOpen(true); }}>
            <Plus size={17} aria-hidden="true" />Add employee
          </Button>}
        </div>
      </div>
      <div id={filtersId} hidden={!filtersOpen}>
        <div className="flex flex-wrap items-end gap-3 border-b border-line bg-background px-3 py-3 sm:px-5">
          <label className="field w-full text-sm sm:w-64">
            Department
            <select className="select text-sm" aria-label="Filter employees by department" value={department} onChange={event => setDepartment(event.target.value)}>
              <option value="">All departments</option>
              {departments.map(item => <option key={item}>{item}</option>)}
            </select>
          </label>
          {!viewClass && <label className="field w-full text-sm sm:w-44">
            Employee class
            <select className="select text-sm" aria-label="Filter employee class" value={employeeClass} onChange={event => setEmployeeClass(event.target.value)}>
              <option value="All employees">All classes</option>
              {employeeClassTypes.map(type => <option key={type.id} value={type.id}>{type.name}</option>)}
            </select>
          </label>}
          <SearchableComboboxField id={`${filtersId}-status`} label="Staff status" className="w-full sm:w-44" value={recordStatus}
            options={[{ value: 'all', label: 'All staff' }, { value: 'active', label: 'Active' }, { value: 'ended', label: 'Ended employment' }]}
            onValueChange={value => setRecordStatus(value || 'all')} />
          <Button type="button" variant="ghost" className="!text-sm disabled:pointer-events-none disabled:opacity-50" disabled={activeFilterCount === 0} onClick={clearFilters}>Clear filters</Button>
        </div>
      </div>
      <div ref={tableScrollRef} className="table-wrap min-h-0 flex-1 overflow-auto focus-visible:-outline-offset-2" tabIndex={0} role="region" aria-label="Employee table">
        <table className="data-table" aria-label="Employees">
          <thead className="sticky top-0 z-10"><tr>
            <th scope="col" className="w-10">
              <Checkbox aria-label="Select all matching employees" disabled={!filtered.length}
                checked={allSelected || (selectedCount > 0 && 'indeterminate')}
                onCheckedChange={checked => setSelection(checked === true
                  ? { key: filterKey, ids: new Set(filtered.map(person => person.id)) } : undefined)} />
            </th>
            <th>Employee</th><th>Department</th><th>Position</th><th>Class & shift</th><th>Joined</th><th>Work email</th>
          </tr></thead>
          <tbody>
            {paging.items.map((person, index) => <tr key={person.id}>
              <td><Checkbox aria-label={`Select ${person.name}, ${person.staffNo || person.id}`} checked={selectedIds?.has(person.id) ?? false}
                onCheckedChange={checked => toggleEmployee(person.id, checked === true)} /></td>
              <td>
                <div className="person-cell">
                  <Avatar name={person.name} photo={person.photo} index={index} small />
                  <div>
                    <a className="person-name rounded-sm text-brand underline decoration-brand/40 underline-offset-2 hover:decoration-brand" href={`#/${employeeProfilePath(person.id)}`}>{person.name}</a>
                    <div className="person-meta">{person.staffNo || person.id}{person.employmentEndedOn && ' · Ended employment'}</div>
                  </div>
                </div>
              </td>
              <td><span className="inline-block max-w-48 whitespace-normal leading-relaxed">{person.department}</span></td>
              <td>{person.role}</td>
              <td><span className="font-semibold">{employeeOptionName(person.classType, employeeClassTypes)}</span><span className="person-meta block">{person.shift ? `${employeeOptionName(person.shift, attendanceShifts)} shift` : 'Unassigned'}</span></td>
              <td>{formatDate(person.joined, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
              <td><span className="inline-block max-w-60 whitespace-normal leading-relaxed [overflow-wrap:anywhere]">{person.email}</span></td>
            </tr>)}
          </tbody>
        </table>
        {!filtered.length && <EmptyState title="No people found" description="Try another search or adjust your filters." />}
      </div>
      <Pagination {...paging} />
    </section>}
    {directoryVisible && isWorkspaceAdmin && <Modal open={addOpen} onOpenChange={setAddOpen} title="Add employee" description="Enter employee, organization, and payroll details.">
      {addOpen && <EmployeeEntryForm initialCandidateId={entryCandidateId} defaultDepartment={department} defaultClass={viewClass ?? undefined}
        onSaved={finishEntry} onCancel={() => setAddOpen(false)} />}
    </Modal>}
    {!directoryVisible && <EmployeeProfilePage key={employeeProfileId} employee={profileEmployee} onMove={openMove} />}
    <Modal open={!!moving} onOpenChange={open => { if (!open) setMovingId(null); }} title="Move employee" description="Transfer an employee to another department.">{moving && <form className="modal-form" onSubmit={submitMove}><div className="flex items-center gap-3 rounded-xl bg-background p-4"><Avatar name={moving.name} /><div><h3 className="font-bold">{moving.name}</h3><p className="person-meta">{moving.id} · {moving.role}</p></div></div><dl className="rounded-xl border border-line p-4"><dt className="mb-1 text-xs text-muted">Current department</dt><dd className="text-sm font-semibold">{moving.department}</dd></dl><label className="field">Destination department<select name="department" className="select" required value={destination} onChange={event => { setDestination(event.target.value); setMoveError(''); }}><option value="">Select department</option>{departments.filter(item => item !== moving.department).map(item => <option key={item}>{item}</option>)}</select></label>{moveError && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{moveError}</p>}<div className="modal-actions"><Button type="button" variant="outline" onClick={() => setMovingId(null)}>Cancel</Button><Button type="submit"><ArrowRight size={16} />Move employee</Button></div></form>}</Modal>
  </>;
}

