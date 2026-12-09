import { Avatar, Button, Modal } from '../components/ui';
import { formatDate, money, type PayrollGeneratedRow } from '../data';
import { calculateMyanmarFinalPayTax, calculateMyanmarNoticePayTax, calculateMyanmarSalaryTax, myanmarPayrollTaxPolicy, type TaxRateBand } from '../payrollTax';
import { formatPayrollAmount } from '../payrollProcess';

type TaxLine = readonly [label: string, value: string];

function TaxLines({ lines }: { lines: readonly TaxLine[] }) {
  return <dl className="divide-y divide-line rounded-xl border border-line">
    {lines.map(([label, value]) => <div key={label} className="flex items-baseline justify-between gap-3 px-3 py-2 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="shrink-0 text-right font-semibold tabular-nums text-ink">{value}</dd>
    </div>)}
  </dl>;
}

const extraReliefs = ['Eligible parent relief', 'Eligible spouse relief', 'Eligible child relief',
  'Employee social security contributions', 'Eligible life insurance premiums'];

export function PayrollIncomeTaxDialog({ row, period, periodLabel, taxRateBands, onClose, restoreFocus }: {
  row: PayrollGeneratedRow | null;
  period: string;
  periodLabel: string;
  taxRateBands?: readonly TaxRateBand[];
  onClose: () => void;
  restoreFocus: () => void;
}) {
  const policy = myanmarPayrollTaxPolicy(period);
  const taxYear = policy ? `April ${policy.firstPeriod.slice(0, 4)} to March ${policy.lastPeriod.slice(0, 4)}` : '';
  const oneTimeAllowance = row?.oneTimeAllowance ?? 0;
  const bonus = row?.bonus ?? 0;
  const recurringAllowance = (row?.allowance ?? 0) - oneTimeAllowance;
  const recurringPay = (row?.actualPay ?? row?.salary ?? 0) + recurringAllowance;
  // Older payroll rows may only have gross pay saved alongside the recurring amounts.
  const overtime = row?.overtimePay === undefined && row?.grossPay != null
    ? row.grossPay - recurringPay - oneTimeAllowance - bonus : row?.overtimePay;
  const oneTimePay = overtime == null ? null : overtime + oneTimeAllowance + bonus;
  const manuallyRecorded = Boolean(row?.taxAdjusted || row?.historyUpdatedAt);
  const ssbRecorded = row?.ssbEmployee !== undefined;
  const notice = row?.taxNoticeProjection;
  let estimate = null;
  if (row && !manuallyRecorded) {
    if (row.taxSettlement && row.grossPay !== null && notice !== null) {
      estimate = notice
        ? calculateMyanmarNoticePayTax(row.grossPay, row.taxSettlement, notice, row.ssbEmployee ?? 0, row.insuranceRelief ?? 0, taxRateBands)
        : calculateMyanmarFinalPayTax(row.grossPay, row.taxSettlement, row.ssbEmployee ?? 0, row.insuranceRelief ?? 0, taxRateBands);
    } else if (row.taxSettlement === undefined && oneTimePay !== null) {
      estimate = calculateMyanmarSalaryTax(recurringPay, period, oneTimePay, row.ssbEmployee ?? 0, taxRateBands, row.insuranceRelief);
    }
  }
  const details = estimate && estimate.monthlyTax === row?.incomeTax ? estimate : null;
  const reviewMessage = row?.historyUpdatedAt ? 'This amount was saved in Update Payroll History.'
    : row?.taxAdjusted ? 'This amount came from Tax Adjustment Entry for this payroll period.'
    : row?.taxSettlement === null ? 'This payroll needs complete tax-year payroll history or a reviewed Tax Adjustment Entry.'
    : notice === null ? 'Verify the remaining payroll periods and record the final working day before reconciling this withholding.'
    : !policy ? 'This payroll month is outside the tax years covered by the demo.'
    : overtime === null ? 'Review the overtime pay in this payroll before estimating income tax.'
    : estimate && row?.incomeTax === null ? 'The full-year estimate requires a recorded employee start date on or before the start of this tax year.'
    : row?.incomeTax === null ? 'Review the pay amounts in this payroll before estimating income tax.'
    : 'The saved payroll amount is available. Its calculation details are unavailable.';

  return <Modal open={Boolean(row)} onOpenChange={open => { if (!open) onClose(); }}
    onCloseAutoFocus={event => { event.preventDefault(); restoreFocus(); }}
    title="Myanmar income tax" description={taxYear ? `Tax year ${taxYear} · All amounts in MMK` : `${periodLabel} · All amounts in MMK`}>
    {row && <div className="modal-form">
      <div className="person-cell">
        <Avatar name={row.name} />
        <div className="min-w-0">
          <span className="person-name break-words">{row.name}</span>
          <span className="person-meta break-words">{row.employeeId} · {row.department}</span>
        </div>
      </div>
      <div className="rounded-xl border border-line bg-brand-light p-4">
        <p className="text-xs font-semibold text-brand">{manuallyRecorded ? 'Recorded' : 'Estimated'} income tax for {periodLabel}</p>
        <p className="mt-1 break-words text-xl font-extrabold tabular-nums text-ink">
          {row.incomeTax === null ? 'Needs review' : `${formatPayrollAmount(row.incomeTax)} MMK`}
        </p>
      </div>
      {details ? <>
        <section aria-label="Annual earnings and relief">
          <h3 className="mb-2 text-sm font-extrabold text-ink">Annual earnings and relief</h3>
          <TaxLines lines={[
            ['Monthly basic pay', money(row.salary)],
            ...(row.actualPay !== undefined && row.actualPay !== row.salary ? [['Actual pay for this period', money(row.actualPay)] as const] : []),
            ['Monthly taxable allowances', money(recurringAllowance)],
            ...(overtime ? [['One-time overtime pay', money(overtime)] as const] : []),
            ...(oneTimeAllowance ? [['One-time allowances', money(oneTimeAllowance)] as const] : []),
            ...(bonus ? [['Bonus', money(bonus)] as const] : []),
            [notice ? 'Estimated earnings through employment end' : row.taxSettlement ? 'Actual earnings through employment end' : 'Projected annual earnings', money(details.annualSalary)],
            ['Basic relief', money(details.basicRelief)],
            ...(ssbRecorded ? [['Annual employee SSB', money(details.annualSsbRelief)] as const] : []),
            ...(details.insuranceRelief > 0 ? [['Life insurance premiums', money(details.insuranceRelief)] as const] : []),
            ['Annual taxable income', money(details.taxableIncome)],
          ]} />
          <p className="mt-2 text-xs text-muted">{details.salaryExempt
            ? `Annual earnings are within the ${money(details.salaryExemptionLimit)} MMK salary exemption.`
            : `Basic relief is ${details.basicReliefRate * 100}% of annual earnings, capped at ${money(details.basicReliefCap)} MMK.`}</p>
          <details className="mt-3">
            <summary className="cursor-pointer text-xs font-semibold text-brand">Additional reliefs</summary>
            <div className="mt-2">
              <TaxLines lines={extraReliefs
                .filter(label => (!ssbRecorded || label !== 'Employee social security contributions')
                  && (!details.insuranceRelief || label !== 'Eligible life insurance premiums'))
                .map(label => [label, 'Not recorded'])} />
            </div>
          </details>
        </section>
        <section aria-labelledby="payroll-income-tax-bands">
          <h3 id="payroll-income-tax-bands" className="mb-2 text-sm font-extrabold text-ink">
            {taxRateBands ? 'Configured tax bands' : 'Progressive tax bands'}
          </h3>
          <div className="overflow-hidden rounded-xl border border-line">
            <table className="w-full text-xs tabular-nums sm:text-sm" aria-labelledby="payroll-income-tax-bands">
              <thead className="bg-background">
                <tr><th scope="col" className="px-3 py-2 text-left">Rate</th>
                  <th scope="col" className="px-3 py-2 text-right">Income in band</th>
                  <th scope="col" className="px-3 py-2 text-right">Tax</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {details.bands.map((band, index) => <tr key={index}>
                  <th scope="row" className="px-3 py-1.5 text-left font-medium">{band.rate * 100}%</th>
                  <td className="px-3 py-1.5 text-right">{money(band.income)}</td>
                  <td className="px-3 py-1.5 text-right">{money(band.tax)}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </section>
        <section aria-label="Withholding summary">
          <h3 className="mb-2 text-sm font-extrabold text-ink">Withholding summary</h3>
          <TaxLines lines={[
            ['Estimated annual tax', money(details.annualTax)],
            ...(notice ? [
              ['Employment end used for the estimate', formatDate(notice.employmentEnd)] as const,
              ['Remaining payroll periods, including this one', `${notice.remainingPeriods}`] as const,
            ] : []),
            ...(oneTimePay && !row.taxSettlement ? [
              ['Regular monthly income tax', money(details.recurringMonthlyTax)] as const,
              [oneTimeAllowance || bonus ? 'Income tax on one-time pay' : 'Income tax on overtime', money(details.oneTimePayTax)] as const,
            ] : []),
            ['Tax withheld before this payroll', row.taxSettlement ? money(row.taxSettlement.priorWithholding) : 'Not recorded'],
          ]} />
        </section>
      </> : <p className="text-sm text-muted">{reviewMessage}</p>}
      <div className="modal-actions flex-wrap items-center">
        {policy && <a href={policy.sourceUrl} target="_blank" rel="noreferrer"
          className="mr-auto text-xs font-semibold text-brand underline underline-offset-2">{policy.label}</a>}
        <Button type="button" variant="outline" onClick={onClose}>Close</Button>
      </div>
    </div>}
  </Modal>;
}
