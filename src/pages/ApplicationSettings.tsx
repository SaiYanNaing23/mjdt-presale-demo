import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Plus, Search } from 'lucide-react';
import {
  applicationSettingKeyLimit, applicationSettingValueLimit, type ApplicationSetting, type ApplicationSettingDraft,
} from '../applicationSettings';
import { Pagination, usePagination } from '../components/pagination';
import { Badge, Button, EmptyState } from '../components/ui';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { applicationSettingsPath } from '../navigation';
import { useStore } from '../store';

const listing = `#/${applicationSettingsPath}`;
const emptyDraft: ApplicationSettingDraft = { keyName: '', keyValue: '', encrypted: false };
const searchFields = [
  { value: 'keyName', label: 'Key Name' },
  { value: 'keyValue', label: 'Key Value' },
  { value: 'createdDate', label: 'Created Date' },
  { value: 'updatedDate', label: 'Updated Date' },
] as const;
type Field = typeof searchFields[number]['value'];
type SearchMode = 'Full Text' | 'Contains';
type Filter = { field: Field; mode: SearchMode; text: string };
type SortOrder = { field: Field; direction: 'ascending' | 'descending' };

const defaultFilter: Filter = { field: 'keyName', mode: 'Full Text', text: '' };
const defaultSort: SortOrder = { field: 'keyName', direction: 'ascending' };
const comparer = new Intl.Collator('en', { sensitivity: 'base' });
const writtenDateFormat = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

function displayDate(value: string) {
  const [year, month, day] = value.split('-');
  return `${day}-${month}-${year}`;
}

function matchesFilter(setting: ApplicationSetting, filter: Filter) {
  if (!filter.text) return true;
  if (filter.field === 'keyValue' && setting.encrypted) return false;
  const value = setting[filter.field];
  if (!value) return false;
  const matches = (text: string) => filter.mode === 'Full Text' ? text.toLowerCase() === filter.text : text.toLowerCase().includes(filter.text);
  if (filter.field !== 'createdDate' && filter.field !== 'updatedDate') return matches(value);
  const dateSearch = filter.text.replace(/[/.]/g, '-');
  return [displayDate(value), value].some(date => filter.mode === 'Full Text' ? date === dateSearch : date.includes(dateSearch))
    || matches(writtenDateFormat.format(new Date(`${value}T00:00:00Z`)));
}

function sortSettings(a: ApplicationSetting, b: ApplicationSetting, sort: SortOrder) {
  const valueA = a[sort.field] ?? '';
  const valueB = b[sort.field] ?? '';
  const order = comparer.compare(valueA, valueB);
  return (sort.direction === 'ascending' ? order : -order) || comparer.compare(a.keyName, b.keyName);
}

