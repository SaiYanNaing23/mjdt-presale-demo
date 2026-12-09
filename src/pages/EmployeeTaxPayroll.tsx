import { useId, useState } from 'react';
import { Plus } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { formatDate, money, type Employee, type EmployeePayrollAssignment, type PayrollAdjustmentKind, type PayrollType } from '../data';
import { demoPayrollWindow, payrollPeriods } from '../payrollProcess';
import { insuranceAmount, insurancePayMethods, insuredPeople, type PayrollInsuranceDeduction } from '../payrollInsurance';
import { useStore } from '../store';
import { useEmployeeProfileDraft } from './EmployeeProfileDraft';
import { ProfileEditor, ProfileRemoveDialog, profileSecondaryButton, type ProfileFormField } from './EmployeeProfileEditor';

type AssignmentAction = { kind: 'add' } | { kind: 'edit' | 'remove'; typeId: string };

export const payrollMoneyInput = { type: 'number', min: 0, max: 1000000000, step: 1 } as const;

export function fixedPayrollFields(kind: PayrollAdjustmentKind, catalog: readonly PayrollType[], showCalculation: boolean): ProfileFormField[] {
  const title = kind === 'allowance' ? 'Allowance' : 'Deduction';
  const hasTypeAmount = kind === 'allowance' && catalog.some(type => type.allowanceAmount !== undefined);
  return [
    { name: 'typeId', label: `${title} type`, searchable: true, required: true, options: catalog.map(type => ({ value: type.id,
      label: type.code && type.code.toLowerCase() !== type.name.toLowerCase().replace(/\s+/g, '-') ? `${type.name} · ${type.code}` : type.name })) },
    { name: 'amount', label: 'Amount (MMK)', ...payrollMoneyInput, required: !showCalculation && !hasTypeAmount,
      placeholder: hasTypeAmount ? 'Use type amount when blank' : undefined },
    ...(showCalculation ? [
      { name: 'percentageOfBasicPay', label: 'Percentage of Basic Pay', type: 'number' as const, min: 0, step: 'any' },
      { name: 'multiplyBasicPayWith', label: 'Multiply Basic Pay With', type: 'number' as const, min: 0, step: 'any' },
      { name: 'additionalAmount', label: 'Additional Amount', ...payrollMoneyInput },
      { name: 'remark', label: 'Remark', maxLength: 500 },
    ] : []),
    { name: 'startDate', label: 'Start Date', type: 'date' },
    { name: 'changedAmount', label: `Fixed ${title} Amount`, ...payrollMoneyInput },
    { name: 'targetDate', label: 'Target Date', type: 'date' },
  ];
}

export function fixedPayrollValues(assignment?: EmployeePayrollAssignment) {
  return {
    typeId: assignment?.typeId ?? '',
    amount: assignment?.amount.toString() ?? '',
    percentageOfBasicPay: assignment?.percentageOfBasicPay?.toString() ?? '',
    multiplyBasicPayWith: assignment?.multiplyBasicPayWith?.toString() ?? '',
    additionalAmount: assignment?.additionalAmount?.toString() ?? '',
    remark: assignment?.remark ?? '',
    startDate: assignment?.startDate ?? '',
    changedAmount: assignment?.changedAmount?.toString() ?? '',
    targetDate: assignment?.targetDate ?? '',
  };
}

export function fixedPayrollPayBasis({ amount, percentageOfBasicPay, multiplyBasicPayWith }: EmployeePayrollAssignment) {
  if (percentageOfBasicPay !== undefined) return `${percentageOfBasicPay}% of Basic Pay`;
  if (multiplyBasicPayWith !== undefined) return `${multiplyBasicPayWith} × Basic Pay`;
  return money(amount);
}

export function fixedPayrollDraft(values: Record<string, string>, previous?: EmployeePayrollAssignment, typeAmount = 0): EmployeePayrollAssignment {
  function optionalAmount(value: string | undefined) {
    return value ? Number(value) : undefined;
  }
  return {
    typeId: values.typeId,
    amount: values.amount ? Number(values.amount) : typeAmount,
    percentageOfBasicPay: values.percentageOfBasicPay === undefined ? previous?.percentageOfBasicPay : optionalAmount(values.percentageOfBasicPay),
    multiplyBasicPayWith: values.multiplyBasicPayWith === undefined ? previous?.multiplyBasicPayWith : optionalAmount(values.multiplyBasicPayWith),
    additionalAmount: values.additionalAmount === undefined ? previous?.additionalAmount : optionalAmount(values.additionalAmount),
    remark: values.remark === undefined ? previous?.remark : values.remark || undefined,
    startDate: values.startDate || undefined,
    changedAmount: optionalAmount(values.changedAmount),
    targetDate: values.targetDate || undefined,
  };
}

