import { useId, useRef, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Badge, Button, EmptyState } from '../components/ui';
import { Checkbox } from '../components/ui/checkbox';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { DEMO_DATE, formatDate, type FinancialYear } from '../data';
import {
  currencyCodeLimit, currencyDescriptionLimit, sameFinancialYear, workspaceCurrencyId,
  type CurrencyDraft, type ExchangeRateDraft, type OrganizationCurrency,
} from '../organizationManagement';
import { useStore } from '../store';
import { demoYearEndPeriod } from '../peopleDemoSamples';
import { ProfileEditor, ProfileFields, ProfileRemoveDialog, type ProfileFormField } from './EmployeeProfileEditor';

const dateOptions = { day: 'numeric', month: 'short', year: 'numeric' } as const;
const formatTimestamp = (value?: string) => value
  ? new Date(value).toLocaleDateString('en-GB', { ...dateOptions, timeZone: 'Asia/Yangon' }) : 'Not recorded';
const currencyColumns = [
  { value: 'code', label: 'Currency code' }, { value: 'name', label: 'Currency description' },
  { value: 'homeCurrency', label: 'Home currency' }, { value: 'createdAt', label: 'Created date' },
  { value: 'updatedAt', label: 'Updated date' },
] as const;
const currencyFilterOptions = currencyColumns.filter(column => column.value !== 'homeCurrency');
type CurrencyColumn = typeof currencyColumns[number]['value'];
type CurrencyFilter = { field: CurrencyColumn; mode: 'Full Text' | 'Contains'; value: string };
const emptyCurrency: CurrencyDraft = { code: '', name: '', homeCurrency: false };
const defaultCurrencyFilter: CurrencyFilter = { field: 'code', mode: 'Full Text', value: '' };
const currencyComparer = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
const localIsoDate = new Intl.DateTimeFormat('sv-SE', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Yangon',
});

function matchesCurrency(currency: OrganizationCurrency, { field, mode, value }: CurrencyFilter) {
  const needle = value.trim().toLowerCase();
  if (!needle) return true;
  const selected = currency[field];
  if (typeof selected !== 'string') return false;
  const matches = (text: string) => mode === 'Full Text' ? text.toLowerCase() === needle : text.toLowerCase().includes(needle);
  if (field !== 'createdAt' && field !== 'updatedAt') return matches(selected);
  const date = localIsoDate.format(new Date(selected));
  const numericFilter = needle.replace(/[/.]/g, '-');
  return matches(formatTimestamp(selected)) || [date, date.split('-').reverse().join('-')]
    .some(text => mode === 'Full Text' ? text === numericFilter : text.includes(numericFilter));
}

