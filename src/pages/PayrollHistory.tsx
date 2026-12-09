import { useState, type FormEvent } from 'react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Pagination, usePagination } from '../components/pagination';
import { EmptyState } from '../components/ui';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { formatDate, payrollGroupDateRange, type PayrollGeneratedRow, type PayrollHistoryRowPatch } from '../data';
import { companyForDepartment, groupIdsForDepartment } from '../organizationGroups';
import { applyPayrollHistoryPatch, demoPayrollWindow, payrollPeriods } from '../payrollProcess';
import { isPayrollTaxAdjustmentAmount, payrollTaxAdjustmentMaximum, payrollTaxAdjustmentMinimum } from '../payrollTaxAdjustments';
import { useStore } from '../store';
import { sortByStaffNumber } from '../lib/staff-order';

const title = 'Update Payroll History';
const amountColumns = [
  { field: 'workingDays', label: 'Working Day(s)' },
  { field: 'allowance', label: 'Allowance' },
  { field: 'bonus', label: 'Bonus' },
  { field: 'overtimePay', label: 'Overtime' },
  { field: 'deduction', label: 'Deduction' },
  { field: 'unpaidLeaveDeduction', label: 'Leave Deduction' },
  { field: 'lateDeduction', label: 'Attendance Deduction' },
  { field: 'loan', label: 'Loan' },
  { field: 'grossPay', label: 'GrossPay' },
  { field: 'incomeTax', label: 'Tax' },
  { field: 'netPay', label: 'Net Pay' },
  { field: 'saving', label: 'Saving' },
  { field: 'totalNetPay', label: 'Total Net Pay' },
] as const;

type AmountField = typeof amountColumns[number]['field'];
type AmountDraft = Partial<Record<keyof PayrollHistoryRowPatch, string>>;
type HistoryQuery = { organization: string; employeeId: string; periodId: string };
type HistoryRecord = { key: string; groupId: string; published: boolean; row: PayrollGeneratedRow };
const emptyQuery: HistoryQuery = { organization: '', employeeId: '', periodId: '' };
const amountFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const monthFormat = { month: 'long', year: 'numeric' } as const;
const shortDateFormat = { day: 'numeric', month: 'short' } as const;

function periodIdFor(range: { from: string; to: string }) {
  return `${range.from}/${range.to}`;
}

function displayedAmounts(row: PayrollGeneratedRow): Record<AmountField, number | null> {
  const saving = row.saving ?? 0;
  return {
    workingDays: row.workingDays ?? null,
    allowance: row.allowance,
    bonus: row.bonus ?? 0,
    overtimePay: row.overtimePay === undefined ? 0 : row.overtimePay,
    deduction: row.deduction - (row.lateDeduction ?? 0) - (row.unpaidLeaveDeduction ?? 0) - (row.loan ?? 0),
    unpaidLeaveDeduction: row.unpaidLeaveDeduction ?? null,
    lateDeduction: row.lateDeduction ?? null,
    loan: row.loan ?? 0,
    grossPay: row.grossPay === null ? null : row.grossPay - row.deduction,
    incomeTax: row.incomeTax,
    netPay: row.netPay === null ? null : row.netPay + saving,
    saving,
    totalNetPay: row.netPay,
  };
}

function amountText(value: number | null) {
  return value === null ? 'Needs review' : amountFormat.format(value);
}

function readAmountDraft(draft: AmountDraft): PayrollHistoryRowPatch | string {
  const patch: PayrollHistoryRowPatch = {};
  for (const { field, label } of amountColumns) {
    if (field === 'netPay' || field === 'totalNetPay') continue;
    const value = draft[field];
    if (value === undefined) continue;
    const parsed = Number(value);
    if (!value.trim() || !Number.isFinite(parsed) || (field === 'incomeTax' && !isPayrollTaxAdjustmentAmount(parsed))) return label;
    patch[field] = parsed;
  }
  return patch;
}

