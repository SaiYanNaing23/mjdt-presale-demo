import { useState, type FormEvent } from 'react';
import { Link2, Plus, Search } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Badge, Button, EmptyState, Modal } from '../components/ui';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { destinations, siteMenuModules } from '../navigation';
import { useStore } from '../store';
import { listSystemApplications, listSystemMenuGroups, listSystemMenuLinks, listSystemMenuRoots } from '../systemAdminSite';
import { ProfileEditor, ProfileRemoveDialog, type ProfileFormField } from './EmployeeProfileEditor';

type Group = ReturnType<typeof listSystemMenuGroups>[number];
type Application = ReturnType<typeof listSystemApplications>[number];
const groupDate = new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Yangon' });
const dateLabel = (date?: string) => date ? groupDate.format(new Date(date)).replaceAll('/', '-') : '';

function ApplicationLinks({ group, applications, close }: { group: Group; applications: Application[]; close: () => void }) {
  const { systemAdminSite, saveSystemMenuGroupApplications, toast } = useStore();
  const children = systemAdminSite.menus.filter(item => item.groupId === group.id);
  const [selected, setSelected] = useState(children.filter(item => item.generated).flatMap(item => item.applicationId ? [item.applicationId] : []));
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const generated = new Set(children.filter(item => item.generated).map(item => item.id));
  const definition = siteMenuModules.find(item => item.label === group.module);
  const manual = new Set(listSystemMenuLinks(group.module, definition?.links ?? [], systemAdminSite, applications)
    .filter(item => item.groupId === group.id && !generated.has(item.id)).map(item => item.applicationId));
  const query = search.trim().toLowerCase();
  const rows = applications.filter(item => [item.name, item.path].some(value => value.toLowerCase().includes(query)));
  const paging = usePagination(rows, query, 10);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = saveSystemMenuGroupApplications(group.id, selected);
    if (result) return setError(result);
    toast('Submenu applications saved.');
    close();
  }

  return <Modal open onOpenChange={open => { if (!open) close(); }} title="Application In Menu Entry"
    description={`Choose the applications to show in ${group.name}.`} className="sm:!max-w-3xl">
    <form onSubmit={save} className="grid gap-4">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <label className="field">Search applications
        <Input type="search" value={search} onChange={event => setSearch(event.currentTarget.value)} />
      </label>
      <div className="min-w-0 rounded-lg border border-line">
        <div className="table-wrap max-h-80" role="region" aria-label="Available applications" tabIndex={0}>
          <table className="data-table min-w-[30rem]" aria-label="Available applications">
            <thead><tr><th scope="col"><span className="sr-only">Select application</span></th><th scope="col">Application name</th><th scope="col">Program path</th></tr></thead>
            <tbody>{paging.items.map(item => <tr key={item.id}>
              <td><Checkbox aria-label={`Select application: ${item.name}`} checked={manual.has(item.id) || selected.includes(item.id)} disabled={manual.has(item.id)}
                onCheckedChange={checked => setSelected(current => checked === true ? [...current, item.id] : current.filter(id => id !== item.id))} /></td>
              <td className="font-semibold">{item.name}{manual.has(item.id) && <Badge tone="gray">Linked in Menu</Badge>}</td>
              <td className="max-w-56 font-mono text-xs [overflow-wrap:anywhere]">{item.path}</td>
            </tr>)}</tbody>
          </table>
        </div>
        {!rows.length && <EmptyState title="No applications found" description="Try another name or route." />}
        <Pagination {...paging} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink/70" role="status">{selected.length} selected</p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={close}>Cancel</Button>
          <Button type="submit">Save applications</Button>
        </div>
      </div>
    </form>
  </Modal>;
}