export function OrganizationCurrencyPage() {
  const {
    organizationCurrencies: currencies, isWorkspaceAdmin, saveOrganizationCurrency, removeOrganizationCurrencies, toast,
  } = useStore();
  const [draft, setDraft] = useState(emptyCurrency);
  const [editingId, setEditingId] = useState('');
  const [error, setError] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterDraft, setFilterDraft] = useState(defaultCurrencyFilter);
  const [filter, setFilter] = useState(defaultCurrencyFilter);
  const [sort, setSort] = useState<{ field: CurrencyColumn; direction: 'ascending' | 'descending' }>({ field: 'code', direction: 'ascending' });
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const id = useId();
  const codeInput = useRef<HTMLInputElement>(null);
  const editing = currencies.find(currency => currency.id === editingId);
  const matching = currencies.filter(currency => matchesCurrency(currency, filter)).sort((a, b) => {
    const order = currencyComparer.compare(String(a[sort.field] ?? ''), String(b[sort.field] ?? ''));
    return (sort.direction === 'ascending' ? order : -order) || currencyComparer.compare(a.code, b.code);
  });
  const paging = usePagination(matching, JSON.stringify([filter, sort]), 10);
  const selectable = paging.items.filter(currency => currency.id !== workspaceCurrencyId && !currency.homeCurrency);
  const selectedOnPage = selectable.filter(currency => selected.includes(currency.id));
  const isDateFilter = filterDraft.field === 'createdAt' || filterDraft.field === 'updatedAt';

  function resetEntry() {
    setDraft(emptyCurrency);
    setEditingId('');
    setError('');
  }

  function edit(currency: OrganizationCurrency) {
    setDraft({ code: currency.code, name: currency.name, homeCurrency: currency.homeCurrency });
    setEditingId(currency.id);
    setError('');
    codeInput.current?.focus();
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const failure = saveOrganizationCurrency(draft, editingId || undefined);
    if (failure) return setError(failure);
    if (editingId && draft.homeCurrency) setSelected(current => current.filter(item => item !== editingId));
    toast(editing ? 'Currency updated.' : 'Currency saved.');
    resetEntry();
  }

  function applyFilter(next: CurrencyFilter) {
    setFilter(next);
    setSelected([]);
    paging.setPage(1);
  }

  function select(ids: string[], checked: boolean) {
    setSelected(current => checked ? [...new Set([...current, ...ids])] : current.filter(item => !ids.includes(item)));
  }

  return <>
    <div className="page-heading"><h1 className="page-title">Currency</h1></div>
    {isWorkspaceAdmin && <section className="panel mb-4" aria-label="Currency entry">
      <form className="grid gap-4 p-4 sm:p-5" onSubmit={save}>
        <h2 className="panel-title">{editing ? 'Edit currency' : 'Add currency'}</h2>
        <div className="grid gap-4 sm:grid-cols-[minmax(9rem,14rem)_minmax(0,1fr)]">
          <label className="field">Currency code
            <Input ref={codeInput} required maxLength={currencyCodeLimit} value={draft.code}
              onChange={event => setDraft({ ...draft, code: event.target.value })} />
          </label>
          <label className="field">Currency description
            <textarea className="input min-h-20 resize-y" required maxLength={Math.max(currencyDescriptionLimit, editing?.name.length ?? 0)}
              value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} />
          </label>
        </div>
        <label htmlFor={`${id}-home`} className="flex w-fit items-center gap-2 text-sm font-semibold text-ink">
          <Checkbox id={`${id}-home`} checked={draft.homeCurrency} onCheckedChange={value => setDraft({ ...draft, homeCurrency: value === true })} />Home currency
        </label>
        {editing && <ProfileFields fields={{ 'Created date': formatTimestamp(editing.createdAt), 'Updated date': formatTimestamp(editing.updatedAt) }} />}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{editing ? 'Update' : 'Save'}</Button>
          <Button type="button" variant="outline" onClick={() => editing ? edit(editing) : resetEntry()}>Cancel</Button>
        </div>
      </form>
    </section>}
    <section className="panel" aria-label="Currency register">
      <div className="toolbar flex-wrap justify-between">
        <Button type="button" variant="outline" aria-controls={`${id}-filters`} aria-expanded={filterOpen}
          onClick={() => setFilterOpen(!filterOpen)}>
          Filter <ChevronDown size={16} className={filterOpen ? 'rotate-180' : undefined} aria-hidden="true" />
        </Button>
        {isWorkspaceAdmin && selected.length > 0 && <Button type="button" variant="outline" onClick={() => setConfirmRemoval(true)}>
          Delete selected ({selected.length})
        </Button>}
      </div>
      <form id={`${id}-filters`} hidden={!filterOpen} className="border-t border-line px-4 py-3"
        onSubmit={event => { event.preventDefault(); applyFilter(filterDraft); }}>
        <fieldset className="flex flex-wrap gap-x-3 gap-y-2">
          <legend className="sr-only">Match currency filter</legend>
          {(['Full Text', 'Contains'] as const).map(mode => <label key={mode} className="flex items-center gap-1.5 text-sm text-ink">
            <input type="radio" name={`${id}-match`} checked={filterDraft.mode === mode} className="accent-brand"
              onChange={() => setFilterDraft({ ...filterDraft, mode, value: isDateFilter ? '' : filterDraft.value })} />{mode}
          </label>)}
        </fieldset>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <SearchableComboboxField id={`${id}-field`} label="Filter field" options={currencyFilterOptions} value={filterDraft.field}
            className="w-full sm:max-w-xs" onValueChange={value => {
              const field = currencyFilterOptions.find(item => item.value === value)?.value;
              if (field) setFilterDraft({ ...filterDraft, field, value: '' });
            }} />
          {isDateFilter && filterDraft.mode === 'Full Text' ? <DatePicker label="Filter date" className="w-full sm:max-w-xs"
            value={filterDraft.value} onValueChange={value => setFilterDraft({ ...filterDraft, value })} />
            : <label className="field w-full sm:max-w-xs">Filter value
              <Input value={filterDraft.value} onChange={event => setFilterDraft({ ...filterDraft, value: event.target.value })} />
            </label>}
          <Button type="submit">Search</Button>
          <Button type="button" variant="outline" onClick={() => {
            setFilterDraft(defaultCurrencyFilter);
            applyFilter(defaultCurrencyFilter);
          }}>Clear</Button>
        </div>
      </form>
      {matching.length ? <div className="table-wrap" role="region" aria-label="Currency table" tabIndex={0}>
        <table className="data-table">
          <thead><tr>
            {isWorkspaceAdmin && <th scope="col"><Checkbox aria-label="Select currencies on this page" disabled={!selectable.length}
              checked={selectedOnPage.length > 0 && (selectedOnPage.length === selectable.length || 'indeterminate')}
              onCheckedChange={value => select(selectable.map(currency => currency.id), value === true)} /></th>}
            {currencyColumns.map(({ value, label }) => {
              const direction = sort.field === value ? sort.direction : undefined;
              const Icon = direction === 'ascending' ? ArrowUp : direction === 'descending' ? ArrowDown : ArrowUpDown;
              return <th key={value} scope="col" aria-sort={direction}>
                <button type="button" className="inline-flex items-center gap-1 hover:text-brand" onClick={() => setSort({
                  field: value, direction: direction === 'ascending' ? 'descending' : 'ascending',
                })}>{label}<Icon size={14} aria-hidden="true" /></button>
              </th>;
            })}
            {isWorkspaceAdmin && <th scope="col">Actions</th>}
          </tr></thead>
          <tbody>{paging.items.map(currency => <tr key={currency.id}>
            {isWorkspaceAdmin && <td><Checkbox aria-label={`Select ${currency.code}`} checked={selected.includes(currency.id)}
              disabled={currency.id === workspaceCurrencyId || currency.homeCurrency}
              onCheckedChange={value => select([currency.id], value === true)} /></td>}
            <td className="font-bold">{currency.code}</td><td>{currency.name}</td>
            <td>{currency.homeCurrency ? <Badge>Yes</Badge> : 'No'}</td>
            <td>{formatTimestamp(currency.createdAt)}</td><td>{formatTimestamp(currency.updatedAt)}</td>
            {isWorkspaceAdmin && <td>
              <button className="text-button" type="button" aria-label={`Edit currency ${currency.code}`}
                onClick={() => edit(currency)}>Edit</button>
            </td>}
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState title="No currencies found" description="Try another currency code or description." />}
      <Pagination {...paging} />
    </section>
    <ProfileRemoveDialog open={isWorkspaceAdmin && confirmRemoval} onOpenChange={setConfirmRemoval}
      title="Delete currencies" description={`Delete ${selected.length} selected currencies from the register?`}
      removeLabel="Delete" onRemove={() => {
        const failure = removeOrganizationCurrencies(selected);
        if (failure) return failure;
        if (selected.includes(editingId)) resetEntry();
        setSelected([]);
        toast(selected.length === 1 ? 'Currency deleted.' : 'Currencies deleted.');
        return null;
      }} />
  </>;
}

const months = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0'));
const demoYear = Number(DEMO_DATE.slice(0, 4));
const calendarYearOptions = Array.from({ length: demoYear - 1900 + 6 }, (_, index) => String(demoYear + 5 - index))
  .map(year => ({ value: year, label: year }));

export function OrganizationExchangeRatesPage() {
  const { organizationCurrencies: currencies, organizationExchangeRates } = useStore();
  const [currency, setCurrency] = useState('');
  const [year, setYear] = useState(String(demoYear));
  const id = useId();
  const base = currencies.find(item => item.id === currency) ?? currencies.find(item => item.homeCurrency);
  const sample = organizationExchangeRates.find(rate => rate.id.startsWith('demo-exchange-'));
  return <>
    <div className="page-heading"><h1 className="page-title">Exchange Rate Multi</h1></div>
    <section className="panel" aria-label="Monthly exchange rates">
      <div className="toolbar flex-wrap items-end">
        <SearchableComboboxField id={`${id}-currency`} label="Base currency"
          options={currencies.map(item => ({ value: item.id, label: `${item.code} · ${item.name}` }))}
          value={base?.id ?? ''} onValueChange={setCurrency} className="w-full sm:max-w-xs" />
        <SearchableComboboxField id={`${id}-year`} label="Calendar year" options={calendarYearOptions}
          value={year} onValueChange={setYear} className="w-full sm:max-w-xs" />
      </div>
      {sample && <div className="px-4 pb-3"><DemoFilterHint onApply={() => {
        setCurrency(sample.fromCurrencyId);
        setYear(sample.date.slice(0, 4));
      }}>{sample.date.slice(0, 4)} · {currencies.find(item => item.id === sample.fromCurrencyId)?.code} base rates</DemoFilterHint></div>}
      {base && year && <ExchangeRateMatrix key={`${base.id}:${year}`} base={base} year={year} />}
    </section>
  </>;
}

function ExchangeRateMatrix({ base, year }: { base: OrganizationCurrency; year: string }) {
  const {
    organizationCurrencies: currencies, organizationExchangeRates: rates, saveOrganizationExchangeRates, isWorkspaceAdmin, toast,
  } = useStore();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const otherCurrencies = currencies.filter(item => item.id !== base.id);
  const paging = usePagination(otherCurrencies, `${base.id}:${year}`);
  const rateKey = (currency: string, month: string) => `${currency}:${month}`;
  const saved = Object.fromEntries(rates.filter(rate => rate.fromCurrencyId === base.id && rate.date.startsWith(`${year}-`))
    .map(rate => [rateKey(rate.toCurrencyId, rate.date.slice(5, 7)), String(rate.rate)]));
  const valueFor = (key: string) => draft[key] ?? saved[key] ?? '';
  const dirty = Object.keys(draft).length > 0;

  function changeRate(key: string, value: string) {
    setDraft(current => {
      const next = { ...current, [key]: value };
      if (value === (saved[key] ?? '')) delete next[key];
      return next;
    });
    setError('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const replacements: ExchangeRateDraft[] = [];
    for (const currency of otherCurrencies) {
      for (const month of months) {
        const value = valueFor(rateKey(currency.id, month));
        if (value !== '') replacements.push({
          fromCurrencyId: base.id, toCurrencyId: currency.id, date: `${year}-${month}-01`, rate: Number(value),
        });
      }
    }
    const failure = saveOrganizationExchangeRates({ fromCurrencyId: base.id, year: Number(year), rates: replacements });
    if (failure) return setError(failure);
    setDraft({});
    toast('Exchange rates saved.');
  }

  if (!otherCurrencies.length) return <div className="space-y-4 px-4 py-5 sm:px-6">
    <EmptyState title="No quote currencies" description="Add another currency to enter monthly exchange rates." />
    <Button asChild variant="outline"><a href="#/organization/currencies">Open Currency</a></Button>
  </div>;

  return <form onSubmit={submit}>
    <p className="px-4 py-3 text-sm text-muted">Enter how many units of each currency equal 1 {base.code}.</p>
    <div className="table-wrap" role="region" aria-label="Exchange rate matrix" tabIndex={0}>
      <table className="data-table">
        <thead><tr><th scope="col">Currency</th>{months.map(month => <th scope="col" key={month}>{month}</th>)}</tr></thead>
        <tbody>{paging.items.map(currency => <tr key={currency.id}>
          <td><span className="font-bold">{currency.name}</span><span className="ml-2 text-xs text-muted">{currency.code}</span></td>
          {months.map(month => {
            const key = rateKey(currency.id, month);
            const value = valueFor(key);
            return <td key={month}>
              {isWorkspaceAdmin ? <Input className="h-9 w-24 tabular-nums" type="number" step="any" inputMode="decimal"
                aria-label={`${currency.code} exchange rate for ${year}-${month}`} value={value}
                onChange={event => changeRate(key, event.target.value)} /> : value || 'No rate entered'}
            </td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>
    <Pagination {...paging} />
    {error && <p role="alert" className="px-4 py-2 text-sm text-danger">{error}</p>}
    {isWorkspaceAdmin && <div className="flex flex-wrap justify-end gap-3 border-t border-line px-4 py-4">
      <Button type="button" variant="outline" disabled={!dirty} onClick={() => { setDraft({}); setError(''); }}>Cancel</Button>
      <Button type="submit" disabled={!dirty}>Save exchange rates</Button>
    </div>}
  </form>;
}

const yearFields: readonly ProfileFormField[] = [
  { name: 'startDate', label: 'Start date', type: 'date', required: true },
  { name: 'endDate', label: 'End date', type: 'date', required: true },
];
const formatPeriod = (period: FinancialYear) =>
  `${formatDate(period.startDate, dateOptions)} – ${formatDate(period.endDate, dateOptions)}`;
const periodKey = (period: FinancialYear) => `${period.startDate}:${period.endDate}`;
const archiveCategories = [
  'Transfer', 'Termination/Resignation', 'Promotion', 'Demotion',
  'Pay Type Change', 'Title Change', 'Salary Change', 'Currency Change',
  'Off Day', 'Attendance', 'Shift Assign', 'Service Money Record',
  'Part Time Assign', 'Part Time Record', 'Piece Rate Assign', 'Piece Rate Record',
  'Bonus', 'Normal Allowance', 'Normal Deduction', 'Insurance Deduction',
  'Adjustment', 'Payroll', 'Leave', 'Overtime', 'Saving Interest',
];

export function OrganizationYearEndPage() {
  const {
    financialYear, isWorkspaceAdmin, organizationYearEndReviews: reviews, saveFinancialYear,
    processOrganizationYearEnd, undoOrganizationYearEnd, toast,
  } = useStore();
  const [editing, setEditing] = useState(false);
  const [selection, setSelection] = useState('');
  const [error, setError] = useState('');
  const id = useId();
  const periods = financialYear ? [financialYear, ...reviews.filter(period => !sameFinancialYear(period, financialYear))] : reviews;
  const period = periods.find(item => periodKey(item) === selection) ?? financialYear;
  const review = reviews.find(item => period && sameFinancialYear(item, period));
  const processed = Boolean(review?.processedAt);
  const sample = reviews.find(item => sameFinancialYear(item, demoYearEndPeriod));

  function changeStatus() {
    if (!period) return;
    const failure = processed ? undoOrganizationYearEnd(period) : processOrganizationYearEnd(period);
    if (failure) return setError(failure);
    setError('');
    toast(processed ? 'Year end undone.' : 'Year end processed.');
  }

  return <>
    <div className="page-heading"><h1 className="page-title">Year End</h1></div>
    <section className="panel grid gap-5 p-4 sm:p-6" aria-label="Year-end process">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SearchableComboboxField id={`${id}-financial-year`} label="Financial year"
          options={periods.map(item => ({ value: periodKey(item), label: formatPeriod(item) }))}
          value={period ? periodKey(period) : ''} onValueChange={value => { setSelection(value); setError(''); }}
          className="w-full sm:max-w-sm" />
        {isWorkspaceAdmin && <Button type="button" variant="outline" onClick={() => setEditing(true)}>
          {financialYear ? 'Edit financial year' : 'Set financial year'}
        </Button>}
      </div>
      {sample && <DemoFilterHint onApply={() => { setSelection(periodKey(sample)); setError(''); }}>
        {formatPeriod(sample)}
      </DemoFilterHint>}
      {period && <ProfileFields fields={{
        Status: processed ? 'Processed' : 'Ready to process',
        ...(review?.processedAt ? { 'Processed date': formatTimestamp(review.processedAt) } : {}),
        ...(review?.reviewedAt ? { 'Reviewed date': formatTimestamp(review.reviewedAt) } : {}),
      }} />}
      <div className="grid gap-2">
        <h2 className="panel-title">Archive categories</h2>
        <p className="text-sm text-muted">Process and Undo update the selected period’s status in this demo.</p>
        <ul className="grid list-disc gap-x-6 gap-y-2 rounded-lg border border-line bg-background py-4 pl-8 pr-4 text-sm text-ink sm:grid-cols-2 xl:grid-cols-4">
          {archiveCategories.map(category => <li key={category}>{category}</li>)}
        </ul>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {isWorkspaceAdmin && <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!period} onClick={changeStatus}>{processed ? 'Undo' : 'Process'}</Button>
        <Button type="button" variant="outline" onClick={() => { setSelection(''); setError(''); }}>Cancel</Button>
      </div>}
    </section>
    <ProfileEditor open={isWorkspaceAdmin && editing} onOpenChange={setEditing} title="Financial year"
      description="Set the organization’s financial reporting period." fields={yearFields} values={financialYear ?? {}}
      saveLabel="Save financial year" onSave={({ startDate, endDate }) => {
        const failure = saveFinancialYear({ startDate, endDate });
        if (!failure) {
          setSelection('');
          setError('');
          toast('Financial year saved.');
        }
        return failure;
      }} />
  </>;
}
