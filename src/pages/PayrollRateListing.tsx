import { useId, useState, type ReactNode } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Button, EmptyState } from '../components/ui';
import { Checkbox } from '../components/ui/checkbox';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { formatEmployeeCatalogDate } from '../lib/employee-record-date';
import { formatPayrollRecordDate } from '../lib/payroll-record-date';
import { workspaceCurrencyId, type OrganizationCurrency } from '../organizationManagement';
import { useStore } from '../store';
import { ProfileRemoveDialog } from './EmployeeProfileEditor';

const allColumns = [
  { value: 'currency', label: 'Currency' }, { value: 'description', label: 'Description' },
  { value: 'createdAt', label: 'Created Date' }, { value: 'updatedAt', label: 'Updated Date' },
] as const;
type FilterField = typeof allColumns[number]['value'];
type RateFilter = { field: FilterField; match: 'Full Text' | 'Contains'; value: string };
const emptyFilter: RateFilter = { field: 'currency', match: 'Full Text', value: '' };
const isDateFilter = (field: FilterField) => field === 'createdAt' || field === 'updatedAt';

export function taxRateCurrencyName(currency: OrganizationCurrency) {
  return currency.id === workspaceCurrencyId && currency.name === 'Myanmar kyat' ? 'Kyats' : currency.name;
}

type CurrencyRateRecord = { currencyId: string; id: string; createdAt: string; updatedAt?: string };

