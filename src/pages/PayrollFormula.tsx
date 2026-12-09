import { useId, useState, type FormEvent } from 'react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { defaultPayrollFormula, payrollFormulaOptions, type PayrollFormula } from '../payrollFormula';
import { useStore } from '../store';

const unavailableOptions = [
  'Working Hr(s) · Include Holiday Working hr', 'Working Day(s) · Include Holiday',
  'Attendance Allowance', 'Insurance', 'Loan', 'Service Money', 'Saving',
];

export function PayrollFormulaPage() {
  const { payrollPayTypes, payrollFormulas, savePayrollFormula, isWorkspaceAdmin, toast } = useStore();
  const id = useId();
  const [payTypeId, setPayTypeId] = useState('');
  const [draft, setDraft] = useState<PayrollFormula | null>(null);
  const [error, setError] = useState('');
  const payType = payrollPayTypes.find(type => type.id === payTypeId);
  const activeFormula = payrollFormulas[payTypeId] ?? defaultPayrollFormula;
  const formula = draft ?? activeFormula;
  const description = ['Basic Pay', ...payrollFormulaOptions.filter(option => activeFormula[option.key])
    .map(option => `${option.operator} ${option.label}`)].join(' ');

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payType || !isWorkspaceAdmin) return;
    const result = savePayrollFormula(payType.id, formula);
    setError(result ?? '');
    if (result) return;
    setDraft(null);
    toast('Payroll formula saved.');
  }

  return <>
    <div className="page-heading"><h1 className="page-title">Payroll Formula</h1></div>
    <form className="panel grid gap-5 p-4 sm:p-5" aria-label="Payroll formula setup" onSubmit={generate}>
      {!payType && payrollPayTypes[0] && <DemoFilterHint onApply={() => setPayTypeId(payrollPayTypes[0].id)}>
        {payrollPayTypes[0].name}
      </DemoFilterHint>}
      <SearchableComboboxField className="max-w-sm" id={`${id}-pay-type`} label="Pay Type" required
        options={payrollPayTypes.map(type => ({ value: type.id, label: type.name }))} value={payTypeId}
        onValueChange={value => { setPayTypeId(value); setDraft(null); setError(''); }} />
      {payType && <>
        <p className="text-sm text-ink/70">Payroll Process uses this formula for the selected pay type.</p>
        <fieldset className="min-w-0" disabled={!isWorkspaceAdmin}>
          <legend className="pb-2 text-sm font-semibold text-ink">Include in payroll</legend>
          <div className="grid gap-x-5 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
            {payrollFormulaOptions.map(option => <label key={option.key} htmlFor={`${id}-${option.key}`}
              className="flex min-w-0 items-center gap-2.5 rounded-lg border border-line px-3 py-2.5 text-sm text-ink">
              <Checkbox id={`${id}-${option.key}`} checked={formula[option.key]} disabled={!isWorkspaceAdmin}
                onCheckedChange={checked => { setDraft({ ...formula, [option.key]: checked === true }); setError(''); }} />
              {option.label}
            </label>)}
          </div>
        </fieldset>
        <details className="rounded-lg border border-line">
          <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-ink">Legacy options unavailable in the demo</summary>
          <ul className="grid gap-2 border-t border-line px-3 py-3 text-sm text-ink/70 sm:grid-cols-2">
            {unavailableOptions.map(option => <li key={option}>{option}</li>)}
          </ul>
        </details>
        {isWorkspaceAdmin && <div><Button type="submit">Generate</Button></div>}
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        <div className="rounded-lg border border-line bg-background px-4 py-3" aria-live="polite">
          <h2 className="text-sm font-semibold text-ink">The Payroll Formula is</h2>
          <p className="mt-2 text-sm text-ink/75">{description}</p>
        </div>
      </>}
    </form>
  </>;
}