export function PayrollHistoryPage() {
  const { employees, organization, organizationGroups, financialYear, payrollGroups, payrollPeriodWindow, canManageUsers,
    canViewStaffSalary, updatePayrollHistory, toast } = useStore();
  const [query, setQuery] = useState(emptyQuery);
  const [loaded, setLoaded] = useState<HistoryQuery | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Record<string, AmountDraft>>({});
  const [error, setError] = useState('');
  const canUpdate = canManageUsers && canViewStaffSalary;
  const savedGroups = payrollGroups.filter(group => group.status !== 'Draft');
  const periods = new Map([
    ...payrollPeriods(payrollPeriodWindow ?? financialYear ?? demoPayrollWindow),
    ...savedGroups.map(payrollGroupDateRange),
  ].map(range => [periodIdFor(range), range]));
  const selectedPeriod = periods.get(query.periodId);
  const periodOptions = [...periods.entries()].sort(([, left], [, right]) => right.to.localeCompare(left.to))
    .map(([value, range]) => {
      const month = formatDate(range.to, monthFormat);
      const sameMonth = [...periods.values()].some(other => other !== range && other.to.slice(0, 7) === range.to.slice(0, 7));
      return { value, label: sameMonth ? `${month} · ${formatDate(range.from, shortDateFormat)} – ${formatDate(range.to, shortDateFormat)}` : month };
    });
  const people = new Map(employees.map(employee => [employee.id, employee]));
  const departments = new Map(organization.map(department => [department.name, department]));
  const sampleGroup = savedGroups.find(group => group.id === 'demo-payroll-2026-10' && group.rows.some(row => departments.has(row.department)))
    ?? savedGroups.find(group => group.rows.some(row => departments.has(row.department)));
  const sampleRow = sampleGroup?.rows.find(row => departments.has(row.department));
  const sampleDepartment = sampleRow && departments.get(sampleRow.department);
  const sampleCompany = sampleDepartment && companyForDepartment(organizationGroups, sampleDepartment);
  const organizationOptions = [
    ...organizationGroups.map(group => ({
      value: `group:${group.id}`, label: `${group.description} · ${group.kind === 'company' ? 'Company' : 'Branch'}`,
    })),
    ...organization.map(department => ({
      value: `department:${department.name}`, label: department.name === department.description
        ? department.name : `${department.description} · ${department.name}`,
    })),
  ];

  function matchesOrganization(selection: string, name: string) {
    if (selection === `department:${name}`) return true;
    const department = departments.get(name);
    return Boolean(department && groupIdsForDepartment(organizationGroups, department).some(id => selection === `group:${id}`));
  }

  const historicalStaffIds = new Set(savedGroups.flatMap(group => group.rows.filter(row => matchesOrganization(query.organization, row.department))
    .map(row => row.employeeId)));
  const staffOptions = sortByStaffNumber(employees.filter(employee => matchesOrganization(query.organization, employee.department) || historicalStaffIds.has(employee.id)))
    .map(employee => ({ value: employee.id, label: `${employee.staffNo || employee.id} · ${employee.name}` }));
  const records: HistoryRecord[] = loaded ? savedGroups.flatMap(group => {
    if (periodIdFor(payrollGroupDateRange(group)) !== loaded.periodId) return [];
    return group.rows.filter(row => matchesOrganization(loaded.organization, row.department)
      && (!loaded.employeeId || loaded.employeeId === row.employeeId))
      .map(row => ({ key: JSON.stringify([group.id, row.employeeId]), groupId: group.id, published: group.status === 'Published', row }));
  }) : [];
  const paging = usePagination(records, JSON.stringify(loaded), 10);
  const editableRows = paging.items.filter(record => !record.published);
  const selectedOnPage = editableRows.filter(record => selected.includes(record.key));

  function resetEdits() {
    setSelected([]);
    setDrafts({});
    setError('');
  }

  function changeQuery(next: HistoryQuery) {
    setQuery(next);
    setLoaded(null);
    resetEdits();
  }

  function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationOptions.some(option => option.value === query.organization)) return setError('Choose an organization.');
    if (!selectedPeriod) return setError('Choose a payroll month.');
    if (query.employeeId && !staffOptions.some(item => item.value === query.employeeId)) return setError('Choose an available staff number.');
    resetEdits();
    setLoaded(query);
    paging.setPage(1);
  }

  function selectRows(keys: string[], checked: boolean) {
    const keySet = new Set(keys);
    setSelected(previous => checked ? [...new Set([...previous, ...keys])] : previous.filter(key => !keySet.has(key)));
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const changes: { groupId: string; employeeId: string; patch: PayrollHistoryRowPatch }[] = [];
    for (const { key, groupId, published, row } of records) {
      if (published || !selected.includes(key) || !drafts[key]) continue;
      const patch = readAmountDraft(drafts[key]);
      if (typeof patch === 'string') return setError(`Enter a valid ${patch} for ${row.name}.`);
      if (Object.keys(patch).length > 0) changes.push({ groupId, employeeId: row.employeeId, patch });
    }
    if (!changes.length) return setError('Change a selected row before saving.');
    const failure = updatePayrollHistory(changes);
    if (failure) return setError(failure);
    resetEdits();
    toast('Payroll history updated.');
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{title}</h1></div>
    <form className="panel grid gap-4 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3" aria-label={`${title} filters`} onSubmit={load}>
      {canViewStaffSalary && sampleGroup && sampleRow && <div className="sm:col-span-2 xl:col-span-3">
        <DemoFilterHint onApply={() => changeQuery({ ...emptyQuery, organization: sampleCompany ? `group:${sampleCompany.id}` : `department:${sampleRow.department}`,
          periodId: periodIdFor(payrollGroupDateRange(sampleGroup)) })}>
          {formatDate(payrollGroupDateRange(sampleGroup).to, monthFormat)} · {sampleCompany?.description ?? sampleRow.department}
        </DemoFilterHint>
      </div>}
      <SearchableComboboxField id="payroll-history-organization" label="Department" placeholder="Choose Organization"
        required options={organizationOptions} value={query.organization}
        onValueChange={organization => changeQuery({ ...query, organization, employeeId: '' })} />
      <SearchableComboboxField id="payroll-history-employee" label="Staff No" placeholder="All staff"
        options={staffOptions} value={query.employeeId} onValueChange={employeeId => changeQuery({ ...query, employeeId })} />
      <SearchableComboboxField id="payroll-history-period" label="Payroll Month" required
        options={periodOptions} value={query.periodId} onValueChange={periodId => changeQuery({ ...query, periodId })} />
      <DatePicker label="From Date" value={selectedPeriod?.from ?? ''} disabled />
      <DatePicker label="To Date" value={selectedPeriod?.to ?? ''} disabled />
      <div className="flex flex-wrap items-end gap-2">
        <Button type="submit">Load</Button>
        <Button type="button" variant="outline" onClick={() => changeQuery(emptyQuery)}>Cancel</Button>
      </div>
      {!loaded && error && <p role="alert" className="text-sm text-red-700 sm:col-span-2 xl:col-span-3">{error}</p>}
    </form>
    {loaded && <section className="panel mt-5 min-w-0" aria-labelledby="payroll-history-table-title">
      <div className="panel-header">
        <h2 id="payroll-history-table-title" className="panel-title">Payroll History</h2>
        <span className="text-xs text-muted">{records.length} {records.length === 1 ? 'record' : 'records'}</span>
      </div>
      {records.length ? <form aria-label="Payroll history updates" onSubmit={save}>
        {canUpdate && records.some(record => !record.published) && <p className="px-4 pb-3 text-sm text-muted sm:px-5">
          Select generated rows to edit. Published payroll is read-only.
        </p>}
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Payroll history table">
          <table className="data-table" aria-labelledby="payroll-history-table-title">
            <thead><tr>
              {canUpdate && <th scope="col"><Checkbox aria-label="Select all payroll rows on this page"
                checked={selectedOnPage.length > 0 && selectedOnPage.length === editableRows.length ? true : selectedOnPage.length ? 'indeterminate' : false}
                disabled={!editableRows.length} onCheckedChange={checked => selectRows(editableRows.map(record => record.key), checked === true)} /></th>}
              <th scope="col">Staff No</th><th scope="col">Staff Name</th><th scope="col">Position</th>
              {canViewStaffSalary && <><th scope="col" className="text-right">Basic Pay</th>
                <th scope="col" className="text-right">Actual Pay</th><th scope="col" className="text-right">Insurance</th></>}
              <th scope="col">Currency</th>
              {canViewStaffSalary && amountColumns.map(column => <th key={column.field} scope="col" className="whitespace-nowrap text-right">{column.label}</th>)}
            </tr></thead>
            <tbody>{paging.items.map(({ key, published, row }) => {
              const staffNo = row.staffNo || people.get(row.employeeId)?.staffNo || row.employeeId;
              const editing = canUpdate && !published && selected.includes(key);
              const draft = editing ? drafts[key] : undefined;
              const patch = draft && readAmountDraft(draft);
              const amounts = displayedAmounts(patch && typeof patch === 'object' ? applyPayrollHistoryPatch(row, patch) : row);
              return <tr key={key}>
                {canUpdate && <td><Checkbox aria-label={`Select payroll for ${row.name}`} checked={editing} disabled={published}
                  onCheckedChange={checked => selectRows([key], checked === true)} /></td>}
                <td>{staffNo}</td>
                <td><span className="person-name">{row.name}</span>{published && <span className="person-meta">Published</span>}</td>
                <td>{row.role}</td>
                {canViewStaffSalary && <><td className="text-right">{amountText(row.salary)}</td>
                  <td className="text-right">{amountText(row.actualPay ?? row.salary)}</td>
                  <td className="text-right">{amountText(row.insurance ?? 0)}</td></>}
                <td>{row.currency ?? 'MMK'}</td>
                {canViewStaffSalary && amountColumns.map(({ field, label }) => <td className="text-right tabular-nums" key={field}>
                  {editing && field !== 'netPay' && field !== 'totalNetPay'
                    ? <Input type="number" step="any" className="min-w-28 text-right" inputMode="decimal" aria-label={`${label} for ${row.name}`}
                      min={field === 'incomeTax' ? payrollTaxAdjustmentMinimum : undefined}
                      max={field === 'incomeTax' ? payrollTaxAdjustmentMaximum : undefined}
                      placeholder="Enter amount" value={draft?.[field] ?? amounts[field]?.toString() ?? ''}
                      onChange={event => {
                        const value = event.currentTarget.value;
                        setDrafts(previous => ({ ...previous, [key]: { ...previous[key], [field]: value } }));
                        setError('');
                      }} />
                    : amountText(amounts[field])}
                </td>)}
              </tr>;
            })}</tbody>
          </table>
        </div>
        <Pagination {...paging} numbered />
        {canUpdate && records.some(record => !record.published) && <div className="flex flex-wrap items-center gap-2 border-t border-line p-4 sm:px-5">
          <Button type="submit" disabled={!selected.length}>Save</Button>
          <Button type="button" variant="outline" onClick={() => changeQuery(emptyQuery)}>Cancel</Button>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </div>}
      </form> : <EmptyState title="No payroll history found" description="Load another payroll month or process payroll for this department." />}
    </section>}
  </>;
}
