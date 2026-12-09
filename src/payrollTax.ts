import { readEmployeeRecordDate } from './lib/employee-record-date';
import { isCalendarDate, payrollGroupDateRange, type PayrollGroup } from './data';
import { workspaceCurrencyId } from './organizationManagement';

export type TaxRateBand = {
  lowerLimit: number;
  upperLimit: number | null;
  rate: number;
  taxable: number;
};
export type TaxRateDraft = { currencyId: string; bands: TaxRateBand[] };
export type TaxRate = TaxRateDraft & { id: string; createdAt: string; updatedAt?: string };

const salaryTaxPolicies = [
  {
    label: 'Myanmar Union Taxation Law 2025',
    firstPeriod: '2025-04',
    lastPeriod: '2026-03',
    sourceUrl: 'https://www.ird.gov.mm/storage/laws/6892fa8676198-6-2025The%20Union%20Taxation%20Law%2C.pdf#page=19',
  },
  {
    label: 'Myanmar Union Taxation Law 2026',
    firstPeriod: '2026-04',
    lastPeriod: '2027-03',
    sourceUrl: 'https://ird.gov.mm/storage/laws/69b973a71f983-၂၀၂၆%20ခုနှစ်၊%20ပြည်ထောင်စု၏အခွန်အကောက်ဥပဒေ.pdf#page=24',
  },
] as const;

// Sections 19 and 20 of both laws use the same annual salary exemption, relief, and bands.
const annualSalaryExemption = 4_800_000;
const basicReliefRate = 0.2;
const basicReliefCap = 10_000_000;
export const defaultTaxRateBands: readonly TaxRateBand[] = [
  { lowerLimit: 0, upperLimit: 2_000_000, rate: 0, taxable: 0 },
  { lowerLimit: 2_000_000, upperLimit: 10_000_000, rate: 5, taxable: 400_000 },
  { lowerLimit: 10_000_000, upperLimit: 30_000_000, rate: 10, taxable: 2_000_000 },
  { lowerLimit: 30_000_000, upperLimit: 50_000_000, rate: 15, taxable: 3_000_000 },
  { lowerLimit: 50_000_000, upperLimit: 70_000_000, rate: 20, taxable: 4_000_000 },
  { lowerLimit: 70_000_000, upperLimit: null, rate: 25, taxable: 0 },
];

export const initialTaxRates: TaxRate[] = [{
  id: 'tax-rate-mmk',
  currencyId: workspaceCurrencyId,
  createdAt: '2017-12-22T10:55:29+06:30',
  updatedAt: '2021-10-22T12:54:24+06:30',
  bands: defaultTaxRateBands.map(band => ({ ...band })),
}];

function isTaxRateAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}

export function prepareTaxRateDraft(draft: TaxRateDraft): TaxRateDraft | string {
  const currencyId = typeof draft.currencyId === 'string' ? draft.currencyId.trim() : '';
  if (!currencyId) return 'Choose a currency.';
  if (!Array.isArray(draft.bands) || !draft.bands.length) return 'Add at least one tax rate band.';
  for (const band of draft.bands) {
    if (!band || !isTaxRateAmount(band.lowerLimit) || (band.upperLimit !== null
      && (!isTaxRateAmount(band.upperLimit) || band.upperLimit <= band.lowerLimit))) {
      return 'Enter valid limits with the upper limit above the lower limit.';
    }
    if (!isTaxRateAmount(band.rate) || band.rate > 100 || !isTaxRateAmount(band.taxable)) {
      return 'Enter a tax rate from 0 to 100 percent and a nonnegative taxable amount.';
    }
  }
  const bands = draft.bands.map(({ lowerLimit, upperLimit, rate, taxable }) => ({ lowerLimit, upperLimit, rate, taxable }))
    .sort((left, right) => left.lowerLimit - right.lowerLimit);
  if (bands.some((band, index) => index > 0 && band.lowerLimit < (bands[index - 1].upperLimit ?? Infinity))) {
    return 'Tax rate bands cannot overlap. An open-ended band must come last.';
  }
  return { currencyId, bands };
}