export function PayrollRateListing<T extends CurrencyRateRecord>({ kind, rates, onRemove, renderEntry }: {
  kind: 'ssb' | 'tax';
  rates: readonly T[];
  onRemove: (ids: readonly string[]) => string | null;
  renderEntry: (existing: T | undefined, onFinish: () => void, onAddAgain: () => void) => ReactNode;
}) {
  const { organizationCurrencies, isWorkspaceAdmin, toast } = useStore();
  const isTax = kind === 'tax';
  const title = isTax ? 'Tax Rate Listing' : 'SSB Rate Listing';
  const label = isTax ? 'tax rate' : 'SSB rate';
  const pluralName = isTax ? 'Tax rates' : 'SSB rates';
  const listingColumns = isTax ? allColumns.filter(column => column.value !== 'description') : allColumns;
  const currencyName = (currency: OrganizationCurrency) => isTax ? taxRateCurrencyName(currency) : currency.code;
  const id = useId();
  const [entry, setEntry] = useState<T | 'new' | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterDraft, setFilterDraft] = useState(emptyFilter);
  const [filter, setFilter] = useState(emptyFilter);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const currencies = new Map(organizationCurrencies.map(currency => [currency.id, currency]));
  const matching = rates.flatMap(rate => {
    const currency = currencies.get(rate.currencyId);
    if (!currency) return [];
    const values: Record<FilterField, string> = {
      currency: currencyName(currency), description: currency.name,
      createdAt: rate.createdAt, updatedAt: rate.updatedAt ?? '',
    };
    const query = filter.value.trim().toLowerCase();
    const source = values[filter.field];
    const value = isDateFilter(filter.field) && source ? formatEmployeeCatalogDate(source).split(' ')[0] : source.toLowerCase();
    const keyword = isDateFilter(filter.field) ? (/^\d{4}-\d{2}-\d{2}$/.test(query)
      ? query.split('-').reverse().join('/') : query.replace(/[.-]/g, '/')) : query;
    const matches = !query || (filter.match === 'Full Text' ? value === keyword : value.includes(keyword));
    return matches ? [{ rate, currency }] : [];
  }).sort((left, right) => currencyName(left.currency).localeCompare(currencyName(right.currency)));
  const paging = usePagination(matching, JSON.stringify(filter), 10);
  const selectedOnPage = paging.items.filter(({ rate }) => selected.includes(rate.id)).length;

  function applyFilter(next: RateFilter) {
    setFilter(next);
    setSelected([]);
    paging.setPage(1);
  }

  function select(ids: readonly string[], checked: boolean) {
    setSelected(current => checked ? [...new Set([...current, ...ids])] : current.filter(value => !ids.includes(value)));
  }

  if (entry && isWorkspaceAdmin) return renderEntry(entry === 'new' ? undefined : entry,
    () => { setEntry(null); setSelected([]); }, () => { setEntry('new'); setSelected([]); });

  return <>
    <div className="page-heading">
      <h1 className="page-title">{title}</h1>
      {isTax && isWorkspaceAdmin && <Button type="button" onClick={() => setEntry('new')}>
        <Plus size={16} aria-hidden="true" /> Add tax rate
      </Button>}
    </div>
    <section className="panel" aria-label={pluralName}>
      <div className="toolbar flex-wrap">
        <Button variant="outline" type="button" aria-controls={`${id}-filters`} aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>
          Filter <ChevronDown size={16} className={filterOpen ? 'rotate-180' : undefined} aria-hidden="true" />
        </Button>
      </div>
      <form hidden={!filterOpen} id={`${id}-filters`} className="border-t border-line px-4 py-3"
        onSubmit={event => { event.preventDefault(); applyFilter(filterDraft); }}>
        <fieldset className="flex flex-wrap gap-3">
          <legend className="sr-only">Match {label} filter</legend>
          {(['Full Text', 'Contains'] as const).map(match => <label key={match} className="flex items-center gap-1.5 text-sm text-ink">
            <input type="radio" name={`${id}-match`} checked={filterDraft.match === match} className="accent-brand"
              onChange={() => setFilterDraft({ ...filterDraft, match, value: isDateFilter(filterDraft.field) ? '' : filterDraft.value })} />
            {match}
          </label>)}
        </fieldset>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <SearchableComboboxField id={`${id}-filter-column`} label="Filter field" options={listingColumns}
            className="w-full sm:max-w-xs" value={filterDraft.field} onValueChange={value => {
              const field = listingColumns.find(column => column.value === value)?.value;
              if (field) setFilterDraft({ ...filterDraft, field, value: '' });
            }} />
          {isDateFilter(filterDraft.field) && filterDraft.match === 'Full Text'
            ? <DatePicker label="Filter date" className="w-full sm:max-w-xs" value={filterDraft.value}
              onValueChange={value => setFilterDraft({ ...filterDraft, value })} />
            : <label className="field w-full sm:max-w-xs">Filter value
              <Input value={filterDraft.value} onChange={event => setFilterDraft({ ...filterDraft, value: event.currentTarget.value })} />
            </label>}
          <Button type="submit">Search</Button>
          <Button type="button" variant="outline" onClick={() => { setFilterDraft(emptyFilter); applyFilter(emptyFilter); }}>Clear</Button>
        </div>
      </form>
      <div className="table-wrap" role="region" tabIndex={0} aria-label={`${label} table`}>
        <table className="data-table" aria-label={title}>
          <thead><tr>
            {isWorkspaceAdmin && <th scope="col"><Checkbox aria-label="Select rates on this page" disabled={!paging.items.length}
              checked={selectedOnPage > 0 && (selectedOnPage === paging.items.length || 'indeterminate')}
              onCheckedChange={value => select(paging.items.map(({ rate }) => rate.id), value === true)} /></th>}
            {listingColumns.map(({ value, label }) => <th key={value} scope="col">{label}</th>)}
            {isWorkspaceAdmin && <th scope="col"><span className="sr-only">Actions</span></th>}
          </tr></thead>
          <tbody>{paging.items.map(({ rate, currency }) => <tr key={rate.id}>
            {isWorkspaceAdmin && <td><Checkbox aria-label={`Select ${label} for ${currencyName(currency)}`} checked={selected.includes(rate.id)}
              onCheckedChange={value => select([rate.id], value === true)} /></td>}
            <td className="font-semibold">{currencyName(currency)}</td>{!isTax && <td>{currency.name}</td>}
            <td>{formatPayrollRecordDate(rate.createdAt, 'created')}</td><td>{formatPayrollRecordDate(rate.updatedAt, 'updated')}</td>
            {isWorkspaceAdmin && <td><Button type="button" variant="outline" size="sm" aria-label={`Edit ${label} for ${currencyName(currency)}`}
              onClick={() => setEntry(rate)}>Edit</Button></td>}
          </tr>)}</tbody>
        </table>
      </div>
      {!matching.length && <EmptyState title={rates.length ? `No matching ${label}s` : `No ${label}s configured`}
        description={rates.length ? 'Try another filter.' : 'An administrator can add a rate for a currency.'} />}
      <Pagination {...paging} numbered />
      {isWorkspaceAdmin && <div className="flex flex-wrap gap-2 border-t border-line p-4 sm:px-5">
        {!isTax && <Button type="button" onClick={() => setEntry('new')}>Add</Button>}
        <Button type="button" variant="outline" disabled={!selected.length} onClick={() => setConfirmRemoval(true)}>Delete</Button>
      </div>}
    </section>
    <ProfileRemoveDialog open={isWorkspaceAdmin && confirmRemoval} onOpenChange={setConfirmRemoval} title={`Delete ${label}s`}
      description={`Delete ${selected.length} selected ${selected.length === 1 ? 'rate' : 'rates'}?`} removeLabel="Delete" onRemove={() => {
        const failure = onRemove(selected);
        if (failure) return failure;
        setSelected([]);
        toast(`${pluralName} deleted.`);
        return null;
      }} />
  </>;
}