export function SystemAdminMenuGroupingPage() {
  const { systemAdminSite, saveSystemMenuGroup, removeSystemMenuGroup, toast } = useStore();
  const [search, setSearch] = useState('');
  const [rootId, setRootId] = useState('');
  const [editing, setEditing] = useState<Group | 'new' | null>(null);
  const [removing, setRemoving] = useState<Group | null>(null);
  const [linking, setLinking] = useState<Group | null>(null);
  const applications = listSystemApplications(destinations, systemAdminSite);
  const roots = listSystemMenuRoots(siteMenuModules, systemAdminSite, applications);
  const rootNames = new Map(roots.map(item => [item.id, item.label]));
  const mainMenuOptions = roots.map(item => ({ value: item.id, label: item.label }));
  const query = search.trim().toLowerCase();
  const groups = listSystemMenuGroups(siteMenuModules, systemAdminSite).filter(group =>
    (!rootId || group.module === rootId) && [group.name, group.description, rootNames.get(group.module) ?? ''].some(item => item.toLowerCase().includes(query)))
    .sort((a, b) => Number(a.builtIn) - Number(b.builtIn));
  const paging = usePagination(groups, JSON.stringify([rootId, query]), 10);
  const existing = editing && editing !== 'new' ? editing : undefined;
  const fields: readonly ProfileFormField[] = [
    { name: 'name', label: 'Submenu name', required: true, maxLength: 100 },
    { name: 'module', label: 'Main menu', required: true, searchable: true,
      options: existing ? mainMenuOptions.filter(item => item.value === existing.module) : mainMenuOptions },
    { name: 'description', label: 'Description', maxLength: 300 },
  ];

  return <>
    <div className="page-heading flex-wrap">
      <h1 className="page-title">Menu Grouping</h1>
      <Button type="button" onClick={() => setEditing('new')}><Plus size={16} aria-hidden="true" />Add submenu</Button>
    </div>
    <section className="panel min-w-0" aria-label="Menu groupings">
      <div className="toolbar flex-wrap items-end">
        <label className="field min-w-0 flex-1 basis-full sm:max-w-sm sm:basis-48">Search submenus
          <span className="relative block"><Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <Input type="search" className="pl-9" value={search} onChange={event => setSearch(event.currentTarget.value)} />
          </span>
        </label>
        <SearchableComboboxField id="system-menu-group-filter" label="Filter by main menu" options={[{ value: '', label: 'All main menus' }, ...mainMenuOptions]}
          value={rootId} onValueChange={setRootId} className="w-full sm:w-56" />
      </div>
      <div className="table-wrap" role="region" aria-label="Submenu table" tabIndex={0}>
        <table className="data-table min-w-[49rem]" aria-label="Menu groupings">
          <thead><tr><th scope="col">Submenu name</th><th scope="col">Description</th><th scope="col">Main menu</th>
            <th scope="col">Created date</th><th scope="col">Updated date</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{paging.items.map(group => <tr key={group.id}>
            <td className="font-semibold [overflow-wrap:anywhere]">{group.name}</td><td className="max-w-64 [overflow-wrap:anywhere]">{group.description || 'No description'}</td>
            <td>{rootNames.get(group.module)}</td><td className="whitespace-nowrap">{dateLabel(group.createdAt) || 'Not recorded'}</td><td className="whitespace-nowrap">{dateLabel(group.updatedAt) || 'Never updated'}</td>
            <td><div className="flex flex-wrap justify-end gap-2">
              <Button type="button" size="sm" variant="outline" aria-label={`Group applications: ${group.name}`} onClick={() => setLinking(group)}>
                <Link2 size={14} aria-hidden="true" />Group applications
              </Button>
              {!group.builtIn && <>
                <Button type="button" size="sm" variant="outline" aria-label={`Edit submenu: ${group.name}`} onClick={() => setEditing(group)}>Edit</Button>
                <Button type="button" size="sm" variant="ghost" aria-label={`Delete submenu: ${group.name}`} onClick={() => setRemoving(group)}>Delete</Button>
              </>}
            </div></td>
          </tr>)}</tbody>
        </table>
      </div>
      {!groups.length && <EmptyState title="No submenus found" description="Change the filter or add a submenu." />}
      <Pagination {...paging} numbered />
    </section>
    {editing && <ProfileEditor open onOpenChange={open => { if (!open) setEditing(null); }}
      title={existing ? 'Edit submenu' : 'Add submenu'} description="Choose where the submenu appears in workspace navigation."
      fields={fields} values={{ name: existing?.name, module: existing?.module ?? rootId, description: existing?.description }}
      saveLabel="Save submenu" onSave={values => {
        const result = saveSystemMenuGroup({ name: values.name, module: values.module, description: values.description }, existing?.id);
        if (!result) toast('Submenu saved.');
        return result;
      }} />}
    {linking && <ApplicationLinks key={linking.id} group={linking} applications={applications} close={() => setLinking(null)} />}
    {removing && <ProfileRemoveDialog open onOpenChange={open => { if (!open) setRemoving(null); }} title="Delete submenu"
      description={`Remove ${removing.name} from ${rootNames.get(removing.module) ?? 'workspace navigation'}?`} removeLabel="Delete submenu"
      onRemove={() => {
        const result = removeSystemMenuGroup(removing.id);
        if (!result) toast('Submenu deleted.');
        return result;
      }} />}
  </>;
}