function subscribeToHash(listener: () => void) {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

function entryQuery() {
  return window.location.hash.split('?')[1] ?? '';
}

function SettingEntry({ setting }: { setting?: ApplicationSetting }) {
  const { saveApplicationSetting, toast } = useStore();
  const keyField = useRef<HTMLInputElement>(null);
  const encryptId = useId();
  const [draft, setDraft] = useState<ApplicationSettingDraft>(() => setting ? {
    keyName: setting.keyName, keyValue: setting.keyValue, encrypted: setting.encrypted,
  } : emptyDraft);
  const [error, setError] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const addAnother = submitter instanceof HTMLButtonElement && submitter.value === 'add-another';
    const failure = saveApplicationSetting(draft, setting?.keyName);
    if (failure) {
      setError(failure);
      return;
    }
    toast(setting ? 'Application setting updated.' : 'Application setting saved.');
    if (addAnother) {
      setDraft(emptyDraft);
      setError('');
      keyField.current?.focus();
    } else {
      window.location.hash = listing;
    }
  }

  return <section className="panel max-w-3xl" aria-label="Application setting entry">
    <form onSubmit={submit} className="grid min-w-0 gap-4 p-4 sm:p-6">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <label className="field max-w-sm">Key Name
        <Input ref={keyField} required maxLength={applicationSettingKeyLimit} readOnly={!!setting} value={draft.keyName}
          className={setting ? 'bg-background' : undefined}
          onChange={event => setDraft({ ...draft, keyName: event.currentTarget.value })} />
      </label>
      <label className="field">Key Value
        <textarea required maxLength={applicationSettingValueLimit} className="input min-h-28 resize-y"
          placeholder={setting?.encrypted ? 'Enter a replacement for the masked value' : undefined} value={draft.keyValue}
          onChange={event => setDraft({ ...draft, keyValue: event.currentTarget.value })} />
      </label>
      <div className="grid gap-1.5">
        <label htmlFor={encryptId} className="flex w-fit items-center gap-2 text-sm font-semibold text-ink">
          <Checkbox id={encryptId} checked={draft.encrypted} aria-describedby={`${encryptId}-hint`}
            onCheckedChange={value => setDraft({ ...draft, encrypted: value === true })} />Encrypt
        </label>
        <p id={`${encryptId}-hint`} className="text-xs leading-relaxed text-ink/70">
          Use fictional values. In this demo, Encrypt saves a masked placeholder and discards the entered value.
        </p>
      </div>
      {setting && <dl className="grid gap-3 rounded-lg border border-line bg-background p-3 text-sm sm:grid-cols-2">
        <div><dt className="text-xs text-ink/70">Created Date</dt><dd><time dateTime={setting.createdDate}>{displayDate(setting.createdDate)}</time></dd></div>
        <div><dt className="text-xs text-ink/70">Updated Date</dt><dd>{setting.updatedDate
          ? <time dateTime={setting.updatedDate}>{displayDate(setting.updatedDate)}</time> : 'Never updated'}</dd></div>
      </dl>}
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        <Button type="submit">{setting ? 'Update' : 'Save & View List'}</Button>
        {!setting && <Button type="submit" value="add-another" variant="outline">Save & Add Another</Button>}
        <Button asChild variant="ghost"><a href={listing}>Cancel</a></Button>
      </div>
    </form>
  </section>;
}