const dateFormat = { day: '2-digit', month: '2-digit', year: 'numeric' } as const;

export function EmployeeTaxPayroll({ employee }: { employee: Employee }) {
  const { payrollAllowanceTypes, payrollDeductionTypes, payrollAdjustments } = useStore();
  const adjustments = payrollAdjustments.filter(entry => entry.employeeId === employee.id);
  const paging = usePagination(adjustments, employee.id);

  return <>
    <PayrollAssignments employee={employee} kind="allowance" catalog={payrollAllowanceTypes} />
    <PayrollAssignments employee={employee} kind="deduction" catalog={payrollDeductionTypes} />
    <EmployeeInsuranceDeductions employee={employee} />
    {paging.total > 0 && <section className="mt-6 space-y-3" aria-label="Monthly payroll adjustments">
      <h2 className="text-base font-bold text-ink">Monthly payroll adjustments</h2>
      <div className="table-wrap rounded-lg border border-line"><table className="data-table">
        <thead><tr><th>For Month Year</th><th>Type</th><th>Amount</th><th>Additional Amount</th><th>Total Amount</th></tr></thead>
        <tbody>{paging.items.map(entry => {
          const catalog = entry.kind === 'allowance' ? payrollAllowanceTypes : payrollDeductionTypes;
          return <tr key={entry.id}>
            <td>{formatDate(`${entry.month}-01`, { month: 'long', year: 'numeric' })}</td>
            <td>{catalog.find(type => type.id === entry.typeId)?.name ?? entry.typeId}</td>
            <td>{money(entry.amount)}</td><td>{money(entry.additionalAmount)}</td><td>{money(entry.amount + entry.additionalAmount)}</td>
          </tr>;
        })}</tbody>
      </table></div>
      {paging.total > paging.pageSize && <Pagination {...paging} />}
    </section>}
  </>;
}

