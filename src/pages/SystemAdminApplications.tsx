import { useId, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Plus, Search } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Button, EmptyState } from '../components/ui';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { destinations } from '../navigation';
import { useStore } from '../store';
import { listSystemApplications } from '../systemAdminSite';
import { ProfileRemoveDialog } from './EmployeeProfileEditor';

const customPath = 'custom';
const routeOptions = [
  { value: customPath, label: 'Custom route or URL' },
  ...destinations.map(({ label, path }) => ({ value: path, label: `${label} · #/${path}` })),
];
const fields = [
  { value: 'name', label: 'Application name' },
  { value: 'path', label: 'Program path' },
  { value: 'createdAt', label: 'Created date' },
  { value: 'updatedAt', label: 'Updated date' },
] as const;
type Application = ReturnType<typeof listSystemApplications>[number];
type Column = typeof fields[number]['value'];
type Filter = { field: Column; mode: 'Full Text' | 'Contains'; query: string };
const defaultFilter: Filter = { field: 'name', mode: 'Full Text', query: '' };
const nameCollator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
const applicationDate = new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Yangon' });

function formatDate(value?: string) {
  return value ? applicationDate.format(new Date(value)).replaceAll('/', '-') : '';
}

function showPath(path: string) {
  return /^https?:\/\//u.test(path) ? path : `#/${path}`;
}

function applicationMatches(item: Application, filter: Filter) {
  if (!filter.query) return true;
  const value = item[filter.field] ?? '';
  const date = filter.field === 'createdAt' || filter.field === 'updatedAt' ? formatDate(value) : undefined;
  const values = date !== undefined ? [date, date.split('-').reverse().join('-')]
    : filter.field === 'path' ? [value, showPath(value)] : [value];
  return values.some(candidate => filter.mode === 'Full Text' ? candidate.toLowerCase() === filter.query : candidate.toLowerCase().includes(filter.query));
}

function ApplicationEntry({ application, close }: { application?: Application; close: () => void }) {
  const { saveSystemApplication, toast } = useStore();
  const [name, setName] = useState(application?.name ?? '');
  const [path, setPath] = useState(application?.path ?? '');
  const [route, setRoute] = useState(routeOptions.find(option => option.value === application?.path)?.value ?? customPath);
  const [error, setError] = useState('');

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const addAnother = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'another';
    const message = saveSystemApplication({ name, path: route === customPath ? path : route }, application?.id);
    if (message) return setError(message);
    toast(application ? 'Application updated.' : 'Application saved.');
    if (!addAnother) return close();
    setName('');
    setPath('');
    setRoute(customPath);
    setError('');
    event.currentTarget.querySelector('input')?.focus();
  }

  return <>
    <div className="page-heading"><h1 className="page-title">Programs Entry</h1></div>
    <section className="panel max-w-3xl p-4 sm:p-6" aria-label="Application entry">
      <form className="grid gap-4" onSubmit={save}>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <label className="field max-w-sm">Program name
          <Input required maxLength={100} value={name} onChange={event => setName(event.currentTarget.value)} />
        </label>
        <SearchableComboboxField id="system-application-path" label="Program path" options={routeOptions} value={route}
          onValueChange={setRoute} required />
        {route === customPath && <div className="field">
          <label htmlFor="system-application-custom-path">Custom path</label>
          <Input id="system-application-custom-path" required maxLength={1000} value={path} placeholder="e.g. #/training-calendar"
            aria-describedby="system-application-custom-path-hint" onChange={event => setPath(event.currentTarget.value)} />
          <p id="system-application-custom-path-hint" className="text-xs font-normal text-ink/70">A custom workspace path opens a demo placeholder until a page exists for it.</p>
        </div>}
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <Button type="submit">{application ? 'Update' : 'Save & View List'}</Button>
          {!application && <Button type="submit" value="another" variant="outline">Save & Add Another</Button>}
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
        </div>
      </form>
    </section>
  </>;
}

