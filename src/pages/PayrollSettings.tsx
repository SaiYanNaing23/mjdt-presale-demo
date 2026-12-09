import { useState, type FormEvent } from 'react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { money, payrollAllowancePayMethods, type PayrollAdjustmentKind, type PayrollAllowancePayMethod, type PayrollType } from '../data';
import { formatPayrollRecordDate } from '../lib/payroll-record-date';
import { useStore } from '../store';
import type { ProfileFormField } from './EmployeeProfileEditor';
import { SettingsCatalog } from './SettingsCatalog';

function PayrollDeductionRates() {
  const { payrollDeductionRates, savePayrollDeductionRates, toast } = useStore();
  const [latePerMinute, setLatePerMinute] = useState(payrollDeductionRates.latePerMinute?.toString() ?? '');
  const [unpaidLeavePerDay, setUnpaidLeavePerDay] = useState(payrollDeductionRates.unpaidLeavePerDay?.toString() ?? '');
  const [error, setError] = useState('');

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const failure = savePayrollDeductionRates({
      latePerMinute: latePerMinute === '' ? null : Number(latePerMinute),
      unpaidLeavePerDay: unpaidLeavePerDay === '' ? null : Number(unpaidLeavePerDay),
    });
    setError(failure ?? '');
    if (!failure) toast('Payroll deduction rates saved.');
  }

  function useDemoRates() {
    setLatePerMinute('50');
    setUnpaidLeavePerDay('20000');
    setError('');
  }

  return <section className="panel" aria-labelledby="payroll-deduction-rates-heading">
    <form onSubmit={save} onChange={() => setError('')}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
        <h2 id="payroll-deduction-rates-heading" className="text-base font-extrabold text-ink">Payroll deduction rates</h2>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={useDemoRates}>Use demo rates</Button>
          <Button type="submit" className="focus-visible:ring-sidebar-ring">Save deduction rates</Button>
        </div>
      </div>
      <div className="space-y-3 px-4 py-4 sm:px-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="field">Late deduction per minute (MMK)
            <Input type="number" inputMode="numeric" min={0} max={1_000_000_000} step={1} placeholder="Not set"
              value={latePerMinute} onChange={event => setLatePerMinute(event.target.value)} />
          </label>
          <label className="field">Unpaid leave deduction per workday (MMK)
            <Input type="number" inputMode="numeric" min={0} max={1_000_000_000} step={1} placeholder="Not set"
              value={unpaidLeavePerDay} onChange={event => setUnpaidLeavePerDay(event.target.value)} />
          </label>
        </div>
        <p className="text-sm text-ink/70">Payroll uses recorded late minutes and approved unpaid workdays. A half-day uses half the daily rate. Leave a rate blank to skip its automatic deduction, or enter 0 to explicitly set it to zero.</p>
        <p className="text-sm text-ink/70">The demo examples are 50 MMK per late minute and 20,000 MMK per unpaid workday. For real payroll, use rates approved for your workplace.</p>
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      </div>
    </form>
  </section>;
}

function PayrollTypeCatalog({ kind, legacyLabels = false }: { kind: PayrollAdjustmentKind; legacyLabels?: boolean }) {
  const {
    payrollAllowanceTypes, savePayrollAllowanceType, removePayrollAllowanceType,
    payrollDeductionTypes, savePayrollDeductionType, removePayrollDeductionType,
    isWorkspaceAdmin,
  } = useStore();
  const allowance = kind === 'allowance';
  const label = allowance ? 'Allowance' : 'Deduction';
  const fields: ProfileFormField[] = [
    { name: 'code', label: `${label} Type Code`, maxLength: 40, required: legacyLabels },
    ...(allowance ? [
      { name: 'allowanceAmount', label: 'Allowance Amount', type: 'number' as const, min: 0, max: 1_000_000_000, step: 1 },
      { name: 'payMethod', label: 'Pay Method', searchable: true, required: true,
        options: payrollAllowancePayMethods.map(value => ({ value, label: value })) },
      { name: 'includeInPayroll', label: 'Include In Payroll', type: 'checkbox' as const },
    ] : []),
  ];

  return <SettingsCatalog
    label={`${label} type`} heading={`Payroll ${kind} types`}
    nameLabel={legacyLabels ? `${label} Type Description` : undefined}
    items={allowance ? payrollAllowanceTypes : payrollDeductionTypes}
    readOnly={!isWorkspaceAdmin}
    tableColumns={[
      { header: `${label} Type Code`, cell: item => item.code ?? item.id },
      { header: `${label} Type Description`, cell: item => item.name },
      ...(allowance ? [
        { header: 'Allowance Amount', cell: (item: PayrollType) => item.allowanceAmount === undefined ? 'Per employee' : money(item.allowanceAmount) },
        { header: 'IncludeInPayroll', cell: (item: PayrollType) => item.includeInPayroll !== false ? 'Yes' : 'No' },
        { header: 'Pay Method', cell: (item: PayrollType) => item.payMethod ?? 'Fixed Amount' },
      ] : []),
      { header: 'Built In', cell: item => item.builtIn ? 'Yes' : 'No' },
      { header: 'Created Date', cell: item => formatPayrollRecordDate(item.createdAt, 'created') },
      { header: 'Updated Date', cell: item => formatPayrollRecordDate(item.updatedAt, 'updated') },
    ]}
    extraFields={fields}
    defaultValues={allowance ? { includeInPayroll: 'on', payMethod: 'Fixed Amount' } : undefined}
    extraValues={item => ({
      code: item.code ?? item.id.slice(0, 40),
      allowanceAmount: item.allowanceAmount?.toString() ?? '',
      includeInPayroll: item.includeInPayroll === false ? '' : 'on',
      payMethod: item.payMethod ?? 'Fixed Amount',
    })}
    onSave={({ name, code, allowanceAmount, payMethod, includeInPayroll }, id) => allowance
      ? savePayrollAllowanceType(name, id, { code, allowanceAmount: allowanceAmount ? Number(allowanceAmount) : undefined,
        includeInPayroll: includeInPayroll === 'on', payMethod: payMethod as PayrollAllowancePayMethod })
      : savePayrollDeductionType(name, id, { code })}
    onRemove={allowance ? removePayrollAllowanceType : removePayrollDeductionType} />;
}

export function PayrollTypeCatalogPage({ kind }: { kind: PayrollAdjustmentKind }) {
  return <>
    <div className="page-heading"><h1 className="page-title">{kind === 'allowance' ? 'Allowance Type' : 'Deduction Type'}</h1></div>
    <PayrollTypeCatalog kind={kind} legacyLabels />
  </>;
}

export function PayrollSettingsPage() {
  const { isWorkspaceAdmin } = useStore();
  return <>
    <div className="page-heading">
      <div>
        <h1 className="page-title">Payroll settings</h1>
        <p className="mt-1 text-sm text-ink/70">Assign allowance and deduction types in an employee’s Tax Information tab.</p>
      </div>
    </div>
    <div className="min-w-0 space-y-5">
      {isWorkspaceAdmin && <div className="max-w-3xl"><PayrollDeductionRates /></div>}
      <PayrollTypeCatalog kind="allowance" />
      <PayrollTypeCatalog kind="deduction" />
    </div>
  </>;
}
