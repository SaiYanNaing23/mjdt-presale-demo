import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { Button, EmptyState, Modal } from '../components/ui';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { Pagination, usePagination } from '../components/pagination';
import {
  DEMO_DATE, formatDate, isCalendarDate, money, payrollAssignmentAmount,
  type Employee, type EmployeePayrollAssignment, type PayrollAdjustment, type PayrollAdjustmentKind,
} from '../data';
import { formatPayrollRecordDate } from '../lib/payroll-record-date';
import { employeeProfilePath } from '../navigation';
import { demoPayrollWindow, payrollPeriods } from '../payrollProcess';
import { useStore } from '../store';
import { ProfileEditor, ProfileRemoveDialog, type ProfileFormField } from './EmployeeProfileEditor';
import { fixedPayrollDraft, fixedPayrollFields, fixedPayrollValues, payrollMoneyInput } from './EmployeeTaxPayroll';

const views = {
  allowances: { title: 'Normal Allowance', kind: 'allowance', fixed: false },
  deductions: { title: 'Normal Deduction', kind: 'deduction', fixed: false },
  'fixed-allowances': { title: 'Fixed Allowance', kind: 'allowance', fixed: true },
  'fixed-deductions': { title: 'Fixed Deduction', kind: 'deduction', fixed: true },
} as const;

export type PayrollAdjustmentView = keyof typeof views;
type RegisterRow = { id: string; employee: Employee; typeName: string } & (
  { fixed: true; entry: EmployeePayrollAssignment } | { fixed: false; entry: PayrollAdjustment }
);
type Filters = { employeeId: string; department: string; typeId: string; month: string };
type Action = { kind: 'add' } | { kind: 'edit' | 'delete' | 'view'; id: string };
const emptyFilters: Filters = { employeeId: '', department: '', typeId: '', month: '' };
const monthFormat = { month: 'long', year: 'numeric' } as const;
const dateFormat = { day: '2-digit', month: '2-digit', year: 'numeric' } as const;

function monthTitle(month: string) {
  return formatDate(`${month}-01`, monthFormat);
}

function registerColumns(kind: PayrollAdjustmentKind, fixed: boolean) {
  if (fixed) return [`${kind === 'allowance' ? 'Allowance' : 'Deduction'} Type Description`, 'Fixed Amount', 'Percentage of Basic Pay',
    'Multiply Basic Pay With', 'Additional Amount', 'Remark', 'Created Date', 'Updated Date'];
  return [
    ...(kind === 'deduction' ? ['Deduction Type', 'Staff No', 'Staff Name'] : []),
    'For Month Year', 'Amount', kind === 'allowance' ? 'Additional Amount' : 'AdditionalAmount',
    'Total Amount', 'Created Date', 'Updated Date',
  ];
}

function showAmount(value?: number) {
  return value === undefined ? 'Not used' : money(value);
}

function RegisterCells({ row, kind }: { row: RegisterRow; kind: PayrollAdjustmentKind }) {
  const { employee, typeName } = row;
  const staffNo = employee.staffNo || employee.id;
  if (row.fixed) {
    const { amount, changedAmount, percentageOfBasicPay, multiplyBasicPayWith, additionalAmount, remark, createdAt, updatedAt } = row.entry;
    const isFormula = percentageOfBasicPay !== undefined || multiplyBasicPayWith !== undefined;
    return <>
      <td><strong>{typeName}</strong><span className="person-meta">{employee.name} · {staffNo}</span></td>
      <td>{showAmount(changedAmount ?? (isFormula ? undefined : amount))}</td>
      <td>{percentageOfBasicPay === undefined ? 'Not used' : `${percentageOfBasicPay}%`}</td>
      <td>{multiplyBasicPayWith ?? 'Not used'}</td><td>{money(additionalAmount ?? 0)}</td><td>{remark || 'No remark'}</td>
      <td>{formatPayrollRecordDate(createdAt, 'created')}</td><td>{formatPayrollRecordDate(updatedAt, 'updated')}</td>
    </>;
  }
  const { month, amount, additionalAmount, createdAt, updatedAt, upload } = row.entry;
  return <>
    {kind === 'deduction' && <><td>{typeName}</td><td>{staffNo}</td><td>{employee.name}</td></>}
    <td>{monthTitle(month)}
      {kind === 'allowance' && <span className="person-meta">{employee.name} · {staffNo} · {typeName}</span>}
      {upload && <span className="person-meta">Uploaded · {formatDate(upload.from, dateFormat)} – {formatDate(upload.to, dateFormat)}</span>}
    </td>
    <td>{money(amount)}</td><td>{money(additionalAmount)}</td><td>{money(amount + additionalAmount)}</td>
    <td>{formatPayrollRecordDate(createdAt, 'created')}</td><td>{formatPayrollRecordDate(updatedAt, 'updated')}</td>
  </>;
}

