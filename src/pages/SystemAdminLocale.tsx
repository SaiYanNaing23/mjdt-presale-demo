import { useId, useState, type FormEvent } from 'react';
import { Plus, Search } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Badge, Button, EmptyState, Modal } from '../components/ui';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { DEMO_DATE } from '../data';
import {
  isBuiltInCulture, isSystemAdminResourceKey, systemAdminCulture, systemAdminResources, systemAdminText,
  type SystemAdminCulture, type SystemAdminResourceKey,
} from '../systemAdminLocale';
import { useStore } from '../store';
import { ProfileEditor, ProfileFields, ProfileRemoveDialog, type ProfileFormField } from './EmployeeProfileEditor';

const cultureFields: readonly ProfileFormField[] = [
  { name: 'code', label: 'Culture code', required: true, maxLength: 80 },
  { name: 'description', label: 'Culture description', required: true, maxLength: 100 },
];
const resourceKinds = [
  { value: 'all', label: 'All resource types' },
  { value: 'text', label: 'Localized text' },
  { value: 'error', label: 'Error message' },
];
const resourceKeys = Object.keys(systemAdminResources).filter(isSystemAdminResourceKey);
const formatOptions = { dateStyle: 'medium', timeZone: 'Asia/Yangon' } as const;
const cultureOptions = (items: readonly SystemAdminCulture[]) =>
  items.map(item => ({ value: item.id, label: `${item.description} (${item.code})` }));