export function restoreTaxRates(value: unknown, currencyIds: ReadonlySet<string>): TaxRate[] {
  if (!Array.isArray(value)) return initialTaxRates.filter(rate => currencyIds.has(rate.currencyId));
  const rates: TaxRate[] = [];
  for (const entry of value) {
    if (!entry || typeof entry.id !== 'string' || !entry.id || !currencyIds.has(entry.currencyId)
      || rates.some(rate => rate.id === entry.id || rate.currencyId === entry.currencyId)) continue;
    const createdAt = readEmployeeRecordDate(entry.createdAt);
    const draft = prepareTaxRateDraft(entry);
    if (createdAt && typeof draft !== 'string') {
      rates.push({ ...draft, id: entry.id, createdAt, updatedAt: readEmployeeRecordDate(entry.updatedAt) });
    }
  }
  return rates;
}

export function myanmarPayrollTaxPolicy(period: string) {
  if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(period)) return null;
  return salaryTaxPolicies.find(policy => period >= policy.firstPeriod && period <= policy.lastPeriod) ?? null;
}

function annualSalaryTax(annualSalary: number, annualSsbRelief: number, rateBands: readonly TaxRateBand[], insuranceRelief = 0) {
  const salaryExempt = annualSalary <= annualSalaryExemption;
  const basicRelief = salaryExempt ? 0 : Math.min(annualSalary * basicReliefRate, basicReliefCap);
  const taxableIncome = salaryExempt ? 0 : Math.max(0, annualSalary - basicRelief - annualSsbRelief - insuranceRelief);
  const bands = rateBands.map(({ lowerLimit, upperLimit, rate: percentage, taxable }, index) => {
    const previousUpper = rateBands[index - 1]?.upperLimit ?? 0;
    // Legacy whole-currency bands can start one unit above the end of the previous band.
    const lower = Number.isInteger(previousUpper) && lowerLimit === previousUpper + 1 ? previousUpper : lowerLimit;
    const upper = upperLimit ?? Infinity;
    const income = Math.max(0, Math.min(taxableIncome, upper) - lower);
    const rate = percentage / 100;
    return { rate, income, tax: taxableIncome >= upper ? taxable : income * rate };
  });
  const annualTax = bands.reduce((total, band) => total + band.tax, 0);
  return { annualSalary, salaryExempt, basicRelief, annualSsbRelief, insuranceRelief, taxableIncome, bands, annualTax };
}

/** Resident employment estimate with basic relief and a separate one-time payment for the selected month. */
export function calculateMyanmarSalaryTax(
  monthlyTaxablePay: number, period: string, oneTimePay = 0, monthlySsb = 0, bands: readonly TaxRateBand[] = defaultTaxRateBands, insuranceRelief = 0,
) {
  const annualRecurringPay = monthlyTaxablePay * 12;
  const annualPay = annualRecurringPay + oneTimePay;
  if (!myanmarPayrollTaxPolicy(period) || !Number.isFinite(annualPay) || annualRecurringPay < 0 || oneTimePay < 0 || annualPay > Number.MAX_SAFE_INTEGER) return null;
  if (!Number.isFinite(monthlySsb) || monthlySsb < 0) return null;
  const annualSsbRelief = monthlySsb * 12;
  const annual = annualSalaryTax(annualPay, annualSsbRelief, bands, insuranceRelief);
  const annualRecurringTax = oneTimePay ? annualSalaryTax(annualRecurringPay, annualSsbRelief, bands, insuranceRelief).annualTax : annual.annualTax;
  const recurringMonthlyTax = annualRecurringTax / 12;
  // Demo allocation: the selected month's one-time amount adds its incremental annual tax to that month.
  const oneTimePayTax = annual.annualTax - annualRecurringTax;
  return {
    ...annual,
    salaryExemptionLimit: annualSalaryExemption,
    basicReliefRate,
    basicReliefCap,
    recurringMonthlyTax,
    oneTimePayTax,
    monthlyTax: Math.round(recurringMonthlyTax + oneTimePayTax),
  };
}