function EmployeeInsuranceDeductions({ employee }: { employee: Employee }) {
  const {
    payrollInsuranceTypes, payrollInsuranceDeductions, payrollPeriodWindow, financialYear,
    canManageUsers, isPayrollEmployeeRestricted, savePayrollInsuranceDeduction, removePayrollInsuranceDeduction, toast,
  } = useStore();
  const inDraft = Boolean(useEmployeeProfileDraft());
  const heading = useId();
  const [editor, setEditor] = useState<'add' | null | PayrollInsuranceDeduction>(null);
  const [removal, setRemoval] = useState<PayrollInsuranceDeduction | null>(null);
  const canEdit = canManageUsers && !isPayrollEmployeeRestricted(employee);
  const records = payrollInsuranceDeductions.filter(entry => entry.employeeId === employee.id).sort((a, b) => b.month.localeCompare(a.month));
  const monthFormat = { month: 'long', year: 'numeric' } as const;
  const months = [...new Set([...payrollPeriods(payrollPeriodWindow ?? financialYear ?? demoPayrollWindow).map(period => period.period),
    ...records.map(entry => entry.month)])].sort();
  const paging = usePagination(records, employee.id);
  const existing = editor && editor !== 'add' ? editor : undefined;
  const typeName = (id: string) => payrollInsuranceTypes.find(type => type.id === id)?.name ?? id;
  const fields: ProfileFormField[] = [
    { name: 'typeId', label: 'Insurance Type', required: true, searchable: true,
      options: payrollInsuranceTypes.map(type => ({ value: type.id, label: type.name })) },
    { name: 'insuredPerson', label: 'Insured Person', required: true, searchable: true,
      options: insuredPeople.map(person => ({ value: person, label: person })) },
    { name: 'month', label: 'Payroll Month', required: true, searchable: true,
      options: months.map(month => ({ value: month, label: formatDate(`${month}-01`, monthFormat) })) },
    { name: 'payMethod', label: 'Pay With', required: true, searchable: true,
      options: insurancePayMethods.map(method => ({ value: method, label: method })) },
    { name: 'amount', label: 'Amount or rate', ...payrollMoneyInput, step: 'any', required: true },
    { name: 'additionalAmount', label: 'Additional Amount (MMK)', ...payrollMoneyInput },
  ];

  return <section className="mt-6 space-y-3" aria-labelledby={heading}>
    <div className="flex flex-wrap items-center gap-3">
      <h2 id={heading} className="text-base font-bold text-ink">Insurance Deduction</h2>
      {canEdit && <Button type="button" variant="outline" size="sm" disabled={!payrollInsuranceTypes.length} onClick={() => setEditor('add')}>
        <Plus aria-hidden="true" /> Add insurance deduction
      </Button>}
    </div>
    {paging.total ? <div className="rounded-lg border border-line">
      <div className="table-wrap" role="region" aria-label="Employee insurance deductions" tabIndex={0}>
        <table className="data-table">
          <thead><tr>{['Insurance Type', 'Insured Person', 'Payroll Month', 'Pay With', 'Amount or rate', 'Additional Amount', 'Total Amount (MMK)']
            .map(label => <th key={label} scope="col">{label}</th>)}{canEdit && <th scope="col" aria-label="Actions" />}</tr></thead>
          <tbody>{paging.items.map(entry => <tr key={entry.id}>
            <td>{typeName(entry.typeId)}</td><td>{entry.insuredPerson}</td><td>{formatDate(`${entry.month}-01`, monthFormat)}</td><td>{entry.payMethod}</td>
            <td>{entry.payMethod === 'Constant Amount' ? money(entry.amount) : entry.amount}</td>
            <td>{money(entry.additionalAmount)}</td><td>{money(insuranceAmount(entry, employee.salary))}</td>
            {canEdit && <td><div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" aria-label={`Edit insurance deduction ${typeName(entry.typeId)}`}
                onClick={() => setEditor(entry)}>Edit</Button>
              <Button type="button" variant="outline" size="sm" aria-label={`Remove insurance deduction ${typeName(entry.typeId)}`}
                onClick={() => setRemoval(entry)}>Remove</Button>
            </div></td>}
          </tr>)}</tbody>
        </table>
      </div><Pagination {...paging} />
    </div> : <p className="rounded-lg border border-dashed border-line bg-background p-4 text-sm text-ink/70">No insurance deductions assigned.</p>}
    <ProfileEditor open={Boolean(editor)} onOpenChange={open => { if (!open) setEditor(null); }}
      title={existing ? 'Edit insurance deduction' : 'Add insurance deduction'} description={employee.name} fields={fields}
      values={{ typeId: existing?.typeId, insuredPerson: existing?.insuredPerson ?? 'Employee', month: existing?.month,
        payMethod: existing?.payMethod ?? insurancePayMethods[0],
        amount: existing?.amount.toString(), additionalAmount: existing?.additionalAmount.toString() ?? '0' }}
      saveLabel={inDraft ? existing ? 'Apply to draft' : 'Add to draft' : 'Save insurance deduction'} onSave={values => {
        const payMethod = insurancePayMethods.find(method => method === values.payMethod);
        const insuredPerson = insuredPeople.find(person => person === values.insuredPerson);
        if (!payMethod || !insuredPerson || values.amount === '') return 'Enter the insured person and an insurance amount or rate.';
        const error = savePayrollInsuranceDeduction({ employeeId: employee.id, typeId: values.typeId, month: values.month, insuredPerson, payMethod,
          amount: Number(values.amount), additionalAmount: Number(values.additionalAmount) }, existing?.id);
        if (!error) toast('Insurance deduction saved.');
        return error;
      }} />
    <ProfileRemoveDialog open={Boolean(removal)} onOpenChange={open => { if (!open) setRemoval(null); }}
      title="Remove insurance deduction" description={inDraft ? 'Remove this deduction when you save the profile.' : removal ? typeName(removal.typeId) : ''}
      removeLabel={inDraft ? 'Remove from draft' : 'Remove insurance deduction'} onRemove={() => removal ? removePayrollInsuranceDeduction(removal.id) : null} />
  </section>;
}