export function SystemAdminCulturePage() {
  const { systemAdminLocale: locale, saveSystemAdminCulture, removeSystemAdminCulture, toast } = useStore();
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<{ culture?: SystemAdminCulture } | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<SystemAdminCulture | null>(null);
  const query = search.trim().toLowerCase();
  const rows = locale.cultures.filter(item => `${item.code} ${item.description}`.toLowerCase().includes(query));
  const paging = usePagination(rows, query);
  const format = new Intl.DateTimeFormat(systemAdminCulture(locale).code, formatOptions);
  const timestamp = (date?: string) => date ? format.format(new Date(date)) : 'Not recorded';

  return <>
    <div className="page-heading">
      <h1 className="page-title">{systemAdminText(locale, 'culture')}</h1>
      <Button type="button" onClick={() => setEditor({})}><Plus size={16} aria-hidden="true" />Add culture</Button>
    </div>
    <section className="panel" aria-label="Culture register">
      <div className="toolbar">
        <label className="register-search"><Search size={16} aria-hidden="true" />
          <input type="search" className="input" aria-label="Search cultures" placeholder="Search cultures…"
            value={search} onChange={event => setSearch(event.target.value)} />
        </label>
      </div>
      {rows.length ? <div className="table-wrap" role="region" aria-label="Culture table" tabIndex={0}>
        <table className="data-table">
          <thead><tr>
            {['Culture code', 'Culture description', 'Created date', 'Updated date', 'Actions'].map(name => <th key={name} scope="col">{name}</th>)}
          </tr></thead>
          <tbody>{paging.items.map(culture => <tr key={culture.id}>
            <td className="font-bold">{culture.code}</td>
            <td><span className="mr-2">{culture.description}</span>
              {culture.id === locale.activeCultureId && <Badge>Active language</Badge>}
            </td>
            <td>{timestamp(culture.createdAt)}</td><td>{timestamp(culture.updatedAt)}</td>
            <td><div className="flex gap-4">
              <button type="button" className="text-button" aria-label={`Edit culture ${culture.code}`}
                onClick={() => setEditor({ culture })}>Edit</button>
              {!isBuiltInCulture(culture.id) && <button type="button" className="text-button text-red-700"
                aria-label={`Delete culture ${culture.code}`} onClick={() => setPendingRemoval(culture)}>Delete</button>}
            </div></td>
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState title="No cultures found" description="Try another code or description." />}
      <Pagination {...paging} />
    </section>
    <ProfileEditor open={Boolean(editor)} onOpenChange={open => { if (!open) setEditor(null); }}
      title={editor?.culture ? 'Edit culture' : 'Add culture'} description="Use a culture code supported by this browser."
      fields={cultureFields} values={editor?.culture ?? {}} saveLabel="Save culture" onSave={({ code, description }) => {
        const failure = saveSystemAdminCulture({ code, description }, editor?.culture?.id);
        if (!failure) { setSearch(description); toast('Culture saved.'); }
        return failure;
      }} />
    <ProfileRemoveDialog open={Boolean(pendingRemoval)} onOpenChange={open => { if (!open) setPendingRemoval(null); }}
      title="Delete culture" description={`Delete ${pendingRemoval?.description ?? 'this culture'} and its saved resource text?`}
      removeLabel="Delete culture" onRemove={() => {
        if (!pendingRemoval) return systemAdminText(locale, 'missingCulture');
        const failure = removeSystemAdminCulture(pendingRemoval.id);
        if (!failure) toast('Culture deleted.');
        return failure;
      }} />
  </>;
}

export function SystemAdminLanguagePage() {
  const { systemAdminLocale: locale, saveSystemAdminLanguage, toast } = useStore();
  const id = useId();
  const [choice, setChoice] = useState(locale.activeCultureId);
  const [error, setError] = useState('');
  const culture = systemAdminCulture(locale, choice);
  const selectedCultureId = culture.id;
  const datePreview = new Intl.DateTimeFormat(culture.code, formatOptions).format(new Date(`${DEMO_DATE}T12:00:00Z`));
  const numberPreview = new Intl.NumberFormat(culture.code).format(1234567.89);
  const dirty = selectedCultureId !== locale.activeCultureId;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const failure = saveSystemAdminLanguage(selectedCultureId);
    if (failure) setError(failure);
    else toast('Language saved.');
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{systemAdminText(locale, 'language')}</h1></div>
    <form className="panel max-w-3xl" aria-label="Language preferences" onSubmit={submit}>
      <div className="space-y-4 p-4 sm:p-6">
        <SearchableComboboxField id={id} label="Display language" options={cultureOptions(locale.cultures)}
          value={selectedCultureId} onValueChange={value => { setChoice(value || locale.activeCultureId); setError(''); }}
          className="max-w-sm" />
        <p className="text-sm text-muted">The selected culture sets System Admin label overrides and formatting previews.</p>
        <h2 className="panel-title">Preview</h2>
        <ProfileFields fields={{
          Date: datePreview,
          Number: numberPreview,
          'System Admin label': systemAdminText(locale, 'systemAdmin', selectedCultureId),
        }} />
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>
      <div className="flex justify-end gap-3 border-t border-line px-4 py-4">
        <Button type="button" variant="outline" disabled={!dirty} onClick={() => { setChoice(locale.activeCultureId); setError(''); }}>Cancel</Button>
        <Button type="submit" disabled={!dirty}>Save language</Button>
      </div>
    </form>
  </>;
}

export function SystemAdminResourceTextPage() {
  const { systemAdminLocale: locale, saveSystemAdminResource, toast } = useStore();
  const id = useId();
  const [selection, setSelection] = useState(locale.activeCultureId);
  const [kind, setKind] = useState('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<SystemAdminResourceKey | null>(null);
  const [error, setError] = useState('');
  const culture = systemAdminCulture(locale, selection);
  const query = search.trim().toLowerCase();
  const rows = resourceKeys.filter(key => kind === 'all' || systemAdminResources[key].kind === kind)
    .filter(key => `${key} ${systemAdminResources[key].english} ${systemAdminText(locale, key, culture.id)}`.toLowerCase().includes(query));
  const paging = usePagination(rows, JSON.stringify([culture.id, kind, query]));
  const editingOverride = locale.resources.some(record => record.cultureId === culture.id && record.key === editing);

  function save(value: string | null) {
    if (!editing) return;
    const failure = saveSystemAdminResource(culture.id, editing, value);
    if (failure) setError(failure);
    else { setEditing(null); toast('Resource text saved.'); }
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{systemAdminText(locale, 'resourceTextEditor')}</h1></div>
    <section className="panel" aria-label="System Admin resource text">
      <div className="toolbar flex-wrap items-end">
        <SearchableComboboxField id={`${id}-culture`} label="Culture code" options={cultureOptions(locale.cultures)}
          value={culture.id} onValueChange={value => setSelection(value || locale.activeCultureId)} className="w-full sm:max-w-xs" />
        <SearchableComboboxField id={`${id}-kind`} label="Resource type" options={resourceKinds}
          value={kind} onValueChange={value => setKind(value || 'all')} className="w-full sm:max-w-52" />
        <label className="register-search"><Search size={16} aria-hidden="true" />
          <input type="search" className="input" aria-label="Search resource text" placeholder="Search key or value…"
            value={search} onChange={event => setSearch(event.target.value)} />
        </label>
      </div>
      {rows.length ? <div className="table-wrap" role="region" aria-label="Resource text table" tabIndex={0}>
        <table className="data-table">
          <thead><tr>{['Key', 'Type', 'English default', 'Value', 'Actions'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{paging.items.map(key => <tr key={key}>
            <td className="font-mono">{key}</td>
            <td>{systemAdminResources[key].kind === 'text' ? 'Localized text' : 'Error message'}</td>
            <td><span className="block min-w-24 max-w-xs whitespace-normal break-words">{systemAdminResources[key].english}</span></td>
            <td><span className="block min-w-24 max-w-xs whitespace-normal break-words">{systemAdminText(locale, key, culture.id)}</span></td>
            <td><button type="button" className="text-button" aria-label={`Edit resource ${key}`}
              onClick={() => { setError(''); setEditing(key); }}>Edit</button></td>
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState title="No matching resources" description="Choose another resource type or search term." />}
      <Pagination {...paging} />
    </section>
    <Modal open={Boolean(editing)} onOpenChange={open => { if (!open) setEditing(null); }} title="Edit resource text"
      description="Customize a supported System Admin label or error message for this culture.">
      {editing && <form className="modal-form" onChange={() => setError('')} onSubmit={event => {
        event.preventDefault();
        save(String(new FormData(event.currentTarget).get('value') ?? ''));
      }}>
        <ProfileFields fields={{ Key: editing, Culture: culture.code, 'English default': systemAdminResources[editing].english }} />
        <label className="field">Value
          <Input name="value" defaultValue={systemAdminText(locale, editing, culture.id)} maxLength={160} required autoFocus />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="modal-actions flex-wrap">
          {editingOverride && <Button type="button" variant="ghost" onClick={() => save(null)}>Restore English default</Button>}
          <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
          <Button type="submit">Save resource text</Button>
        </div>
      </form>}
    </Modal>
  </>;
}