export function PayrollAdjustments({ view }: { view: PayrollAdjustmentView }) {
  const { title, kind, fixed } = views[view];
  const {
    employees, departments, payrollAllowanceTypes, payrollDeductionTypes, payrollAdjustments, payrollGroups, financialYear, payrollPeriodWindow,
    canViewStaffSalary, canManageUsers, isPayrollEmployeeRestricted, saveEmployeePayrollAssignment, removeEmployeePayrollAssignment,
    savePayrollAdjustment, removePayrollAdjustment, toast,
  } = useStore();
  const [filters, setFilters] = useState(emptyFilters);
  const [applied, setApplied] = useState(emptyFilters);
  const [action, setAction] = useState<Action | null>(null);
  const catalog = kind === 'allowance' ? payrollAllowanceTypes : payrollDeductionTypes;
  const staff = employees.filter(employee => !isPayrollEmployeeRestricted(employee));
  const staffById = new Map(staff.map(employee => [employee.id, employee]));
  const typesById = new Map(catalog.map(type => [type.id, type.name]));
  const staffOptions = staff.map(employee => ({ value: employee.id, label: `${employee.staffNo || employee.id} · ${employee.name}` }));
  const typeOptions = catalog.map(type => ({ value: type.id, label: type.name }));
  const periods = payrollPeriods(payrollPeriodWindow ?? financialYear ?? demoPayrollWindow);
  const defaultMonth = periods.find(item => item.period === DEMO_DATE.slice(0, 7))?.period ?? periods[0]?.period ?? DEMO_DATE.slice(0, 7);
  const months = new Set([defaultMonth, ...periods.map(item => item.period), ...payrollGroups.map(group => group.period),
    ...payrollAdjustments.map(entry => entry.month)]);
  const monthOptions = Array.from(months).filter(value => isCalendarDate(`${value}-01`))
    .sort((a, b) => b.localeCompare(a)).map(value => ({ value, label: monthTitle(value) }));
  const records: RegisterRow[] = !canViewStaffSalary ? [] : fixed ? staff.flatMap(employee => {
    const assignments = kind === 'allowance' ? employee.allowanceAssignments : employee.deductionAssignments;
    return (assignments ?? []).map(entry => ({ employee, entry, id: JSON.stringify([employee.id, entry.typeId]), fixed: true,
      typeName: typesById.get(entry.typeId) ?? entry.typeId }));
  }) : payrollAdjustments.flatMap(entry => {
    const employee = staffById.get(entry.employeeId);
    return employee && entry.kind === kind ? [{ employee, entry, id: entry.id, fixed: false,
      typeName: typesById.get(entry.typeId) ?? entry.typeId }] : [];
  });
  const matching = records.filter(row => (!applied.employeeId || row.employee.id === applied.employeeId)
    && (!applied.department || row.employee.department === applied.department)
    && (!applied.typeId || row.entry.typeId === applied.typeId)
    && (!applied.month || row.fixed || row.entry.month === applied.month));
  const paging = usePagination(matching, JSON.stringify(applied), 10);
  const selected = action && 'id' in action ? records.find(row => row.id === action.id) : undefined;
  const columns = registerColumns(kind, fixed);
  const monthlyEntry = selected?.fixed === false ? selected.entry : undefined;
  const recurringEntry = selected?.fixed === true ? selected.entry : undefined;
  const staffField: ProfileFormField = { name: 'employeeId', label: 'Staff No', searchable: true, required: true, options: staffOptions };
  const fields: ProfileFormField[] = fixed
    ? [...(recurringEntry ? [] : [staffField]), ...fixedPayrollFields(kind, catalog, true)]
    : [staffField, { name: 'typeId', label: `${kind === 'allowance' ? 'Allowance' : 'Deduction'} Type`, required: true, searchable: true, options: typeOptions },
      { name: 'month', label: 'For Month Year', required: true, searchable: true, options: monthOptions },
      { name: 'amount', label: 'Amount', required: kind !== 'allowance' || !catalog.some(type => type.allowanceAmount !== undefined), ...payrollMoneyInput },
      { name: 'additionalAmount', label: 'Additional Amount', ...payrollMoneyInput }];

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setApplied(filters);
  }

  function save(values: Record<string, string>) {
    const typeAmount = kind === 'allowance' ? catalog.find(type => type.id === values.typeId)?.allowanceAmount : undefined;
    if (fixed && !values.amount && typeAmount === undefined && !values.changedAmount && !values.percentageOfBasicPay && !values.multiplyBasicPayWith) {
      return 'Enter a fixed amount or a basic pay calculation.';
    }
    if (!fixed && !values.amount && typeAmount === undefined) return 'Enter an amount.';
    const error = fixed
      ? saveEmployeePayrollAssignment(selected?.employee.id ?? values.employeeId, kind, fixedPayrollDraft(values, undefined, typeAmount), recurringEntry?.typeId)
      : savePayrollAdjustment({ kind, employeeId: values.employeeId, typeId: values.typeId, month: values.month,
        amount: values.amount ? Number(values.amount) : typeAmount ?? 0, additionalAmount: Number(values.additionalAmount) }, monthlyEntry?.id);
    if (!error) {
      setFilters(emptyFilters);
      setApplied(emptyFilters);
      paging.setPage(1);
      toast(`${title} saved.`);
    }
    return error;
  }

  function remove() {
    if (!selected) return 'Payroll entry could not be found.';
    const error = selected.fixed ? removeEmployeePayrollAssignment(selected.employee.id, kind, selected.entry.typeId)
      : removePayrollAdjustment(selected.id);
    if (!error) toast(`${title} deleted.`);
    return error;
  }

  function changeOpen(open: boolean) {
    if (!open) setAction(null);
  }

  return <>
    <div className="page-heading">
      <h1 className="page-title">{title}</h1>
      {canManageUsers && canViewStaffSalary && <Button type="button" onClick={() => setAction({ kind: 'add' })} disabled={!catalog.length || !staff.length}>
        <Plus size={16} aria-hidden="true" /> Add
      </Button>}
    </div>
    {!canViewStaffSalary ? <section className="panel"><EmptyState title="Salary information is hidden" description="Salary visibility is set in Manage Data Access Level." /></section>
      : <>
        {!catalog.length && <p className="panel mb-4 p-4 text-sm">Add a {kind} type in <a className="font-semibold text-brand underline" href="#/settings/payroll">Payroll settings</a> to create an entry.</p>}
        <form onSubmit={applyFilters} aria-label={`${title} filters`} className="panel mb-4 grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-4">
          <SearchableComboboxField id="payroll-adjustment-staff" label="Staff No" value={filters.employeeId}
            options={[{ value: '', label: 'All staff' }, ...staffOptions]} onValueChange={employeeId => setFilters({ ...filters, employeeId })} />
          <SearchableComboboxField id="payroll-adjustment-department" label="Department" value={filters.department}
            options={[{ value: '', label: 'All departments' }, ...departments.map(value => ({ value, label: value }))]}
            onValueChange={department => setFilters({ ...filters, department })} />
          <SearchableComboboxField id="payroll-adjustment-type" label={`${kind === 'allowance' ? 'Allowance' : 'Deduction'} Type`} value={filters.typeId}
            options={[{ value: '', label: 'All types' }, ...typeOptions]} onValueChange={typeId => setFilters({ ...filters, typeId })} />
          {!fixed && <SearchableComboboxField id="payroll-adjustment-month" label="For Month Year" value={filters.month}
            options={[{ value: '', label: 'All payroll months' }, ...monthOptions]} onValueChange={month => setFilters({ ...filters, month })} />}
          <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-4">
            <Button type="submit">Search</Button>
            <Button type="button" variant="outline" onClick={() => { setFilters(emptyFilters); setApplied(emptyFilters); }}>Clear</Button>
          </div>
        </form>
        <section className="panel">
          <div className="panel-header"><h2 className="panel-title">{title} Listing</h2><span className="text-xs text-muted">{paging.total} entries</span></div>
          {paging.total ? <>
            <div className="table-wrap" role="region" aria-label={`${title} results`} tabIndex={0}>
              <table className="data-table" aria-label={`${title} Listing`}>
                <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>{paging.items.map(row => <tr key={row.id}>
                  <RegisterCells row={row} kind={kind} />
                  <td><div className="flex items-center gap-1">
                    <Button type="button" size="sm" variant="ghost" onClick={() => setAction({ kind: 'view', id: row.id })}>View staff</Button>
                    {canManageUsers && <>
                      {(row.fixed || !row.entry.upload) && <Button type="button" size="sm" variant="ghost"
                        onClick={() => setAction({ kind: 'edit', id: row.id })}>Edit</Button>}
                      <Button type="button" size="sm" variant="ghost" onClick={() => setAction({ kind: 'delete', id: row.id })}>Delete</Button>
                    </>}
                  </div></td>
                </tr>)}</tbody>
              </table>
            </div>
            <Pagination {...paging} />
          </> : <EmptyState title="No matching entries" description="Add an entry or clear the filters to see more records." />}
        </section>
      </>}
    <ProfileEditor open={action?.kind === 'add' || (action?.kind === 'edit' && !!selected)} onOpenChange={changeOpen}
      title={`${action?.kind === 'edit' ? 'Edit' : 'Add'} ${title}`} description={selected?.employee.name ?? title} fields={fields}
      values={fixed ? { employeeId: selected?.employee.id ?? applied.employeeId, ...fixedPayrollValues(recurringEntry) } : {
        employeeId: monthlyEntry?.employeeId ?? applied.employeeId,
        typeId: monthlyEntry?.typeId ?? applied.typeId,
        month: monthlyEntry?.month ?? (applied.month || defaultMonth),
        amount: monthlyEntry?.amount.toString() ?? '',
        additionalAmount: monthlyEntry?.additionalAmount.toString() ?? '',
      }}
      saveLabel={action?.kind === 'edit' ? 'Update' : 'Save'} onSave={save} />
    <ProfileRemoveDialog open={action?.kind === 'delete' && !!selected} onOpenChange={changeOpen} title={`Delete ${title}`}
      description={`Delete ${selected?.typeName ?? 'this entry'} for ${selected?.employee.name ?? 'this employee'}?`} removeLabel="Delete" onRemove={remove} />
    <Modal open={action?.kind === 'view' && !!selected} onOpenChange={changeOpen} title={`${title} Details`} description={selected?.typeName ?? ''}>
      {selected && <StaffAdjustmentDetail row={selected} />}
    </Modal>
  </>;
}

