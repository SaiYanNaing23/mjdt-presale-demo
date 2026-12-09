import { useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Button, EmptyState } from '../components/ui';
import { DateRangePicker, type DateRangeValue } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { Pagination, usePagination } from '../components/pagination';
import { formatDate, money, type Employee } from '../data';
import { formatEmployeeRecordDate } from '../lib/employee-record-date';
import { downloadCsv } from '../lib/utils';
import { staffMovementTypes } from '../peopleManagement';
import { currentMovementDate, type StaffMovementKind } from '../staffMovement';
import { useStore } from '../store';
import { ProfileEditor, ProfileFields, ProfileRemoveDialog, type ProfileFormField } from './EmployeeProfileEditor';
import { StaffMovementHistoryReport } from './StaffMovementHistoryReport';

const movementLabels = Object.fromEntries(staffMovementTypes.map(({ id, label }) => [id, label]));
const columns = {
  staffId: 'Staff No.', employee: 'Employee', movement: 'Movement', date: 'Effective date', order: 'Order No.',
  priorDepartment: 'Prior department', department: 'Department', priorPosition: 'Prior position', position: 'Position',
  priorGrade: 'Prior grade', grade: 'Grade', priorSalary: 'Prior basic pay (MMK)', salary: 'Basic pay (MMK)',
  terminationType: 'Termination type', notes: 'Remarks', createdAt: 'Created date', updatedAt: 'Updated date',
};
type Column = keyof typeof columns;
const promotionColumns: Column[] = ['department', 'priorPosition', 'position', 'priorGrade', 'grade', 'priorSalary', 'salary'];
const movementColumns: Record<StaffMovementKind, Column[]> = {
  transfer: ['priorDepartment', 'department', 'priorPosition', 'position', 'priorGrade', 'grade'],
  promotion: promotionColumns,
  demotion: promotionColumns,
  'designation-change': ['department', 'priorPosition', 'position', 'priorGrade', 'grade'],
  'salary-change': ['department', 'position', 'priorSalary', 'salary'],
  termination: ['department', 'position', 'terminationType'],
};

export function StaffMovementPage({ kind, report = false }: { kind?: StaffMovementKind; report?: boolean }) {
  return report ? <StaffMovementHistoryReport /> : <StaffMovementRegister kind={kind} />;
}

