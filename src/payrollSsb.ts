export type SsbRateBand = {
  lowerLimit: number;
  upperLimit: number;
  employee: number;
  employer: number;
};
export type SsbRateDraft = {
  currencyId: string;
  mode: 'amount' | 'percentage';
  bands: SsbRateBand[];
};
export type SsbRate = SsbRateDraft & { id: string; createdAt: string; updatedAt?: string };

const maxAmount = 2_147_483_647;
const validLimit = (value: number) => Number.isFinite(value) && value >= 0 && value <= maxAmount;

export function prepareSsbRateDraft(draft: SsbRateDraft): SsbRateDraft | string {
  if (!draft.currencyId?.trim()) return 'Choose a currency.';
  if (draft.mode !== 'amount' && draft.mode !== 'percentage') return 'Choose By Amount or By Percentage.';
  if (!Array.isArray(draft.bands) || !draft.bands.length) return 'Add at least one rate band.';

  const maxContribution = draft.mode === 'percentage' ? 100 : maxAmount;
  for (const band of draft.bands) {
    if (!band || !validLimit(band.lowerLimit) || !validLimit(band.upperLimit) || band.upperLimit < band.lowerLimit) {
      return 'Enter valid limits with the upper limit at or above the lower limit.';
    }
    if (![band.employee, band.employer].every(value => Number.isFinite(value) && value > 0 && value <= maxContribution)) {
      return draft.mode === 'percentage' ? 'Enter employee and employer percentages above zero and at most 100.'
        : 'Enter employee and employer amounts above zero.';
    }
  }
  const bands = [...draft.bands].sort((left, right) => left.lowerLimit - right.lowerLimit);
  if (bands.some((band, index) => index > 0 && band.lowerLimit <= bands[index - 1].upperLimit)) {
    return 'Rate bands cannot overlap. Both limits are inclusive.';
  }
  return { currencyId: draft.currencyId.trim(), mode: draft.mode, bands: bands.map(({ lowerLimit, upperLimit, employee, employer }) => ({
    lowerLimit, upperLimit, employee, employer,
  })) };
}

export function restoreSsbRates(value: unknown, currencyIds: ReadonlySet<string>): SsbRate[] {
  if (!Array.isArray(value)) return [];
  const restored: SsbRate[] = [];
  for (const entry of value) {
    if (!entry || typeof entry.id !== 'string' || !entry.id || typeof entry.currencyId !== 'string'
      || !currencyIds.has(entry.currencyId) || typeof entry.createdAt !== 'string' || !Number.isFinite(Date.parse(entry.createdAt))
      || restored.some(rate => rate.id === entry.id || rate.currencyId === entry.currencyId)) continue;
    const draft = prepareSsbRateDraft(entry);
    if (typeof draft !== 'string') restored.push({
      ...draft, id: entry.id, createdAt: entry.createdAt,
      updatedAt: typeof entry.updatedAt === 'string' && Number.isFinite(Date.parse(entry.updatedAt)) ? entry.updatedAt : undefined,
    });
  }
  return restored;
}

export function calculatePayrollSsb(rate: SsbRateDraft | undefined, basicPay: number) {
  const band = rate?.bands.find(item => basicPay >= item.lowerLimit && basicPay <= item.upperLimit);
  if (!band) return undefined;
  const contribution = (amount: number) => rate?.mode === 'percentage' ? Math.round(basicPay * amount) / 100 : amount;
  return { ssbEmployee: contribution(band.employee), ssbEmployer: contribution(band.employer) };
}