function PayrollAssignments({ employee, kind, catalog }: {
  employee: Employee;
  kind: PayrollAdjustmentKind;
  catalog: readonly PayrollType[];
}) {
  const { saveEmployeePayrollAssignment, removeEmployeePayrollAssignment, toast, canManageUsers, isPayrollEmployeeRestricted } = useStore();
  const inDraft = Boolean(useEmployeeProfileDraft());
  const headingId = useId();
  const [action, setAction] = useState<AssignmentAction | null>(null);
  const title = kind === 'allowance' ? 'Allowance' : 'Deduction';
  const heading = `Payroll ${kind}s`;
  const canEdit = canManageUsers && !isPayrollEmployeeRestricted(employee);
  const assignmentField = kind === 'allowance' ? 'allowanceAssignments' : 'deductionAssignments';
  const assignments = employee[assignmentField] ?? [];
  const paging = usePagination(assignments, employee.id);
  const types = new Map(catalog.map(type => [type.id, type.name]));
  const assignedIds = new Set(assignments.map(assignment => assignment.typeId));
  const availableTypes = catalog.filter(type => !assignedIds.has(type.id));
  const selected = action && 'typeId' in action ? assignments.find(assignment => assignment.typeId === action.typeId) : undefined;
  const editorTypes = selected ? catalog.filter(type => !assignedIds.has(type.id) || type.id === selected.typeId) : availableTypes;
  const fields = fixedPayrollFields(kind, editorTypes, kind === 'allowance'
    || selected?.percentageOfBasicPay !== undefined || selected?.multiplyBasicPayWith !== undefined);

  function save(values: Record<string, string>) {
    const typeAmount = kind === 'allowance' ? catalog.find(type => type.id === values.typeId)?.allowanceAmount : undefined;
    if (!values.amount && typeAmount === undefined && !values.percentageOfBasicPay && !values.multiplyBasicPayWith) return 'Enter an amount.';
    const result = saveEmployeePayrollAssignment(employee.id, kind, fixedPayrollDraft(values, selected, typeAmount), selected?.typeId);
    if (!result) {
      if (!selected) paging.setPage(1);
      toast(`${title} saved.`);
    }
    return result;
  }

  function remove() {
    if (!selected) return `${title} could not be found.`;
    const result = removeEmployeePayrollAssignment(employee.id, kind, selected.typeId);
    if (!result) toast(`${title} removed.`);
    return result;
  }

  function changeOpen(open: boolean) {
    if (!open) setAction(null);
  }

  return <section className="mt-6 space-y-3" aria-labelledby={headingId}>
    <div className="flex flex-wrap items-center gap-3">
      <h2 id={headingId} className="text-base font-bold text-ink">{heading}</h2>
      {canEdit && <Button type="button" variant="outline" size="sm" className={profileSecondaryButton}
        disabled={!availableTypes.length} onClick={() => setAction({ kind: 'add' })}>
        <Plus aria-hidden="true" /> Add {kind}
      </Button>}
    </div>
    {paging.total ? <div className="rounded-lg border border-line">
      <div className="table-wrap" role="region" aria-label={`Assigned payroll ${kind}s`} tabIndex={0}>
        <table className="data-table">
          <thead><tr><th>{title} Type</th><th>Old Amount</th><th>Start Date</th><th>Fixed {title} Amount</th><th>Target Date</th>
            {canEdit && <th><span className="sr-only">Actions</span></th>}
          </tr></thead>
          <tbody>{paging.items.map(assignment => {
            const { typeId, startDate, changedAmount, targetDate } = assignment;
            const name = types.get(typeId) ?? typeId;
            return <tr key={typeId}>
              <td>{name}</td><td>{fixedPayrollPayBasis(assignment)}</td><td>{startDate ? formatDate(startDate, dateFormat) : 'Immediately'}</td>
              <td>{changedAmount !== undefined ? money(changedAmount) : 'No scheduled change'}</td>
              <td>{targetDate ? formatDate(targetDate, dateFormat) : 'No target date'}</td>
              {canEdit && <td><div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" className={profileSecondaryButton} aria-label={`Edit ${kind}: ${name}`}
              onClick={() => setAction({ kind: 'edit', typeId })}>Edit</Button>
            <Button type="button" variant="outline" size="sm" className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100" aria-label={`Remove ${kind}: ${name}`}
              onClick={() => setAction({ kind: 'remove', typeId })}>Remove</Button>
              </div></td>}
            </tr>;
          })}</tbody>
        </table>
      </div>
      {paging.total > paging.pageSize && <Pagination {...paging} />}</div>
      : <p className="rounded-lg border border-dashed border-line bg-background p-4 text-sm text-ink/70">No payroll {kind}s assigned.</p>}
    {!catalog.length && <a className="inline-block text-sm font-semibold text-brand hover:underline" href="#/settings/payroll">Set up {kind} types in Payroll settings</a>}
    <ProfileEditor open={action?.kind === 'add' || (action?.kind === 'edit' && !!selected)} onOpenChange={changeOpen}
      title={`${action?.kind === 'edit' ? 'Edit' : 'Add'} ${kind}`} description={employee.name}
      fields={fields} values={fixedPayrollValues(selected)}
      saveLabel={inDraft ? selected ? 'Apply to draft' : 'Add to draft' : `Save ${kind}`} onSave={save} />
    <ProfileRemoveDialog open={action?.kind === 'remove' && !!selected} onOpenChange={changeOpen} title={`Remove ${kind}`}
      description={inDraft ? `Remove this ${kind} when you save the profile.`
        : `Remove ${types.get(selected?.typeId ?? '') ?? `this ${kind}`} from ${employee.name}’s profile?`}
      removeLabel={inDraft ? 'Remove from draft' : `Remove ${kind}`} onRemove={remove} />
  </section>;
}