function StaffMovementRegister({ kind }: { kind?: StaffMovementKind }) {
  const { employeeCodeRecords, employees, departments, staffMovements, isWorkspaceAdmin, canViewStaffSalary, applyStaffMovement, toast } = useStore();
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [range, setRange] = useState<DateRangeValue>();
  const [open, setOpen] = useState(false);
  const [transferEmployeeId, setTransferEmployeeId] = useState('');
  const title = movementLabels[kind ?? ''] ?? 'Staff Movement';
  const reportColumns: Column[] = kind ? ['staffId', 'employee', 'movement', 'date', 'order', ...movementColumns[kind], 'notes', 'createdAt', 'updatedAt']
    : Object.keys(columns) as Column[];
  const visibleColumns = canViewStaffSalary ? reportColumns : reportColumns.filter(column => column !== 'priorSalary' && column !== 'salary');
  const adding = Boolean(kind && isWorkspaceAdmin);
  const people = new Map(employees.map(employee => [employee.id, employee]));
  const transferEmployee = kind === 'transfer' ? people.get(transferEmployeeId) : undefined;
  const search = query.trim().toLowerCase();
  const filtered = staffMovements.filter(record => (!kind || record.kind === kind)
    && (!department || record.before.department === department || record.after.department === department)
    && (!range || (record.date >= range.from && record.date <= range.to))
    && [record.employeeId, record.staffNo, record.employeeName, people.get(record.employeeId)?.staffNo, people.get(record.employeeId)?.name, record.before.department,
      record.after.department, record.before.role, record.after.role, record.order].join(' ').toLowerCase().includes(search));
  const paging = usePagination(filtered, `${query}|${department}|${range?.from}|${range?.to}`);
  const departmentOptions = [{ value: '', label: 'All departments' }, ...departments.map(value => ({ value, label: value }))];
  const codeOptions = (catalog: 'position' | 'grade' | 'termination-type') =>
    employeeCodeRecords[catalog].map(item => ({ value: item.id, label: `${item.name} · ${item.code}` }));
  const positionChange = kind === 'promotion' || kind === 'demotion' || kind === 'designation-change';
  const updatesPay = kind === 'promotion' || kind === 'demotion' || kind === 'salary-change';
  const fields: ProfileFormField[] = [
    { name: 'employeeId', label: 'Employee', required: true, searchable: true,
      onInputChange: kind === 'transfer' ? setTransferEmployeeId : undefined,
      options: employees.filter(employee => !employee.employmentEndedOn)
        .map(employee => ({ value: employee.id, label: `${employee.name} · ${employee.staffNo || employee.id}` })) },
    { name: 'date', label: 'Effective date', type: 'date', required: true, max: currentMovementDate() },
    { name: 'order', label: 'Order No.', maxLength: 100 },
  ];
  if (kind === 'transfer') {
    if (transferEmployee) fields.push({ name: 'currentAssignment', label: 'Current assignment', renderControl: () =>
      <ProfileFields fields={{ 'Current department': transferEmployee.department, 'Current position': transferEmployee.role,
        'Current grade': employeeCodeRecords.grade.find(item => item.id === transferEmployee.gradeCodeId)?.name ?? 'Unassigned' }} /> });
    fields.push(
      { name: 'department', label: 'Destination department', required: true, searchable: true,
        options: departmentOptions.slice(1).filter(option => option.value !== transferEmployee?.department) },
      { name: 'positionCodeId', label: 'Destination position', searchable: true,
        options: [{ value: '', label: 'Keep current position' }, ...codeOptions('position')] },
      { name: 'gradeCodeId', label: 'Destination grade', searchable: true,
        options: [{ value: '', label: 'Keep current grade' }, ...codeOptions('grade')] },
    );
  }
  if (positionChange) fields.push(
    { name: 'positionCodeId', label: 'New position', required: true, searchable: true, options: codeOptions('position') },
    { name: 'gradeCodeId', label: 'New grade', searchable: true, options: [{ value: '', label: 'Keep current grade' }, ...codeOptions('grade')] },
  );
  if (updatesPay) fields.push({ name: 'salary', label: 'New basic salary (MMK)', required: kind === 'salary-change', type: 'number', min: 0, max: 1_000_000_000, step: 1 });
  if (kind === 'termination') fields.push({
    name: 'terminationTypeId', label: 'Termination type', searchable: true,
    options: [{ value: '', label: 'Not specified' }, ...codeOptions('termination-type')],
  });
  fields.push({ name: 'notes', label: 'Remarks', maxLength: 500 });

  function values(record: typeof staffMovements[number]) {
    const row: Record<Column, string | number> = {
      staffId: people.get(record.employeeId)?.staffNo || record.staffNo || record.employeeId,
      employee: people.get(record.employeeId)?.name ?? record.employeeName ?? '', movement: movementLabels[record.kind],
      date: record.date, order: record.order, priorDepartment: record.before.department, department: record.after.department,
      priorPosition: record.before.role, position: record.after.role, priorGrade: record.before.grade ?? '', grade: record.after.grade ?? '',
      priorSalary: record.before.salary, salary: record.after.salary, terminationType: record.terminationType ?? '', notes: record.notes,
      createdAt: record.createdAt ?? '', updatedAt: record.updatedAt ?? '',
    };
    return visibleColumns.map(column => row[column]);
  }

  const sample = staffMovements.find(record => record.id.startsWith('demo-movement-') && (!kind || record.kind === kind));

  return <>
    <div className="page-heading flex-wrap">
      <h1 className="page-title">{title}</h1>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={!filtered.length}
          onClick={() => downloadCsv('staff-movements.csv', [visibleColumns.map(column => columns[column]), ...filtered.map(values)])}><Download size={16} />Export</Button>
        {adding && <Button type="button" onClick={() => setOpen(true)}><Plus size={16} />Record movement</Button>}
      </div>
    </div>
    <section className="panel" aria-label={title}>
      <div className="toolbar flex-wrap">
        <label className="register-search"><Search size={16} />
          <input aria-label="Search Staff movements" placeholder="Search staff movements…" className="input"
            value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        <SearchableComboboxField id="staff-movement-department" label="Department" options={departmentOptions}
          value={department} onValueChange={setDepartment} />
        <DateRangePicker label="Movement date range" value={range} onValueChange={setRange} />
        {range && <Button type="button" variant="ghost" onClick={() => setRange(undefined)}>Clear dates</Button>}
      </div>
      {sample && <div className="px-4 pb-3">
        <DemoFilterHint onApply={() => {
          setQuery('');
          setDepartment('');
          setRange({ from: sample.date, to: sample.date });
        }}>{formatDate(sample.date, { day: 'numeric', month: 'long', year: 'numeric' })} · {sample.order}</DemoFilterHint>
      </div>}
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Staff movements table">
        <table className="data-table">
          <thead><tr>{visibleColumns.map(column => <th key={column} scope="col">{columns[column]}</th>)}</tr></thead>
          <tbody>{paging.items.map(record => <tr key={record.id}>{values(record).map((value, index) => {
            const column = visibleColumns[index];
            let display = typeof value === 'number' ? money(value) : value || (column === 'terminationType' && record.kind !== 'termination' ? 'Not applicable' : 'Not recorded');
            if (typeof value === 'string') {
              if (column === 'date') display = formatDate(value);
              if (column === 'createdAt' || column === 'updatedAt') {
                display = formatEmployeeRecordDate(value, column === 'createdAt' ? 'Not recorded' : 'Not yet updated');
              }
            }
            return <td key={column}>{display}</td>;
          })}</tr>)}</tbody>
        </table>
      </div>
      {filtered.length === 0 && <EmptyState title="No matching movements" description="Saved staff movements appear here." />}
      <Pagination {...paging} />
    </section>
    {kind === 'termination' && isWorkspaceAdmin && <PayrollResignationNotices employees={employees} />}
    {kind && open && <ProfileEditor open onOpenChange={next => { setOpen(next); if (!next) setTransferEmployeeId(''); }} title={`Record ${movementLabels[kind]}`}
      description="Enter the effective date and details for this staff movement." fields={fields} values={{ date: currentMovementDate() }}
      saveLabel="Save movement" onSave={input => {
        const error = applyStaffMovement({ kind, employeeId: input.employeeId, date: input.date, order: input.order, notes: input.notes,
          positionCodeId: input.positionCodeId, gradeCodeId: input.gradeCodeId, department: input.department,
          salary: input.salary ? Number(input.salary) : undefined, terminationTypeId: input.terminationTypeId });
        if (!error) toast('Staff movement saved.');
        return error;
      }} />}
  </>;
}

