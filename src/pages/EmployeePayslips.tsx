import { useRef, useState } from 'react';
import { ChevronRight, FileText } from 'lucide-react';
import { Badge, Button, EmptyState, Modal } from '../components/ui';
import { Pagination, usePagination } from '../components/pagination';
import { formatDate, type PayrollGeneratedRow } from '../data';
import { formatPayrollAmount } from '../payrollProcess';
import { useStore } from '../store';
import { PayrollIncomeTaxDialog } from './PayrollIncomeTaxDialog';
import { payrollMonthName } from '../payrollReports';

const dateOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
const amountText = (amount: number | null) => amount === null ? 'Needs review' : `${formatPayrollAmount(amount)} MMK`;

function rangeText(from: string, to: string) {
  return from === to ? formatDate(from, dateOptions) : `${formatDate(from, dateOptions)} – ${formatDate(to, dateOptions)}`;
}

type PayLine = readonly [label: string, amount: number | null];

function PayBreakdown({ heading, lines }: { heading: string; lines: readonly PayLine[] }) {
  return <section>
    <h3 className="mb-2 text-sm font-extrabold text-ink">{heading}</h3>
    <dl className="divide-y divide-line rounded-xl border border-line">
      {lines.map(([label, amount], index) => <div key={`${label}:${index}`}
        className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
        <dt className="min-w-0 break-words text-muted">{label}</dt>
        <dd className="shrink-0 text-right font-semibold tabular-nums text-ink">{amountText(amount)}</dd>
      </div>)}
    </dl>
  </section>;
}

function PayslipDetails({ row }: { row: PayrollGeneratedRow }) {
  const earnings: PayLine[] = [['Basic pay', row.salary], ['Actual Pay', row.actualPay ?? row.salary]];
  if (row.allowanceItems?.length) earnings.push(...row.allowanceItems.map(item => [item.name, item.amount] as const));
  else earnings.push(['Allowances', row.allowance]);
  if (row.overtimePay !== undefined) earnings.push(['Overtime pay', row.overtimePay]);
  if (row.bonus) earnings.push(['Bonus', row.bonus]);
  earnings.push(['Gross pay', row.grossPay]);

  const deductions: PayLine[] = row.deductionItems?.length
    ? row.deductionItems.map(item => [item.name, item.amount] as const)
    : [['Other deductions', row.deduction - (row.lateDeduction ?? 0) - (row.unpaidLeaveDeduction ?? 0) - (row.loan ?? 0)]];
  if (row.lateDeduction !== undefined) deductions.push(['Late deduction', row.lateDeduction]);
  if (row.unpaidLeaveDeduction !== undefined) deductions.push(['Unpaid leave deduction', row.unpaidLeaveDeduction]);
  if (row.loan) deductions.push(['Loan', row.loan]);
  if (row.ssbEmployee !== undefined) deductions.push(['SSB', row.ssbEmployee]);
  if (row.insurance) deductions.push(['Insurance Deduction', row.insurance]);
  deductions.push([row.taxAdjusted || row.historyUpdatedAt ? 'Recorded income tax' : 'Estimated income tax', row.incomeTax]);
  if (row.saving) deductions.push(['Saving', row.saving]);

  return <div className="modal-form">
    <div>
      <p className="font-bold text-ink">{row.name}</p>
      <p className="mt-1 break-words text-xs text-muted">{[row.employeeId, row.department, row.role].filter(Boolean).join(' · ')}</p>
    </div>
    <div className="rounded-xl border border-line bg-brand-light p-4">
      <p className="text-xs font-semibold text-brand">Estimated take-home pay</p>
      <p className="mt-1 break-words text-xl font-extrabold tabular-nums text-ink">{amountText(row.netPay)}</p>
    </div>
    <PayBreakdown heading="Earnings" lines={earnings} />
    <PayBreakdown heading="Deductions" lines={deductions} />
  </div>;
}

export function EmployeePayslipsPage() {
  const { employeePayslips } = useStore();
  const [selectedGroupId, setSelectedGroupId] = useState<string>();
  const [showTax, setShowTax] = useState(false);
  const taxButton = useRef<HTMLButtonElement>(null);
  const paging = usePagination(employeePayslips);
  const selected = employeePayslips.find(payslip => payslip.groupId === selectedGroupId);

  return <>
    <div className="page-heading"><h1 className="page-title">My payslips</h1></div>
    <section className="panel" aria-label="Published payslips">
      {paging.total > 0 ? <ul className="divide-y divide-line">
        {paging.items.map(payslip => <li key={payslip.groupId}>
          <button type="button" className="flex w-full items-center gap-3 rounded-lg p-4 text-left hover:bg-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand sm:p-5"
            onClick={() => setSelectedGroupId(payslip.groupId)} aria-label={`View ${payslip.groupName} payslip`}>
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-light text-brand"><FileText size={17} aria-hidden="true" /></span>
            <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <span className="min-w-0">
                <span className="block break-words text-sm font-bold text-ink">{payslip.groupName}</span>
                <span className="mt-1 block text-xs text-muted">{rangeText(payslip.from, payslip.to)}</span>
              </span>
              <span className="text-sm font-semibold tabular-nums text-ink">{amountText(payslip.row.netPay)}</span>
            </span>
            <ChevronRight className="shrink-0 text-muted" size={16} aria-hidden="true" />
          </button>
        </li>)}
      </ul> : <EmptyState title="No published payslips" description="Your payslips appear here after payroll publishes them." />}
      <Pagination {...paging} />
    </section>
    <Modal open={Boolean(selected)} onOpenChange={open => { if (!open) { setSelectedGroupId(undefined); setShowTax(false); } }}
      title="Payslip" description={selected ? `${selected.groupName} · ${rangeText(selected.from, selected.to)}` : ''}>
      {selected && <>
        <div className="mb-4"><Badge tone="green">Published</Badge></div>
        <PayslipDetails row={selected.row} />
        <div className="modal-actions flex-wrap">
          <Button type="button" variant="outline" onClick={event => { taxButton.current = event.currentTarget; setShowTax(true); }}>
            Show tax calculation
          </Button>
          <Button type="button" variant="outline" onClick={() => setSelectedGroupId(undefined)}>Close</Button>
        </div>
      </>}
    </Modal>
    {selected && <PayrollIncomeTaxDialog row={showTax ? selected.row : null} period={selected.period} periodLabel={payrollMonthName(selected.period)}
      taxRateBands={selected.taxRateBands} onClose={() => setShowTax(false)} restoreFocus={() => taxButton.current?.focus()} />}
  </>;
}