export function estimateMyanmarMonthlyIncomeTax(
  monthlyTaxablePay: number, period: string, oneTimePay = 0, monthlySsb = 0, bands?: readonly TaxRateBand[], insuranceRelief = 0,
): number | null {
  return calculateMyanmarSalaryTax(monthlyTaxablePay, period, oneTimePay, monthlySsb, bands, insuranceRelief)?.monthlyTax ?? null;
}

export type PayrollTaxSettlement = { priorEarnings: number; priorSsb: number; priorInsuranceRelief: number; priorWithholding: number };
export type PayrollTaxNoticeProjection = {
  employmentEnd: string;
  remainingPeriods: number;
  futureEarnings: number;
  futureSsb: number;
  futureInsuranceRelief: number;
};

export function payrollTaxSettlement(
  groups: readonly PayrollGroup[], employeeId: string, period: string, periodStart: string, joined: string,
): PayrollTaxSettlement | null {
  const policy = myanmarPayrollTaxPolicy(period);
  if (!policy || !isCalendarDate(joined)) return null;
  const months = new Map<string, { earnings: number; withholding: number; ssb: number; insurance: number; rank: string }>();
  for (const group of groups) {
    if (group.status === 'Draft' || group.period < policy.firstPeriod || group.period >= period
      || payrollGroupDateRange(group).to >= periodStart) continue;
    const row = group.rows.find(record => record.employeeId === employeeId);
    if (!row || row.grossPay === null || row.incomeTax === null) continue;
    const rank = `${group.status === 'Published' ? '1' : '0'}/${group.generatedAt}`;
    if (rank > (months.get(group.period)?.rank ?? '')) months.set(group.period, { earnings: row.grossPay, withholding: row.incomeTax,
      ssb: row.ssbEmployee ?? 0, insurance: row.insuranceRelief ?? 0, rank });
  }
  const first = joined.slice(0, 7) > policy.firstPeriod ? joined.slice(0, 7) : policy.firstPeriod;
  const date = new Date(`${first}-01T00:00:00Z`);
  const settlement: PayrollTaxSettlement = { priorEarnings: 0, priorSsb: 0, priorInsuranceRelief: 0, priorWithholding: 0 };
  for (let month = first; month < period; date.setUTCMonth(date.getUTCMonth() + 1), month = date.toISOString().slice(0, 7)) {
    const row = months.get(month);
    if (!row) return null;
    settlement.priorEarnings += row.earnings;
    settlement.priorSsb += row.ssb;
    settlement.priorInsuranceRelief += row.insurance;
    settlement.priorWithholding += row.withholding;
  }
  return settlement;
}

export function calculateMyanmarFinalPayTax(
  currentEarnings: number, settlement: PayrollTaxSettlement, currentSsb: number, currentInsuranceRelief: number,
  bands: readonly TaxRateBand[] = defaultTaxRateBands,
) {
  const annual = annualSalaryTax(settlement.priorEarnings + currentEarnings, settlement.priorSsb + currentSsb, bands,
    settlement.priorInsuranceRelief + currentInsuranceRelief);
  return {
    ...annual, salaryExemptionLimit: annualSalaryExemption, basicReliefRate, basicReliefCap,
    recurringMonthlyTax: 0, oneTimePayTax: 0,
    monthlyTax: Math.round(Math.max(0, annual.annualTax - settlement.priorWithholding)),
  };
}

export function calculateMyanmarNoticePayTax(
  currentEarnings: number, settlement: PayrollTaxSettlement, projection: PayrollTaxNoticeProjection,
  currentSsb: number, currentInsuranceRelief: number, bands?: readonly TaxRateBand[],
) {
  const details = calculateMyanmarFinalPayTax(currentEarnings + projection.futureEarnings, settlement,
    currentSsb + projection.futureSsb, currentInsuranceRelief + projection.futureInsuranceRelief, bands);
  return { ...details, monthlyTax: Math.round(Math.max(0, details.annualTax - settlement.priorWithholding) / projection.remainingPeriods) };
}
