import { isCalendarDate, type FinancialYear } from './data';

export type CurrencyDraft = { code: string; name: string; homeCurrency: boolean };
export type OrganizationCurrency = CurrencyDraft & { id: string; createdAt?: string; updatedAt?: string };
export type OrganizationExchangeRate = {
  id: string;
  fromCurrencyId: string;
  toCurrencyId: string;
  date: string;
  rate: number;
};
export type ExchangeRateDraft = Omit<OrganizationExchangeRate, 'id'>;
export type ExchangeRateYearDraft = { fromCurrencyId: string; year: number; rates: ExchangeRateDraft[] };
export type OrganizationYearEndReview = FinancialYear & { reviewedAt?: string; processedAt?: string };

export const workspaceCurrencyId = 'MMK';
export const currencyCodeLimit = 20;
export const currencyDescriptionLimit = 50;
export const initialOrganizationCurrencies: OrganizationCurrency[] = [
  { id: workspaceCurrencyId, code: 'MMK', name: 'Myanmar kyat', homeCurrency: true },
];

export function prepareCurrency(draft: CurrencyDraft, existingName?: string) {
  const code = draft.code.normalize('NFC').trim().toUpperCase();
  const name = draft.name.normalize('NFC').trim();
  if (!code || code.length > currencyCodeLimit) return `Enter a currency code with up to ${currencyCodeLimit} characters.`;
  if (!name || (name.length > currencyDescriptionLimit && name !== existingName)) {
    return `Enter a currency description with up to ${currencyDescriptionLimit} characters.`;
  }
  return { code, name, homeCurrency: draft.homeCurrency === true };
}

export function prepareExchangeRate(draft: ExchangeRateDraft, currencies: readonly OrganizationCurrency[]) {
  if (!currencies.some(currency => currency.id === draft.fromCurrencyId)
    || !currencies.some(currency => currency.id === draft.toCurrencyId)) return 'Choose currencies from the currency register.';
  if (draft.fromCurrencyId === draft.toCurrencyId) return 'Choose two different currencies.';
  if (!isCalendarDate(draft.date) || !draft.date.endsWith('-01')) return 'Choose a valid month.';
  if (!Number.isFinite(draft.rate) || draft.rate <= 0) return 'Enter an exchange rate greater than zero.';
  return {
    fromCurrencyId: draft.fromCurrencyId,
    toCurrencyId: draft.toCurrencyId,
    date: draft.date,
    rate: draft.rate,
  };
}

export function sameExchangeRateKey(left: ExchangeRateDraft, right: ExchangeRateDraft) {
  return left.fromCurrencyId === right.fromCurrencyId && left.toCurrencyId === right.toCurrencyId && left.date === right.date;
}

export function sameFinancialYear(left: FinancialYear, right: FinancialYear) {
  return left.startDate === right.startDate && left.endDate === right.endDate;
}

export function restoreOrganizationCurrencies(value: unknown): OrganizationCurrency[] {
  const currencies = [...initialOrganizationCurrencies];
  if (!Array.isArray(value)) return currencies;
  let homeCurrencyId: string | undefined;
  for (const currency of value) {
    if (!currency || typeof currency.id !== 'string' || !currency.id
      || typeof currency.code !== 'string' || typeof currency.name !== 'string') continue;
    // Older workspace records accepted descriptions up to 100 characters.
    const existingName = currency.name.length <= 100 ? currency.name.normalize('NFC').trim() : undefined;
    const prepared = prepareCurrency(currency, existingName);
    if (typeof prepared === 'string') continue;
    const timestamps = {
      ...(typeof currency.createdAt === 'string' && Number.isFinite(Date.parse(currency.createdAt)) ? { createdAt: currency.createdAt } : {}),
      ...(typeof currency.updatedAt === 'string' && Number.isFinite(Date.parse(currency.updatedAt)) ? { updatedAt: currency.updatedAt } : {}),
    };
    if (currency.id === workspaceCurrencyId && prepared.code === 'MMK') {
      currencies[0] = { id: workspaceCurrencyId, ...prepared, ...timestamps };
    } else if (!currencies.some(item => item.id === currency.id || item.code === prepared.code)) {
      currencies.push({ id: currency.id, ...prepared, ...timestamps });
    } else {
      continue;
    }
    if (prepared.homeCurrency) homeCurrencyId ??= currency.id;
  }
  return currencies.map(item => ({ ...item, homeCurrency: item.id === (homeCurrencyId ?? workspaceCurrencyId) }));
}

export function restoreOrganizationExchangeRates(value: unknown, currencies: readonly OrganizationCurrency[]): OrganizationExchangeRate[] {
  const rates: OrganizationExchangeRate[] = [];
  if (!Array.isArray(value)) return rates;
  for (const rate of value) {
    if (!rate || typeof rate.id !== 'string' || !rate.id) continue;
    const prepared = prepareExchangeRate(rate, currencies);
    if (typeof prepared !== 'string' && !rates.some(item => item.id === rate.id || sameExchangeRateKey(item, prepared))) {
      rates.push({ id: rate.id, ...prepared });
    }
  }
  return rates;
}

export function restoreOrganizationYearEndReviews(value: unknown): OrganizationYearEndReview[] {
  const reviews: OrganizationYearEndReview[] = [];
  if (!Array.isArray(value)) return reviews;
  for (const review of value) {
    if (!review || !isCalendarDate(review.startDate) || !isCalendarDate(review.endDate) || review.endDate <= review.startDate) continue;
    if (reviews.some(record => sameFinancialYear(record, review))) continue;
    const reviewedAt = typeof review.reviewedAt === 'string' && Number.isFinite(Date.parse(review.reviewedAt)) ? review.reviewedAt : undefined;
    const processedAt = typeof review.processedAt === 'string' && Number.isFinite(Date.parse(review.processedAt)) ? review.processedAt : undefined;
    // A period previously processed and undone still belongs in the financial year picker.
    reviews.push({ startDate: review.startDate, endDate: review.endDate, reviewedAt, processedAt });
  }
  return reviews;
}
