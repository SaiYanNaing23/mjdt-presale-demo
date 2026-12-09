import { useState, type FormEvent } from 'react';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { DepartmentCoveragePicker } from '../components/DepartmentCoveragePicker';
import { Button, EmptyState } from '../components/ui';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { DEMO_DATE, formatDate } from '../data';
import { canAccessWorkspacePath } from '../navigation';
import { departmentCoverageGroups } from '../organizationGroups';
import { defaultPayrollPayType, demoPayrollWindow, isPayrollProcessEmployeeEligible, payrollPeriods, type PayrollProcessDraft } from '../payrollProcess';
import { useStore } from '../store';

const initialDraft: PayrollProcessDraft = { period: '', payTypeId: '', departments: [] };
const periodFormat = { month: 'long', year: 'numeric' } as const;

export function PayrollProcessPage() {
  const {
    employees, organization, organizationGroups, settings, payrollPayTypes, payrollPeriodWindow, financialYear,
    currentUser, currentRole, isWorkspaceAdmin, canManageUsers, isPayrollEmployeeRestricted, processPayroll, payrollBonusSetup, payrollFormulas,
  } = useStore();
  const [draft, setDraft] = useState(initialDraft);
  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState<string>();
  const [error, setError] = useState('');
  const periods = payrollPeriods(payrollPeriodWindow ?? financialYear ?? demoPayrollWindow);
  const range = periods.find(period => period.period === draft.period);
  const payType = payrollPayTypes.find(type => type.id === draft.payTypeId);
  const groups = departmentCoverageGroups(organizationGroups, organization, settings.company);
  const eligible = range && payType ? employees.filter(employee => isPayrollProcessEmployeeEligible(employee, range, draft.departments, payType.id)
    && !isPayrollEmployeeRestricted(employee)).length : 0;
  const canOpen = (path: string) => canAccessWorkspacePath(path, currentRole, isWorkspaceAdmin, currentUser?.employeeId);
  const samplePeriod = periods.find(period => period.period === DEMO_DATE.slice(0, 7));
  const sampleDepartment = samplePeriod && groups.flatMap(group => group.departments).find(department =>
    employees.some(employee => !isPayrollEmployeeRestricted(employee)
      && isPayrollProcessEmployeeEligible(employee, samplePeriod, [department], defaultPayrollPayType.id)));

  function change(next: PayrollProcessDraft) {
    setDraft(next);
    setConfirmed(false);
    setResult(undefined);
    setError('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.departments.length) return setError('Select at least one department.');
    if (!range) return setError('Select a payroll month.');
    if (!payType) return setError('Select a pay type.');
    if (!eligible) return setError('No eligible staff match the selected departments, payroll month, and pay type.');
    if (!confirmed) {
      setConfirmed(true);
      setError('');
      return;
    }
    const processed = processPayroll(draft);
    if ('error' in processed) return setError(processed.error);
    setResult(processed.id);
    setConfirmed(false);
    setError('');
  }

  return <>
    <div className="page-heading"><h1 className="page-title">Payroll Process</h1></div>
    {canManageUsers ? <form className="panel grid items-start gap-5 p-4 sm:p-6 lg:grid-cols-2"
      aria-label="Payroll process" onSubmit={submit}>
      {samplePeriod && sampleDepartment && <div className="lg:col-span-2">
        <DemoFilterHint onApply={() => change({ period: samplePeriod.period, payTypeId: defaultPayrollPayType.id, departments: [sampleDepartment] })}>
          {formatDate(`${samplePeriod.period}-01`, periodFormat)} · {sampleDepartment} · {defaultPayrollPayType.name}
        </DemoFilterHint>
      </div>}
      <div className="space-y-4">
        <h2 className="panel-title">Select Department(s)</h2>
        {groups.map(group => <DepartmentCoveragePicker key={group.id} company={group.company} departments={group.departments} branches={group.branches}
          value={draft.departments.filter(name => group.departments.includes(name))}
          onValueChange={selected => change({ ...draft, departments: [
            ...draft.departments.filter(name => !group.departments.includes(name)), ...selected,
          ] })} />)}
        {!groups.length && <p className="text-sm text-ink/75">No departments are available for this account.</p>}
      </div>
      <div className="grid min-w-0 gap-4">
        <SearchableComboboxField id="payroll-process-month" label="Payroll Month" required value={draft.period}
          options={periods.map(period => ({ value: period.period, label: formatDate(`${period.period}-01`, periodFormat) }))}
          onValueChange={period => change({ ...draft, period })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <DatePicker label="From Date" value={range?.from ?? ''} disabled />
          <DatePicker label="To Date" value={range?.to ?? ''} disabled />
        </div>
        <SearchableComboboxField id="payroll-process-pay-type" label="Pay Type" required value={draft.payTypeId}
          options={payrollPayTypes.map(type => ({ value: type.id, label: `${type.name} · ${type.code}` }))}
          onValueChange={payTypeId => change({ ...draft, payTypeId })} />
        {range && payType && canOpen('payroll/bonus-setup') && <p className="text-sm text-ink/75">
          New Year Bonus: {payrollFormulas[payType.id]?.bonus === false ? 'Excluded by payroll formula'
            : payrollBonusSetup[range.period] === true ? 'Included in this run'
            : payrollBonusSetup[range.period] === false ? 'Do not pay' : 'Use previously processed bonus records'}.
          {' '}<a href="#/payroll/bonus-setup" className="font-semibold text-brand underline">Bonus setup</a>
        </p>}
      </div>
      <div className="space-y-4 border-t border-line pt-4 lg:col-span-2">
        {confirmed && <p className="rounded-lg bg-brand-light px-4 py-3 text-sm text-brand-dark" role="status">
          Ready to process {eligible} {eligible === 1 ? 'employee' : 'employees'} across {draft.departments.length} {draft.departments.length === 1 ? 'department' : 'departments'}.
        </p>}
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{confirmed ? 'Process' : 'Confirm'}</Button>
          <Button type="button" variant="outline" onClick={() => change(initialDraft)}>Cancel</Button>
        </div>
      </div>
    </form> : <section className="panel"><EmptyState title="Payroll access required" description="An administrator with payroll access can run the process." /></section>}
    {result && <section className="panel mt-4 flex flex-wrap items-center justify-between gap-4 p-4 sm:p-6" aria-label="Payroll process result">
      <p className="flex items-center gap-2 text-sm font-semibold text-brand" role="status">
        <CheckCircle2 size={18} aria-hidden="true" />Payroll processing is completely successful.
      </p>
      <div className="flex flex-wrap gap-2">
        {canOpen('payroll/history-update') && <Button variant="outline" asChild><a href="#/payroll/history-update">Update Payroll History <ArrowUpRight size={15} /></a></Button>}
        {canOpen('payroll') && <Button variant="outline" asChild><a href={`#/payroll?group=${encodeURIComponent(result)}`}>View processed payroll <ArrowUpRight size={15} /></a></Button>}
      </div>
    </section>}
  </>;
}