function PayrollResignationNotices({ employees }: { employees: readonly Employee[] }) {
  const { savePayrollResignationNotice, toast } = useStore();
  const [editor, setEditor] = useState<'add' | Employee | null>(null);
  const [removal, setRemoval] = useState<Employee | null>(null);
  const active = employees.filter(employee => !employee.employmentEndedOn);
  const plans = active.filter(employee => employee.payrollResignationNotice);
  const editing = editor && editor !== 'add' ? editor : undefined;
  const available = active.filter(employee => !employee.payrollResignationNotice);
  const fields: ProfileFormField[] = [
    ...(!editing ? [{ name: 'employeeId', label: 'Employee', required: true, searchable: true,
      options: available.map(employee => ({ value: employee.id, label: `${employee.name} · ${employee.staffNo || employee.id}` })) }] : []),
    { name: 'submittedOn', label: 'Notice submission date', type: 'date', required: true, max: currentMovementDate() },
    { name: 'expectedEnd', label: 'Expected last working day', type: 'date', required: true },
  ];
  return <section className="panel mt-5" aria-label="Payroll resignation notices">
    <div className="toolbar justify-between"><h2 className="text-base font-bold">Payroll resignation notices</h2>
      <Button type="button" variant="outline" disabled={!available.length} onClick={() => setEditor('add')}>Record resignation notice</Button>
    </div>
    {plans.length ? <div className="table-wrap"><table className="data-table">
      <thead><tr>{['Employee', 'Notice submission date', 'Expected last working day', 'Actions'].map(label =>
        <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{plans.map(employee => {
        const notice = employee.payrollResignationNotice;
        if (!notice) return null;
        return <tr key={employee.id}>
          <td>{employee.name}</td><td>{formatDate(notice.submittedOn)}</td><td>{formatDate(notice.expectedEnd)}</td>
          <td><div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" aria-label={`Edit resignation notice for ${employee.name}`} onClick={() => setEditor(employee)}>Edit</Button>
            <Button type="button" size="sm" variant="outline" aria-label={`Remove resignation notice for ${employee.name}`} onClick={() => setRemoval(employee)}>Remove</Button>
          </div></td>
        </tr>;
      })}</tbody>
    </table></div> : <p className="px-5 pb-5 text-sm text-muted">No active resignation notices.</p>}
    <ProfileEditor open={editor !== null} onOpenChange={open => { if (!open) setEditor(null); }}
      title={editing ? 'Edit resignation notice' : 'Record resignation notice'}
      description="Set the expected last working day for payroll withholding estimates. Record the actual employment end as a staff movement."
      fields={fields} values={{ submittedOn: editing?.payrollResignationNotice?.submittedOn ?? currentMovementDate(),
        expectedEnd: editing?.payrollResignationNotice?.expectedEnd }} saveLabel="Save resignation notice"
      onSave={values => {
        const error = savePayrollResignationNotice(editing?.id ?? values.employeeId, {
          submittedOn: values.submittedOn, expectedEnd: values.expectedEnd,
        });
        if (!error) toast('Resignation notice saved.');
        return error;
      }} />
    <ProfileRemoveDialog open={removal !== null} onOpenChange={open => { if (!open) setRemoval(null); }}
      title="Remove resignation notice" description={removal?.name ?? ''} removeLabel="Remove notice"
      onRemove={() => removal ? savePayrollResignationNotice(removal.id) : null} />
  </section>;
}
