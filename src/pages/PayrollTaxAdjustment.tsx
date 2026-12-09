import { useState, type FormEvent } from 'react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Pagination, usePagination } from '../components/pagination';
import { EmptyState } from '../components/ui';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { formatDate, isPayrollGroupEmployeeEligible } from '../data';
import { groupIdsForDepartment } from '../organizationGroups';
import { demoPayrollWindow, payrollPeriods } from '../payrollProcess';
import {
  isPayrollTaxAdjustmentAmount, payrollTaxAdjustmentForPeriod, payrollTaxAdjustmentMaximum, payrollTaxAdjustmentMinimum,
  payrollTaxAdjustmentRemarkLimit, type PayrollTaxAdjustmentChange,
} from '../payrollTaxAdjustments';
import { useStore } from '../store';

type PayrollRange = { from: string; to: string };
type LoadedScope = PayrollRange & { organization: string };
type AdjustmentEdit = { employeeId: string; amount: string; remark: string };
const title = 'Tax Adjustment Entry';
const columns = ['Staff No.', 'Name', 'Position', 'Tax amount', 'Remark'];
const monthFormat = { month: 'long', year: 'numeric' } as const;
const currencyFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 20 });
const staffNumberOrder = new Intl.Collator('en', { numeric: true });

export function PayrollTaxAdjustmentPage() {
  const { employees, organization, organizationGroups, financialYear, payrollPeriodWindow, payrollTaxAdjustments,
    canManageUsers, canViewStaffSalary, isPayrollEmployeeRestricted, savePayrollTaxAdjustments, toast } = useStore();
  const [department, setDepartment] = useState('');
  const [month, setMonth] = useState('');
  const [loaded, setLoaded] = useState<LoadedScope | null>(null);
  const [staged, setStaged] = useState<Record<string, PayrollTaxAdjustmentChange>>({});
  const [editing, setEditing] = useState<AdjustmentEdit | null>(null);
  const [error, setError] = useState('');
  const periods = payrollPeriods(payrollPeriodWindow ?? financialYear ?? demoPayrollWindow);
  const range = periods.find(item => item.period === month);
  const departments = new Map(organization.map(item => [item.name, item]));
  const organizationOptions = [
    ...organizationGroups.map(group => ({
      value: `group:${group.id}`, label: `${group.description} · ${group.kind === 'company' ? 'Company' : 'Branch'}`,
    })),
    ...organization.map(item => ({
      value: `department:${item.name}`, label: item.name === item.description ? item.name : `${item.description} · ${item.name}`,
    })),
  ];
  const canEdit = canManageUsers && canViewStaffSalary;
  const taxSample = payrollTaxAdjustments.find(record => {
    const person = employees.find(employee => employee.id === record.employeeId);
    return !!person && departments.has(person.department) && !isPayrollEmployeeRestricted(person)
      && periods.some(item => item.from === record.from && item.to === record.to);
  });
  const samplePerson = taxSample && employees.find(employee => employee.id === taxSample.employeeId);

  function matchesDepartment(selection: string, name: string) {
    if (selection === `department:${name}`) return true;
    const item = departments.get(name);
    return Boolean(item && groupIdsForDepartment(organizationGroups, item).some(id => selection === `group:${id}`));
  }

  const loadedStaff = loaded && canViewStaffSalary ? employees.filter(employee =>
    matchesDepartment(loaded.organization, employee.department) && !isPayrollEmployeeRestricted(employee)
    && isPayrollGroupEmployeeEligible(employee, loaded.to) && (!employee.employmentEndedOn || employee.employmentEndedOn >= loaded.from)) : [];
  const rows = loaded ? loadedStaff.filter(employee => staged[employee.id]?.amount !== null)
    .sort((left, right) => staffNumberOrder.compare(left.staffNo || left.id, right.staffNo || right.id))
    .map(employee => {
      const record = staged[employee.id] ?? payrollTaxAdjustmentForPeriod(payrollTaxAdjustments, employee.id, loaded.from, loaded.to);
      return { employee, amount: record?.amount ?? null, remark: record?.remark ?? '' };
    }) : [];
  const paging = usePagination(rows, JSON.stringify(loaded), 10);

  function resetRows() {
    setLoaded(null);
    setEditing(null);
    setStaged({});
    setError('');
  }

  function cancel() {
    setDepartment('');
    setMonth('');
    resetRows();
  }

  function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canViewStaffSalary) return;
    if (!organizationOptions.some(item => item.value === department)) return setError('Choose an organization.');
    if (!range) return setError('Choose a payroll month.');
    resetRows();
    setLoaded({ organization: department, from: range.from, to: range.to });
  }

  function saveRow() {
    if (!editing || !canEdit) return;
    const { employeeId, remark } = editing;
    const amount = Number(editing.amount);
    if (!editing.amount.trim() || !isPayrollTaxAdjustmentAmount(amount)) {
      setError('Enter a valid tax amount.');
      return;
    }
    setStaged(previous => ({ ...previous, [employeeId]: { employeeId, amount, remark: remark.trim() } }));
    setEditing(null);
    setError('');
  }

  function save() {
    if (!loaded || editing || !canEdit) return;
    const changes = Object.values(staged);
    if (!changes.length) return;
    const failure = savePayrollTaxAdjustments(loaded.from, loaded.to, changes);
    if (failure) return setError(failure);
    cancel();
    toast('Tax adjustments saved.');
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{title}</h1></div>
    {!canViewStaffSalary ? <section className="panel"><EmptyState title="Salary access required"
      description="Tax amounts are available to users with salary access." /></section> : <>
      <form className="panel grid gap-4 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-4" aria-label="Tax adjustment filters" onSubmit={load}>
        {taxSample && samplePerson && <div className="sm:col-span-2 xl:col-span-4">
          <DemoFilterHint onApply={() => {
            setDepartment(`department:${samplePerson.department}`);
            setMonth(taxSample.to.slice(0, 7));
            resetRows();
          }}>{formatDate(taxSample.to, monthFormat)} · {samplePerson.department}</DemoFilterHint>
        </div>}
        <SearchableComboboxField id="tax-adjustment-organization" label="Department" placeholder="Choose Organization" required
          options={organizationOptions} value={department} onValueChange={value => { setDepartment(value); resetRows(); }} />
        <SearchableComboboxField id="tax-adjustment-month" label="Payroll Month" required
          options={periods.map(item => ({ value: item.period, label: formatDate(item.to, monthFormat) }))}
          value={month} onValueChange={value => { setMonth(value); resetRows(); }} />
        <DatePicker label="From Date" value={range?.from ?? ''} disabled />
        <DatePicker label="To Date" value={range?.to ?? ''} disabled />
        <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-4">
          <Button type="submit" disabled={loadedStaff.length > 0}>Load Data</Button>
          {canEdit && <Button type="button" onClick={save} disabled={!Object.keys(staged).length || Boolean(editing)}>Save</Button>}
          <Button type="button" variant="outline" onClick={cancel}>Cancel</Button>
        </div>
        {!loaded && error && <p className="text-sm text-red-700 sm:col-span-2 xl:col-span-4" role="alert">{error}</p>}
      </form>
      {loaded && <section className="panel mt-4 min-w-0" aria-label="Tax adjustment entries">
        {rows.length ? <>
          <p className="px-4 py-4 text-sm text-ink/70 sm:px-5">A saved amount replaces estimated tax for the selected dates when the payroll formula includes Tax.</p>
          {error && <p className="px-4 pb-3 text-sm text-red-700 sm:px-5" role="alert">{error}</p>}
          <div className="table-wrap" role="region" tabIndex={0} aria-label="Tax adjustment table">
            <table className="data-table" aria-label="Tax adjustments">
              <thead><tr>{columns.map(column => <th scope="col" key={column}>{column}</th>)}
                {canEdit && <th scope="col"><span className="sr-only">Actions</span></th>}
              </tr></thead>
              <tbody>{paging.items.map(({ employee, amount, remark }) => {
                const draft = editing?.employeeId === employee.id ? editing : null;
                return <tr key={employee.id}>
                  <td>{employee.staffNo || employee.id}</td><td className="font-semibold">{employee.name}</td><td>{employee.role}</td>
                  <td>{draft ? <Input type="number" inputMode="decimal" step="any" className="min-w-28" autoFocus
                    min={payrollTaxAdjustmentMinimum} max={payrollTaxAdjustmentMaximum} aria-label={`Tax amount for ${employee.name}`}
                    value={draft.amount} onChange={event => setEditing({ ...draft, amount: event.currentTarget.value })} />
                    : <span className="tabular-nums">{amount === null ? 'No adjustment' : currencyFormat.format(amount)}</span>}</td>
                  <td>{draft ? <textarea className="input min-w-40 py-2" rows={2} maxLength={payrollTaxAdjustmentRemarkLimit}
                    aria-label={`Remark for ${employee.name}`} value={draft.remark}
                    onChange={event => setEditing({ ...draft, remark: event.currentTarget.value })} />
                    : <span className="break-words">{remark || 'No remark'}</span>}</td>
                  {canEdit && <td><div className="flex gap-2">
                    {draft ? <>
                      <Button type="button" size="sm" aria-label={`Update ${employee.name}'s tax adjustment`} onClick={saveRow}>Update</Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => { setEditing(null); setError(''); }}>Cancel</Button>
                    </> : <>
                      <Button type="button" size="sm" variant="outline" disabled={Boolean(editing)}
                        aria-label={`Edit ${employee.name}'s tax adjustment`}
                        onClick={() => { setEditing({ employeeId: employee.id, amount: amount?.toString() ?? '', remark }); setError(''); }}>Edit</Button>
                      <Button type="button" size="sm" variant="ghost" className="text-red-700" disabled={Boolean(editing) || amount === null}
                        aria-label={`Delete ${employee.name}'s tax adjustment`}
                        onClick={() => {
                          setStaged(previous => ({ ...previous, [employee.id]: { employeeId: employee.id, amount: null, remark: '' } }));
                          setError('');
                        }}>Delete</Button>
                    </>}
                  </div></td>}
                </tr>;
              })}</tbody>
            </table>
          </div>
          <Pagination {...paging} numbered />
        </> : <>
          {error && <p className="px-4 pt-3 text-sm text-red-700 sm:px-5" role="alert">{error}</p>}
          {loadedStaff.length ? <EmptyState title="No adjustments in the table" description="Save to apply the pending removals." />
            : <EmptyState title="No staff found" description="Choose another department or payroll month." />}
        </>}
      </section>}
    </>}
  </>;
}
