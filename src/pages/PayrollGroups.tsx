import { useRef, useState, type FormEvent } from 'react';
import { ArrowDownToLine, ArrowLeft, ArrowUpRight, FileCheck2, Plus, Search, Send, Trash2, UserPlus } from 'lucide-react';
import { DepartmentCoveragePicker } from '../components/DepartmentCoveragePicker';
import { Avatar, Badge, Button, EmptyState, Modal } from '../components/ui';
import { Checkbox } from '../components/ui/checkbox';
import { DateRangePicker, type DateRangeValue } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { Pagination, usePagination } from '../components/pagination';
import { DEMO_DATE, employeePayrollBreakdown, isPayrollGroupEmployeeEligible, money, payrollGroupDateRange, type PayrollGeneratedRow, type PayrollGroup } from '../data';
import { getAttendanceRecords } from '../attendanceRecords';
import { downloadCsv } from '../lib/utils';
import { payrollAttendanceDays } from '../payrollAttendance';
import { myanmarPayrollTaxPolicy } from '../payrollTax';
import { formatPayrollAmount } from '../payrollProcess';
import { useStore } from '../store';
import { PayrollIncomeTaxDialog } from './PayrollIncomeTaxDialog';

type PayrollDraftRow = Pick<PayrollGeneratedRow,
  'employeeId' | 'name' | 'role' | 'department' | 'salary' | 'allowance' | 'deduction' | 'allowanceItems' | 'deductionItems'>;

const payrollStatusTone = { Draft: 'orange', Generated: 'green', Published: 'purple' } as const;

const taxBasis = 'The Myanmar resident demo estimate uses the end date’s payroll month. Recurring pay is projected for eligible ongoing staff. Final pay uses actual tax-year earnings and prior withholding when complete payroll history is available. Missing history, applicable midyear hires and unsupported tax years require review.';
const attendanceBasis = 'Late deductions use recorded late minutes. Unpaid leave deductions use approved unpaid workdays. The demo applies these deductions after estimated income tax.';
const legacyAttendanceBasis = 'Late arrivals and unpaid leave are shown for review in this saved payroll.';
const activityColumns = [
  { key: 'lateArrivals', label: 'Late arrivals' },
  { key: 'approvedLeaveDays', label: 'Approved leave (days)' },
  { key: 'unpaidLeaveDays', label: 'Unpaid leave (days)' },
  { key: 'overtimeHours', label: 'Approved overtime (hours)' },
] as const;
const deductionUnitColumns = [
  { key: 'lateMinutes', label: 'Late minutes' },
  { key: 'unpaidLeaveWorkDays', label: 'Unpaid leave workdays' },
] as const;
const tableActivityColumns = [...activityColumns, ...deductionUnitColumns];
const generatedPayColumns = [
  { key: 'overtimePay', name: 'Overtime pay (MMK)', type: 'Allowance', tone: 'green' },
  { key: 'lateDeduction', name: 'Late deduction', type: 'Deduction', tone: 'orange' },
  { key: 'unpaidLeaveDeduction', name: 'Unpaid leave deduction', type: 'Deduction', tone: 'orange' },
] as const;
const [overtimePayColumn, ...deductionPayColumns] = generatedPayColumns;
const supplementalPayColumns = [
  { key: 'bonus', name: 'Bonus', showZero: false },
  { key: 'loan', name: 'Loan', showZero: false },
  { key: 'saving', name: 'Saving', showZero: false },
  { key: 'ssbEmployee', name: 'SSB', showZero: true },
  { key: 'ssbEmployer', name: 'Employer SSB', showZero: true },
] as const;
type SupplementalPayColumn = typeof supplementalPayColumns[number];