export function SystemAdminApplicationSettingsPage() {
  const { applicationSettings } = useStore();
  const query = new URLSearchParams(useSyncExternalStore(subscribeToHash, entryQuery));
  const entryMode = query.get('entry');
  const editing = entryMode === 'edit';
  const entry = editing || entryMode === 'add';
  const selectedKey = query.get('key');
  const setting = editing ? applicationSettings.find(item => item.keyName === selectedKey) : undefined;
  const heading = useRef<HTMLHeadingElement>(null);
  const lastView = useRef<string | null>(entryMode);
  const filterId = useId();
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterDraft, setFilterDraft] = useState(defaultFilter);
  const [filter, setFilter] = useState(defaultFilter);
  const [sort, setSort] = useState(defaultSort);
  const rows = applicationSettings.filter(item => matchesFilter(item, filter)).sort((a, b) => sortSettings(a, b, sort));
  const paging = usePagination(rows, JSON.stringify([filter, sort]), 10);

  useEffect(() => {
    if (lastView.current !== entryMode) heading.current?.focus();
    lastView.current = entryMode;
  }, [entryMode]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilter({ ...filterDraft, text: filterDraft.text.trim().toLowerCase() });
    paging.setPage(1);
  }

  function clear() {
    const cleared = { ...filterDraft, text: '' };
    setFilterDraft(cleared);
    setFilter(cleared);
    paging.setPage(1);
  }

  function orderBy(field: Field) {
    setSort({ field, direction: sort.field === field && sort.direction === 'ascending' ? 'descending' : 'ascending' });
  }

  return <>
    <div className="page-heading flex-wrap">
      <h1 ref={heading} tabIndex={-1} className="page-title">{entry ? 'Application Setting Entry' : 'Application Setting Listing'}</h1>
      {!entry && <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" aria-controls={filterId} aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>
          Filter <ChevronDown size={16} className={filterOpen ? 'rotate-180' : undefined} aria-hidden="true" />
        </Button>
        <Button asChild><a href={`${listing}?entry=add`}><Plus size={16} aria-hidden="true" />Add</a></Button>
      </div>}
    </div>
    {entry ? (editing && !setting ? <section className="panel p-4" aria-label="Application setting unavailable">
      <EmptyState title="Application setting unavailable" description="Choose a setting from the list." />
      <Button asChild variant="outline"><a href={listing}>View List</a></Button>
    </section> : <SettingEntry key={setting?.keyName ?? 'new'} setting={setting} />) :
      <section className="panel min-w-0" aria-label="Application setting listing">
        <div id={filterId} hidden={!filterOpen}>
          <form onSubmit={search} className="grid gap-3 border-b border-line p-4 sm:px-5">
            <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
              <legend className="sr-only">Search match</legend>
              {(['Full Text', 'Contains'] as const).map(mode => <label key={mode} className="flex items-center gap-2 text-sm font-semibold text-ink">
                <input type="radio" name={`application-setting-match-${filterId}`} className="size-4 shrink-0 accent-brand focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                  checked={filterDraft.mode === mode} onChange={() => setFilterDraft({ ...filterDraft, mode })} />{mode}
              </label>)}
            </fieldset>
            <div className="flex flex-wrap items-end gap-3">
              <SearchableComboboxField id={`${filterId}-field`} label="Search field" options={searchFields} value={filterDraft.field}
                className="w-full sm:w-44" onValueChange={field => {
                  if (searchFields.some(option => option.value === field)) setFilterDraft({ ...filterDraft, field: field as Field });
                }} />
              <label className="field min-w-0 flex-1 basis-full sm:max-w-sm sm:basis-48">Search text
                <Input type="search" maxLength={applicationSettingValueLimit} value={filterDraft.text}
                  onChange={event => setFilterDraft({ ...filterDraft, text: event.currentTarget.value })} />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button type="submit"><Search size={15} aria-hidden="true" />Search</Button>
                <Button type="button" variant="outline" onClick={clear}>Clear</Button>
              </div>
            </div>
          </form>
        </div>
        <div className="table-wrap" role="region" aria-label="Application settings table" tabIndex={0}>
          <table className="data-table min-w-[38rem] table-fixed" aria-label="Application settings">
            <thead><tr>{searchFields.map(({ value, label }) => {
              const direction = sort.field === value ? sort.direction : undefined;
              const Icon = direction === 'ascending' ? ArrowUp : direction === 'descending' ? ArrowDown : ArrowUpDown;
              return <th key={value} scope="col" aria-sort={direction} className={value === 'keyName' ? 'w-[28%]' : value === 'keyValue' ? 'w-[38%]' : 'w-[17%]'}>
                <button type="button" className="inline-flex items-center gap-2 rounded text-left hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                  onClick={() => orderBy(value)}>{label}<Icon size={13} className={direction ? 'shrink-0 text-brand' : 'shrink-0 text-ink/40'} aria-hidden="true" /></button>
              </th>;
            })}</tr></thead>
            <tbody>{paging.items.map(item => <tr key={item.keyName}>
              <td className="align-top"><a href={`${listing}?${new URLSearchParams({ entry: 'edit', key: item.keyName })}`}
                className="rounded-sm font-semibold text-brand hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand [overflow-wrap:anywhere]">{item.keyName}</a></td>
              <td className="whitespace-pre-wrap align-top [overflow-wrap:anywhere]">{item.encrypted ? <Badge tone="gray">Masked</Badge> : item.keyValue}</td>
              <td className="whitespace-nowrap align-top tabular-nums"><time dateTime={item.createdDate}>{displayDate(item.createdDate)}</time></td>
              <td className="whitespace-nowrap align-top tabular-nums">{item.updatedDate ? <time dateTime={item.updatedDate}>{displayDate(item.updatedDate)}</time> : 'Never updated'}</td>
            </tr>)}</tbody>
          </table>
        </div>
        {!rows.length && <EmptyState title="No application settings found" description="Clear or change the filter to see more settings." />}
        <Pagination {...paging} numbered />
      </section>}
  </>;
}