export function SystemAdminApplicationPage() {
  const { systemAdminSite, removeSystemApplications, toast } = useStore();
  const [editing, setEditing] = useState<Application | 'new' | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [removing, setRemoving] = useState<Application[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [draft, setDraft] = useState(defaultFilter);
  const [filter, setFilter] = useState(defaultFilter);
  const [sort, setSort] = useState<{ field: Column; direction: 'ascending' | 'descending' }>({ field: 'name', direction: 'ascending' });
  const filterId = useId();
  const allApplications = listSystemApplications(destinations, systemAdminSite);
  const entries = allApplications.filter(item => applicationMatches(item, filter));
  entries.sort((a, b) => (sort.direction === 'ascending' ? 1 : -1) * nameCollator.compare(a[sort.field] ?? '', b[sort.field] ?? ''));
  const paging = usePagination(entries, JSON.stringify([filter, sort]), 10);

  if (editing) return <ApplicationEntry key={editing === 'new' ? 'new' : editing.id}
    application={editing === 'new' ? undefined : editing} close={() => setEditing(null)} />;

  return <>
    <div className="page-heading flex-wrap">
      <h1 className="page-title">Application Listing</h1>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" aria-controls={filterId} aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>
          Filter <ChevronDown size={16} aria-hidden="true" />
        </Button>
        <Button type="button" onClick={() => setEditing('new')}><Plus size={16} aria-hidden="true" />Add application</Button>
        <Button type="button" variant="outline" disabled={!selected.length}
          onClick={() => setRemoving(allApplications.filter(item => selected.includes(item.id)))}>Delete selected</Button>
      </div>
    </div>
    <section className="panel min-w-0" aria-label="Applications">
      <div id={filterId} hidden={!filterOpen}>
        <form className="grid gap-3 border-b border-line p-4" onSubmit={event => {
          event.preventDefault();
          setFilter({ ...draft, query: draft.query.trim().toLowerCase() });
          paging.setPage(1);
        }}>
          <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
            <legend className="sr-only">Search match</legend>
            {(['Full Text', 'Contains'] as const).map(mode => <label key={mode} className="flex items-center gap-2 text-sm font-semibold">
              <input type="radio" name="site-application-filter-match" className="size-4 accent-brand" checked={draft.mode === mode}
                onChange={() => setDraft({ ...draft, mode })} />{mode}
            </label>)}
          </fieldset>
          <div className="flex flex-wrap items-end gap-3">
            <SearchableComboboxField id="site-application-filter-field" label="Search field" options={fields} value={draft.field}
              className="w-full sm:w-44" onValueChange={value => {
                const field = fields.find(item => item.value === value);
                if (field) setDraft({ ...draft, field: field.value });
              }} />
            <label className="field min-w-0 flex-1 basis-full sm:max-w-sm sm:basis-48">Search applications
              <Input type="search" value={draft.query} onChange={event => setDraft({ ...draft, query: event.currentTarget.value })} />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="submit"><Search size={15} aria-hidden="true" />Search</Button>
              <Button type="button" variant="outline" onClick={() => {
                const cleared = { ...draft, query: '' };
                setDraft(cleared);
                setFilter(cleared);
                paging.setPage(1);
              }}>Clear</Button>
            </div>
          </div>
        </form>
      </div>
      <div className="table-wrap" role="region" aria-label="Application table" tabIndex={0}>
        <table className="data-table min-w-[47rem]" aria-label="Applications">
          <thead><tr><th scope="col" className="w-12"><span className="sr-only">Select application</span></th>{fields.map(({ value, label }) => {
            const direction = value === sort.field ? sort.direction : undefined;
            const Icon = direction === 'ascending' ? ArrowUp : direction === 'descending' ? ArrowDown : ArrowUpDown;
            return <th key={value} scope="col" aria-sort={direction}>
              <button type="button" className="inline-flex items-center gap-2 text-left hover:text-brand"
                onClick={() => setSort({ field: value, direction: direction === 'ascending' ? 'descending' : 'ascending' })}>
                {label}<Icon size={13} aria-hidden="true" />
              </button>
            </th>;
          })}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{paging.items.map(item => <tr key={item.id}>
            <td>{!item.builtIn && <Checkbox aria-label={`Select application: ${item.name}`} checked={selected.includes(item.id)}
              onCheckedChange={checked => setSelected(current => checked === true ? [...current, item.id] : current.filter(id => id !== item.id))} />}</td>
            <td className="font-semibold">{item.name}</td>
            <td className="max-w-72 font-mono text-xs [overflow-wrap:anywhere]">{showPath(item.path)}</td>
            <td className="whitespace-nowrap tabular-nums">{formatDate(item.createdAt) || 'Not recorded'}</td>
            <td className="whitespace-nowrap tabular-nums">{formatDate(item.updatedAt) || 'Never updated'}</td>
            <td>{!item.builtIn && <div className="flex justify-end">
              <Button type="button" size="sm" variant="outline" aria-label={`Edit application: ${item.name}`} onClick={() => setEditing(item)}>Edit</Button>
            </div>}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {!entries.length && <EmptyState title="No applications found" description="Clear or change the filter to see more applications." />}
      <Pagination {...paging} numbered />
    </section>
    {removing.length > 0 && <ProfileRemoveDialog open onOpenChange={open => { if (!open) setRemoving([]); }} title="Delete applications"
      description={`Delete ${removing.map(item => item.name).join(', ')} from the application listing?`} removeLabel="Delete applications" onRemove={() => {
        const result = removeSystemApplications(removing.map(item => item.id));
        if (!result) {
          setSelected([]);
          toast('Applications deleted.');
        }
        return result;
      }} />}
  </>;
}