function showsSupplementalPay(row: PayrollGeneratedRow, { key, showZero }: SupplementalPayColumn) {
  return showZero ? row[key] !== undefined : Boolean(row[key]);
}
type ActivityColumn = typeof tableActivityColumns[number]['key'];
type GeneratedPayColumn = typeof generatedPayColumns[number]['key'];
const formatPeriod = (period: string) => new Date(`${period}-01T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const payrollDateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const defaultPayrollRange = () => payrollGroupDateRange({ period: DEMO_DATE.slice(0, 7) });

function formatPayrollRange({ from, to }: DateRangeValue) {
  return payrollDateFormat.formatRange(new Date(`${from}T00:00:00Z`), new Date(`${to}T00:00:00Z`));
}

const displayEstimate = (amount: number | null) => amount === null ? 'Needs review' : formatPayrollAmount(amount);
const activityNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

function displayActivity(key: ActivityColumn, value: number | null | undefined, total = false) {
  if (value === undefined) return 'Not recorded';
  if (value === null) return key === 'lateArrivals' || key === 'lateMinutes' ? (total ? 'Incomplete' : 'No records') : 'Needs review';
  return activityNumber.format(value);
}

function displayGeneratedPay(key: GeneratedPayColumn, amount: number | null | undefined) {
  if (amount === undefined) return 'Not recorded';
  if (amount === null) return key === 'overtimePay' ? 'Needs review' : 'Rate not set';
  return money(amount);
}

function displayDeductionRate(amount: number | null, unit: 'minute' | 'workday') {
  return amount === null ? 'Rate not set' : `${money(amount)} MMK/${unit}`;
}

function sumGeneratedPay(rows: readonly PayrollGeneratedRow[], key: GeneratedPayColumn) {
  const amounts = rows.map(row => row[key]);
  if (amounts.includes(null)) return null;
  if (amounts.every(amount => amount === undefined)) return undefined;
  return amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0);
}

function sumGeneratedColumn(rows: readonly PayrollGeneratedRow[], key: ActivityColumn | 'grossPay' | 'incomeTax' | 'netPay') {
  const values = rows.map(row => row[key]);
  if (values.includes(null)) return null;
  if (values.includes(undefined)) return undefined;
  return values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
}

function formatBreakdown(items: PayrollGeneratedRow['allowanceItems']) {
  return items?.map(item => `${item.name} (${item.amount} MMK)`).join(' | ') ?? '';
}

const payrollItemKinds = [
  { type: 'Allowance', tone: 'green', itemsKey: 'allowanceItems', totalKey: 'allowance', monthlyName: 'Monthly allowance', monthlyHeading: 'Normal allowance' },
  { type: 'Deduction', tone: 'orange', itemsKey: 'deductionItems', totalKey: 'deduction', monthlyName: 'Monthly deduction', monthlyHeading: 'Monthly deduction' },
] as const;

function payrollItemColumns(rows: readonly PayrollDraftRow[]) {
  return payrollItemKinds.flatMap(kind => {
    const columns = new Map<string, { key: string; name: string; type: typeof kind.type; tone: typeof kind.tone; amounts: Map<string, number> }>();
    function addAmount(key: string, name: string, employeeId: string, amount: number) {
      let column = columns.get(key);
      if (!column) {
        column = { key: `${kind.type}:${key}`, name, type: kind.type, tone: kind.tone, amounts: new Map() };
        columns.set(key, column);
      }
      column.amounts.set(employeeId, (column.amounts.get(employeeId) ?? 0) + amount);
    }

    for (const row of rows) {
      const items = row[kind.itemsKey];
      if (!items?.length) {
        addAmount('saved-total', `${kind.type} total`, row.employeeId, row[kind.totalKey]);
        continue;
      }
      items.forEach((item, index) => {
        const monthly = index === 0 && item.name === kind.monthlyName;
        addAmount(monthly ? 'monthly' : `item:${item.name}`, monthly ? kind.monthlyHeading : item.name, row.employeeId, item.amount);
      });
    }

    const monthly = columns.get('monthly');
    if (monthly && columns.has(`item:${monthly.name}`)) monthly.name = `${monthly.name} (profile)`;
    return [...columns.values()];
  });
}

export function PayrollGroupsPage({ initialGroupId = null }: { initialGroupId?: string | null } = {}) {
  const { payrollGroups, departments, employees, settings, createPayrollGroup, deletePayrollGroup, canManageUsers } = useStore();
  const [selectedId, setSelectedId] = useState(initialGroupId);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [dateRange, setDateRange] = useState<DateRangeValue | undefined>(defaultPayrollRange);
  const [coverage, setCoverage] = useState<string[]>([]);
  const [approverId, setApproverId] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const selected = payrollGroups.find(group => group.id === selectedId);
  const deleteTarget = payrollGroups.find(group => group.id === deleteId);
  const query = search.trim().toLowerCase();
  const filtered = payrollGroups.filter(group => {
    const range = payrollGroupDateRange(group);
    return [group.name, group.period, group.status, formatPeriod(group.period), range.from, range.to, formatPayrollRange(range)]
      .join(' ').toLowerCase().includes(query);
  });
  const paging = usePagination(filtered, query);
  const approverOptions = employees.map(employee => ({ value: employee.id, label: `${employee.name} · ${employee.id}` }));

  function openCreateGroup() {
    setError('');
    setDateRange(defaultPayrollRange());
    setCoverage([]);
    setApproverId('');
    setCreateOpen(true);
  }

  function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dateRange) return setError('Select a payroll date range.');
    const values = new FormData(event.currentTarget);
    const result = createPayrollGroup({
      name: String(values.get('name') ?? ''),
      ...dateRange,
      notes: String(values.get('notes') ?? ''),
      departments: coverage,
      approverId,
    });
    if ('error' in result) return setError(result.error);
    setCreateOpen(false);
    setSelectedId(result.id);
  }

  const deleteDialog = canManageUsers && deleteTarget && <DeletePayrollGroupDialog key={deleteTarget.id} group={deleteTarget}
    onClose={() => setDeleteId(null)} onDelete={confirmation => {
      const failure = deletePayrollGroup(deleteTarget.id, confirmation);
      if (!failure) {
        setDeleteId(null);
        if (selectedId === deleteTarget.id) setSelectedId(null);
      }
      return failure;
    }} />;

  if (selected) return <>
    <PayrollGroupDetails key={selected.id} group={selected} onBack={() => setSelectedId(null)}
      onDelete={canManageUsers ? () => setDeleteId(selected.id) : undefined} />
    {deleteDialog}
  </>;

  return <>
    <div className="page-heading flex-wrap">
      <h1 className="page-title">Payroll</h1>
      {canManageUsers && <Button onClick={openCreateGroup}><Plus size={16} />Create group</Button>}
    </div>
    <section className="panel" aria-labelledby="payroll-groups-title">
      <div className="panel-header">
        <h2 className="panel-title" id="payroll-groups-title">Payroll groups</h2>
      </div>
      {payrollGroups.length > 0 && <div className="toolbar">
        <label className="relative w-full sm:max-w-80">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input aria-label="Search payroll groups" className="input pl-9" placeholder="Search payroll groups…" value={search}
            onChange={event => setSearch(event.target.value)} />
        </label>
      </div>}
      {filtered.length > 0 ? <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Payroll group</th><th>Date range</th><th>Employees</th><th>Status</th>
            {canManageUsers && <th><span className="sr-only">Actions</span></th>}
          </tr></thead>
          <tbody>{paging.items.map(group => <tr key={group.id}>
            <td><button type="button" className="text-button text-left" onClick={() => setSelectedId(group.id)}>
              {group.name}<ArrowUpRight size={14} className="shrink-0" aria-hidden="true" />
            </button></td>
            <td>{formatPayrollRange(payrollGroupDateRange(group))}<span className="person-meta">{formatPeriod(group.period)}</span></td>
            <td>{group.employeeIds.length}</td>
            <td><Badge tone={payrollStatusTone[group.status]}>{group.status}</Badge></td>
            {canManageUsers && <td><Button type="button" size="icon" variant="ghost" className="text-red-700"
              aria-label={`Delete payroll group ${group.name}`} onClick={() => setDeleteId(group.id)}><Trash2 size={16} /></Button></td>}
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState title={payrollGroups.length ? 'No matching groups' : 'No payroll groups yet'}
        description={payrollGroups.length ? 'Try another search.' : canManageUsers ? 'Create a group to start a payroll draft.' : 'Payroll groups will appear here when available.'} />}
      <Pagination {...paging} />
    </section>
    <Modal open={createOpen} onOpenChange={setCreateOpen} title="Create payroll group"
      description="The date range selects attendance, leave, and overtime records. The end date sets the month for salary and tax.">
      <form className="modal-form" onSubmit={createGroup}>
        <div className="form-grid">
          <label className="field">Payroll group name<input className="input" name="name" required maxLength={100} autoFocus /></label>
          <div className="field">
            <span>Payroll date range</span>
            <DateRangePicker label="Payroll date range" value={dateRange} placeholder="Choose payroll dates" className="w-full"
              onValueChange={range => { setDateRange(range); setError(''); }} />
          </div>
        </div>
        <DepartmentCoveragePicker company={settings.company} departments={departments} value={coverage}
          onValueChange={value => { setCoverage(value); setError(''); }} />
        <SearchableComboboxField id="payroll-group-approver" label="Approver" options={approverOptions} value={approverId}
          onValueChange={value => { setApproverId(value); setError(''); }} required />
        <label className="field">Notes<textarea className="input resize-y" name="notes" rows={3} maxLength={500} /></label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
          <Button type="submit" disabled={!dateRange || !coverage.length || !approverId}>Create group</Button>
        </div>
      </form>
    </Modal>
    {deleteDialog}
  </>;
}

function DeletePayrollGroupDialog({ group, onClose, onDelete }: {
  group: PayrollGroup;
  onClose: () => void;
  onDelete: (confirmation: string) => string | null;
}) {
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const matchesGroup = confirmation === group.name;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!matchesGroup) return setError('Retype the payroll group name exactly as shown.');
    const failure = onDelete(confirmation);
    if (failure) setError(failure);
  }

  return <Modal open onOpenChange={open => { if (!open) onClose(); }} title="Delete payroll group"
    description="Deleting a group removes its saved payroll records. Retype the group name exactly as shown to continue.">
    <form className="modal-form" onSubmit={submit}>
      <p className="break-words text-sm font-semibold">{group.name}</p>
      <label className="field">Retype payroll group name
        <input className="input" value={confirmation} required autoComplete="off" autoCapitalize="none" spellCheck={false}
          onChange={event => { setConfirmation(event.target.value); setError(''); }} />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="modal-actions">
        <Button type="button" variant="outline" autoFocus onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="danger" disabled={!matchesGroup}>Delete group</Button>
      </div>
    </form>
  </Modal>;
}

function PayrollGroupDetails({ group, onBack, onDelete }: { group: PayrollGroup; onBack: () => void; onDelete?: () => void }) {
  const { employees, settings, payrollAllowanceTypes, payrollDeductionTypes, payrollAdjustments, canManageUsers, isWorkspaceAdmin,
    attendanceShifts, attendanceRequests, attendanceDayEndRecords,
    canViewStaffSalary, isPayrollEmployeeRestricted, setPayrollGroupEmployees, generatePayrollGroup, publishPayrollGroup, toast } = useStore();
  const [search, setSearch] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [error, setError] = useState('');
  const [payslip, setPayslip] = useState<PayrollGeneratedRow | null>(null);
  const [incomeTaxRow, setIncomeTaxRow] = useState<PayrollGeneratedRow | null>(null);
  const incomeTaxTrigger = useRef<HTMLButtonElement>(null);
  const hasPayroll = group.status !== 'Draft';
  const canPublish = group.status === 'Generated' && canManageUsers;
  const canEdit = !hasPayroll && canManageUsers;
  const showsDraftCoverage = !hasPayroll && group.departments !== undefined;
  const canSelect = canEdit && showsDraftCoverage;
  const dateRange = payrollGroupDateRange(group);
  const selectedIds = new Set(group.employeeIds);
  const payrollEmployees = employees.filter(employee => !isPayrollEmployeeRestricted(employee));
  const draftAttendance = !hasPayroll && canViewStaffSalary && payrollAllowanceTypes.some(type => type.payMethod === 'Multiply By Attendance Day')
    ? getAttendanceRecords(payrollEmployees, attendanceShifts, attendanceRequests, attendanceDayEndRecords)
      .filter(record => record.date >= dateRange.from && record.date <= dateRange.to)
    : [];
  const eligibleIds = new Set(payrollEmployees.filter(employee => isPayrollGroupEmployeeEligible(employee, dateRange.to, group.departments))
    .map(employee => employee.id));
  const employeeOptions = payrollEmployees.filter(employee => !selectedIds.has(employee.id) && isPayrollGroupEmployeeEligible(employee, dateRange.to))
    .map(employee => ({ value: employee.id, label: `${employee.name} · ${employee.id}` }));
  const approver = employees.find(employee => employee.id === group.approverId);
  const approverLabel = approver ? `${approver.name} · ${approver.id}` : group.approverId;
  const draftRows: PayrollDraftRow[] = payrollEmployees.filter(employee => selectedIds.has(employee.id)
    || (showsDraftCoverage && eligibleIds.has(employee.id))).map(employee => ({
    employeeId: employee.id, name: employee.name, department: employee.department, role: employee.role,
    salary: employee.salary, ...employeePayrollBreakdown(employee, payrollAllowanceTypes, payrollDeductionTypes, {
      period: group.period, from: dateRange.from, to: dateRange.to, adjustments: payrollAdjustments,
      attendanceDays: payrollAttendanceDays(draftAttendance.filter(record => record.employeeId === employee.id && record.date >= employee.joined)),
    }),
  }));
  const rows: (PayrollDraftRow | PayrollGeneratedRow)[] = hasPayroll ? group.rows : draftRows;
  const supplementalColumns = hasPayroll && canViewStaffSalary
    ? supplementalPayColumns.filter(column => group.rows.some(row => showsSupplementalPay(row, column))) : [];
  const itemColumns = canViewStaffSalary ? payrollItemColumns(rows) : [];
  const tablePayColumns = hasPayroll && canViewStaffSalary ? [
    ...itemColumns.filter(column => column.type === 'Allowance'),
    overtimePayColumn,
    ...itemColumns.filter(column => column.type === 'Deduction'),
    ...deductionPayColumns,
  ] : itemColumns;
  const query = search.trim().toLowerCase();
  const filtered = rows.filter(row => [row.name, row.employeeId, row.department, row.role].join(' ').toLowerCase().includes(query));
  const selectable = filtered.filter(row => eligibleIds.has(row.employeeId));
  const selectedMatches = selectable.filter(row => selectedIds.has(row.employeeId)).length;
  const selectedRows = showsDraftCoverage ? filtered.filter(row => selectedIds.has(row.employeeId)) : filtered;
  const paging = usePagination(filtered, `${group.status}|${query}`);
  const period = formatPeriod(group.period);
  const rangeLabel = formatPayrollRange(dateRange);
  const taxPolicy = myanmarPayrollTaxPolicy(group.period);
  const rates = hasPayroll ? group.deductionRates : undefined;
  const attendanceReview = rates ? attendanceBasis : legacyAttendanceBasis;

  function addEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const failure = setPayrollGroupEmployees(group.id, [...group.employeeIds, employeeId]);
    if (failure) return setError(failure);
    setEmployeeId('');
    setError('');
  }

  function removeEmployee(id: string) {
    const failure = setPayrollGroupEmployees(group.id, group.employeeIds.filter(selected => selected !== id));
    setError(failure ?? '');
  }

  function selectEmployees(ids: string[], checked: boolean) {
    const next = new Set(group.employeeIds);
    for (const id of ids) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    setError(setPayrollGroupEmployees(group.id, [...next]) ?? '');
  }

  function generatePayroll() {
    const failure = generatePayrollGroup(group.id);
    setError(failure ?? '');
    if (!failure) setSearch('');
  }

  function exportPayroll(records: readonly PayrollGeneratedRow[], filename: string) {
    if (!canViewStaffSalary) return;
    const isPayslip = filename.startsWith('payslip');
    const exportColumns = isPayslip ? supplementalColumns.filter(column => column.key !== 'ssbEmployer') : supplementalColumns;
    downloadCsv(filename, [
      ['Payroll group', group.name],
      ['Period', period],
      ['Date range start', dateRange.from],
      ['Date range end', dateRange.to],
      ...(group.departments ? [['Departments covered', group.departments.join(', ')]] : []),
      ...(approverLabel ? [['Approver', approverLabel]] : []),
      ['Tax basis', taxBasis],
      ['Attendance review', attendanceReview],
      ...(rates ? [
        ['Late deduction rate (MMK/minute)', rates.latePerMinute ?? 'Rate not set'],
        ['Unpaid leave deduction rate (MMK/workday)', rates.unpaidLeavePerDay ?? 'Rate not set'],
      ] : []),
      ...(taxPolicy ? [['Tax reference', taxPolicy.sourceUrl]] : []),
      ['Staff No', 'Employee', 'Department', 'Position', 'Basic pay (MMK)', 'Actual Pay (MMK)', 'Allowance (MMK)', 'Deduction (MMK)', 'Insurance (MMK)',
        'Gross pay (MMK)', 'Estimated income tax (MMK)', 'Estimated net pay (MMK)', ...activityColumns.map(column => column.label), overtimePayColumn.name,
        'Allowance breakdown', 'Deduction breakdown', ...itemColumns.map(column => `${column.name} (${column.type}, MMK)`),
        ...deductionUnitColumns.map(column => column.label), ...deductionPayColumns.map(column => `${column.name} (MMK)`),
        ...exportColumns.map(column => `${column.name} (MMK)`)],
      ...records.map(row => [
        row.employeeId, row.name, row.department, row.role, row.salary, row.actualPay ?? row.salary, row.allowance,
        row.deduction, row.insurance ?? 0, row.grossPay ?? 'Needs review',
        row.incomeTax ?? 'Needs review', row.netPay ?? 'Needs review',
        ...activityColumns.map(({ key }) => row[key] ?? displayActivity(key, row[key])),
        row.overtimePay ?? displayGeneratedPay('overtimePay', row.overtimePay),
        formatBreakdown(row.allowanceItems), formatBreakdown(row.deductionItems),
        ...itemColumns.map(column => column.amounts.get(row.employeeId) ?? 0),
        ...deductionUnitColumns.map(({ key }) => row[key] ?? displayActivity(key, row[key])),
        ...deductionPayColumns.map(({ key }) => row[key] ?? displayGeneratedPay(key, row[key])),
        ...exportColumns.map(({ key, showZero }) => row[key] ?? (showZero ? 'Not recorded' : 0)),
      ]),
    ]);
    toast(isPayslip ? 'Payslip preview exported.' : 'Payroll exported.');
  }

  const totalSalary = selectedRows.reduce((total, row) => total + row.salary, 0);
  const generatedFiltered = filtered.filter((row): row is PayrollGeneratedRow => 'incomeTax' in row);
  const totalGross = sumGeneratedColumn(generatedFiltered, 'grossPay');
  const totalTax = sumGeneratedColumn(generatedFiltered, 'incomeTax');
  const totalNet = sumGeneratedColumn(generatedFiltered, 'netPay');

  return <>
    <button type="button" onClick={onBack} className="text-button mb-4"><ArrowLeft size={15} />Back to payroll groups</button>
    <div className="page-heading flex-wrap">
      <div className="min-w-0">
        <h1 className="page-title break-words">{group.name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted">
          <span>{rangeLabel}</span><Badge tone={payrollStatusTone[group.status]}>{group.status}</Badge>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {canPublish && <Button type="button" onClick={() => setError(publishPayrollGroup(group.id) ?? '')}>
          <Send size={16} />Publish payslips
        </Button>}
        {hasPayroll ? canViewStaffSalary && <Button variant={canPublish ? 'outline' : 'default'}
          onClick={() => exportPayroll(generatedFiltered, `payroll-${group.period}.csv`)} disabled={!generatedFiltered.length}>
          <ArrowDownToLine size={16} />Export payroll
        </Button> : canEdit && <Button onClick={generatePayroll} disabled={!group.employeeIds.length}><FileCheck2 size={16} />Generate payroll</Button>}
        {onDelete && <Button type="button" variant="outline" className="text-red-700" aria-label={`Delete payroll group ${group.name}`}
          onClick={onDelete}><Trash2 size={16} />Delete group</Button>}
      </div>
    </div>
    {(group.departments || approverLabel || group.payType) && <dl className="mb-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
      {group.departments && <div className="min-w-0">
        <dt className="text-xs font-semibold text-muted">Departments covered</dt>
        <dd className="break-words">{group.departments.join(', ')}</dd>
      </div>}
      {approverLabel && <div className="min-w-0">
        <dt className="text-xs font-semibold text-muted">Approver</dt>
        <dd className="break-words">{approverLabel}</dd>
      </div>}
      {group.payType && <div><dt className="text-xs font-semibold text-muted">Pay Type</dt><dd>{group.payType}</dd></div>}
    </dl>}
    {group.notes && <p className="mb-4 whitespace-pre-wrap break-words text-sm text-muted">{group.notes}</p>}
    {!canViewStaffSalary && <p className="mb-4 text-sm text-ink/70">Salary information is hidden for this account.</p>}
    {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <section className="panel">
      {canEdit && !showsDraftCoverage && <form className="toolbar flex-wrap items-end" onSubmit={addEmployee}>
        <SearchableComboboxField id="payroll-group-employee" label="Employee" options={employeeOptions} value={employeeId}
          onValueChange={setEmployeeId} required className="w-full sm:max-w-xs" />
        <Button type="submit" variant="outline" disabled={!employeeId}><UserPlus size={16} />Add employee</Button>
        {isWorkspaceAdmin && <a className="text-sm font-semibold text-brand hover:underline" href="#/settings/payroll">Configure deduction rates</a>}
      </form>}
      {(rows.length > 0 || (canSelect && isWorkspaceAdmin)) && <div className="toolbar">
        {rows.length > 0 &&
        <label className="relative w-full sm:max-w-80">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input aria-label="Search payroll employees" className="input pl-9" placeholder="Search employees…" value={search}
            onChange={event => setSearch(event.target.value)} />
        </label>}
        {canSelect && isWorkspaceAdmin && <a className="text-sm font-semibold text-brand hover:underline" href="#/settings/payroll">Configure deduction rates</a>}
      </div>}
      <div className="table-wrap focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
        role="region" aria-label={hasPayroll ? 'Generated payroll table' : 'Draft payroll table'} tabIndex={0}>
        <table className="data-table min-w-max">
        <thead><tr>
          {canSelect && <th scope="col">
            <Checkbox aria-label="Select all employees" disabled={!selectable.length}
              checked={selectedMatches ? (selectedMatches === selectable.length ? true : 'indeterminate') : false}
              onCheckedChange={checked => selectEmployees(selectable.map(row => row.employeeId), checked === true)} />
          </th>}
          <th>Employee</th>{canViewStaffSalary && <th>Basic pay (MMK)</th>}
          {canViewStaffSalary && hasPayroll && <><th>Actual Pay (MMK)</th><th>Insurance (MMK)</th></>}
          {tablePayColumns.map(column => <th key={column.key} scope="col">
            <div className="flex items-center gap-1.5"><span>{column.name}</span><Badge tone={column.tone}>{column.type}</Badge></div>
          </th>)}
          {supplementalColumns.map(column => <th key={column.key} scope="col">{column.name}</th>)}
          {hasPayroll && <>
            {canViewStaffSalary && <><th>Gross pay (MMK)</th><th>Estimated income tax (MMK)</th><th>Estimated net pay (MMK)</th></>}
            {tableActivityColumns.map(column => <th key={column.key}>{column.label}</th>)}
            {canViewStaffSalary && <th>Payslip</th>}
          </>}
          {canEdit && !showsDraftCoverage && <th><span className="sr-only">Actions</span></th>}
        </tr></thead>
        <tbody>{paging.items.map((row, index) => {
          const generated = 'incomeTax' in row ? row : null;
          return <tr key={row.employeeId}>
            {canSelect && <td><Checkbox aria-label={`Select ${row.name}`} checked={selectedIds.has(row.employeeId)}
              onCheckedChange={checked => selectEmployees([row.employeeId], checked === true)} /></td>}
            <td><div className="person-cell">
              <Avatar name={row.name} index={index} small />
              <div><span className="person-name">{row.name}</span><span className="person-meta">{row.employeeId} · {row.department}</span>
                <span className="person-meta">{row.role}</span>
                {showsDraftCoverage && !eligibleIds.has(row.employeeId) && <span className="person-meta">No longer eligible</span>}
              </div>
            </div></td>
            {canViewStaffSalary && <td className="tabular-nums">{money(row.salary)}</td>}
            {canViewStaffSalary && generated && <><td className="tabular-nums">{money(generated.actualPay ?? generated.salary)}</td>
              <td className="tabular-nums">{money(generated.insurance ?? 0)}</td></>}
            {tablePayColumns.map(column => {
              if (!('amounts' in column)) {
                return <td className="tabular-nums" key={column.key}>{displayGeneratedPay(column.key, generated?.[column.key])}</td>;
              }
              const amount = column.amounts.get(row.employeeId);
              return <td className="tabular-nums" key={column.key}>{money(amount ?? 0)}</td>;
            })}
            {supplementalColumns.map(({ key, showZero }) => <td key={key} className="tabular-nums">
              {showZero && generated?.[key] === undefined ? 'Not recorded' : formatPayrollAmount(generated?.[key] ?? 0)}
            </td>)}
            {generated && <>
              {canViewStaffSalary && <>
              <td className="tabular-nums">{displayEstimate(generated.grossPay)}</td>
              <td className="tabular-nums"><button type="button" aria-haspopup="dialog"
                aria-label={`View income tax details for ${row.name}, ${displayEstimate(generated.incomeTax)}`}
                className="rounded font-semibold text-brand underline decoration-brand/40 underline-offset-4 hover:decoration-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                onClick={event => { incomeTaxTrigger.current = event.currentTarget; setIncomeTaxRow(generated); }}>
                {displayEstimate(generated.incomeTax)}
              </button></td>
              <td className="font-semibold tabular-nums">{displayEstimate(generated.netPay)}</td>
              </>}
              {tableActivityColumns.map(({ key }) => <td className="tabular-nums" key={key}>{displayActivity(key, generated[key])}</td>)}
              {canViewStaffSalary && <td><Button type="button" size="icon" variant="ghost" aria-label={`Preview payslip for ${row.name}`}
                onClick={() => setPayslip(generated)}><ArrowUpRight size={17} /></Button></td>}
            </>}
            {canEdit && !showsDraftCoverage && <td><Button type="button" size="icon" variant="ghost" aria-label={`Remove ${row.name}`}
              onClick={() => removeEmployee(row.employeeId)}><Trash2 size={16} /></Button></td>}
          </tr>;
        })}</tbody>
        {filtered.length > 0 && <tfoot><tr>
          {canSelect && <td />}
          <th scope="row">{query ? 'Filtered total' : 'Total'}</th>
          {canViewStaffSalary && <td className="tabular-nums">{money(totalSalary)}</td>}
          {canViewStaffSalary && hasPayroll && <>
            <td className="tabular-nums">{money(generatedFiltered.reduce((sum, row) => sum + (row.actualPay ?? row.salary), 0))}</td>
            <td className="tabular-nums">{money(generatedFiltered.reduce((sum, row) => sum + (row.insurance ?? 0), 0))}</td>
          </>}
          {tablePayColumns.map(column => {
            const amount = 'amounts' in column
              ? money(selectedRows.reduce((sum, row) => sum + (column.amounts.get(row.employeeId) ?? 0), 0))
              : displayGeneratedPay(column.key, sumGeneratedPay(generatedFiltered, column.key));
            return <td className="tabular-nums" key={column.key}>{amount}</td>;
          })}
          {supplementalColumns.map(column => <td key={column.key} className="tabular-nums">
            {formatPayrollAmount(generatedFiltered.reduce((sum, row) => sum + (row[column.key] ?? 0), 0))}
          </td>)}
          {hasPayroll && <>
            {canViewStaffSalary && <>
              <td className="tabular-nums">{displayEstimate(totalGross ?? null)}</td>
              <td className="tabular-nums">{displayEstimate(totalTax ?? null)}</td>
              <td className="tabular-nums">{displayEstimate(totalNet ?? null)}</td>
            </>}
            {tableActivityColumns.map(({ key }) => <td className="tabular-nums" key={key}>{displayActivity(key, sumGeneratedColumn(generatedFiltered, key), true)}</td>)}
            {canViewStaffSalary && <td />}
          </>}
          {canEdit && !showsDraftCoverage && <td />}
        </tr></tfoot>}
      </table></div>
      {filtered.length === 0 && <EmptyState title={rows.length ? 'No matching employees' : 'No employees in this group'}
        description={rows.length ? 'Try another search.' : showsDraftCoverage ? 'The covered departments have no eligible employees for this payroll period.'
          : canEdit ? 'Select employees to prepare this payroll.' : 'Employees will appear here when added.'} />}
      <Pagination {...paging} />
    </section>
    <PayrollIncomeTaxDialog row={canViewStaffSalary ? incomeTaxRow : null} period={group.period} periodLabel={period}
      taxRateBands={group.status === 'Draft' ? undefined : group.taxRateBands} onClose={() => setIncomeTaxRow(null)}
      restoreFocus={() => incomeTaxTrigger.current?.focus({ preventScroll: true })} />
    <Modal open={canViewStaffSalary && Boolean(payslip)} onOpenChange={open => { if (!open) setPayslip(null); }}
      title="Payslip preview" description={`${group.name} · ${rangeLabel}`}>
      {canViewStaffSalary && payslip && <div className="modal-form">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div><h3 className="text-lg font-semibold">{settings.company}</h3><p className="text-sm text-muted">{settings.office}</p></div>
          <Badge tone="orange">Estimate · MMK</Badge>
        </div>
        <div className="person-cell">
          <Avatar name={payslip.name} />
          <div><span className="person-name">{payslip.name}</span><span className="person-meta">{payslip.employeeId} · {payslip.role}</span></div>
        </div>
        <dl className="space-y-4 text-sm">
          {[
            ['Basic pay', money(payslip.salary)],
            ['Actual Pay', money(payslip.actualPay ?? payslip.salary)],
            ['Allowance', money(payslip.allowance)],
            ...(payslip.allowanceItems ?? []).map(item => [`Allowance · ${item.name}`, money(item.amount)]),
            ...tableActivityColumns.filter(({ key }) => payslip[key] !== undefined)
              .map(({ key, label }) => [label, displayActivity(key, payslip[key])]),
            ['Overtime pay', displayGeneratedPay('overtimePay', payslip.overtimePay)],
            ['Gross pay', displayEstimate(payslip.grossPay)],
            ['Deduction', money(payslip.deduction)],
            ...(payslip.deductionItems ?? []).map(item => [`Deduction · ${item.name}`, money(item.amount)]),
            ...deductionPayColumns.map(({ key, name }) => [name, displayGeneratedPay(key, payslip[key])]),
            ...supplementalColumns.filter(column => column.key !== 'ssbEmployer' && showsSupplementalPay(payslip, column))
              .map(column => [column.name, formatPayrollAmount(payslip[column.key] ?? 0)]),
            ...(rates ? [
              ['Late deduction rate', displayDeductionRate(rates.latePerMinute, 'minute')],
              ['Unpaid leave deduction rate', displayDeductionRate(rates.unpaidLeavePerDay, 'workday')],
            ] : []),
            ['Estimated income tax', displayEstimate(payslip.incomeTax)],
            ['Estimated net pay', displayEstimate(payslip.netPay)],
          ].map(([label, amount], index) => <div className="flex justify-between gap-6" key={`${label}:${index}`}>
            <dt className="text-muted">{label}</dt><dd className="font-semibold tabular-nums">{amount}</dd>
          </div>)}
        </dl>
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={() => setPayslip(null)}>Close</Button>
          <Button type="button" onClick={() => exportPayroll([payslip], `payslip-preview-${payslip.employeeId}-${group.period}.csv`)}>
            <ArrowDownToLine size={16} />Export preview
          </Button>
        </div>
      </div>}
    </Modal>
  </>;
}