function StaffAdjustmentDetail({ row }: { row: RegisterRow }) {
  const { employee } = row;
  const additional = row.entry.additionalAmount ?? 0;
  const total = row.fixed ? payrollAssignmentAmount(row.entry, employee.salary, row.entry.targetDate ?? row.entry.startDate ?? DEMO_DATE)
    : row.entry.amount + additional;
  const amount = total === undefined ? undefined : total - additional;
  return <div className="space-y-4">
    {row.fixed && (row.entry.startDate || row.entry.targetDate) && <p className="text-sm text-ink/70">
      {row.entry.startDate && <>Start Date {formatDate(row.entry.startDate, dateFormat)} </>}
      {row.entry.targetDate && <>Target Date {formatDate(row.entry.targetDate, dateFormat)}</>}
    </p>}
    {!row.fixed && <p className="text-sm text-ink/70">{monthTitle(row.entry.month)}</p>}
    <div className="table-wrap" role="region" aria-label="Staff adjustment details" tabIndex={0}>
      <table className="data-table">
        <thead><tr>{['Staff No', 'Staff Name', 'Currency', 'Basic Pay', 'Amount', 'Additional Amount', 'Total Amount'].map(column =>
          <th key={column} scope="col">{column}</th>)}</tr></thead>
        <tbody><tr><td>{employee.staffNo || employee.id}</td><td>{employee.name}</td><td>MMK</td><td>{money(employee.salary)}</td>
          <td>{showAmount(amount)}</td><td>{money(additional)}</td><td>{showAmount(total)}</td></tr></tbody>
      </table>
    </div>
    <Button asChild variant="outline" size="sm"><a href={`#/${employeeProfilePath(employee.id)}`}>Employee profile</a></Button>
  </div>;
}
