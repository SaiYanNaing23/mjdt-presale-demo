import { useState, type FormEvent } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { ADMINISTRATOR_ROLE_ID, EMPLOYEE_ROLE_ID, modulePermissions, type AccessRole, type ProgramPermission } from '../accessControl';
import { Pagination, usePagination } from '../components/pagination';
import { Badge, EmptyState, Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { canViewWorkspaceProgram, userDetailsPath, workspaceMenuNavigation } from '../navigation';
import { useStore } from '../store';
import { systemAdminPath } from '../systemAdmin';
import { ProfileRemoveDialog } from './EmployeeProfileEditor';

const inputStyle = 'h-10 border-line bg-surface font-normal focus-visible:ring-sidebar-ring';
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Yangon' });
const dateLabel = (value: string | undefined, fallback: string) => value ? dateFormat.format(new Date(value)) : fallback;
const programActions = ['view', 'add', 'update', 'delete'] as const;
const actionLabels = { view: 'View', add: 'Add', update: 'Update', delete: 'Delete' } as const;

function RoleEditor({ role, onClose }: { role?: AccessRole; onClose: () => void }) {
  const { saveAccessRole, toast } = useStore();
  const [modules, setModules] = useState<AccessRole['modules']>(role?.modules ?? []);
  const [administrator, setAdministrator] = useState(role?.administrator ?? false);
  const [error, setError] = useState('');
  const builtIn = role?.id === EMPLOYEE_ROLE_ID;

  function toggleModule(id: AccessRole['modules'][number], allowed: boolean) {
    setModules(previous => allowed ? [...new Set([...previous, id])] : previous.filter(item => item !== id));
    setError('');
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const name = String(new FormData(form).get('name') ?? '');
    const result = saveAccessRole({ name, modules, administrator }, role?.id);
    if (result) {
      setError(result);
      return;
    }
    toast('Role saved.');
    if (submitter?.getAttribute('value') === 'add-another') {
      form.reset();
      setModules([]);
      setAdministrator(false);
      setError('');
      form.querySelector('input')?.focus();
    } else onClose();
  }

  return <Modal open onOpenChange={open => { if (!open) onClose(); }} title={role ? 'Edit role' : 'Add role'}
    description="Set the role name and its default module access.">
    <form className="space-y-4" onSubmit={save} onChange={() => setError('')}>
      <label className="field">Role name
        <Input name="name" defaultValue={role?.name} readOnly={builtIn} required maxLength={100} className={inputStyle} />
      </label>
      <fieldset className="min-w-0 rounded-lg border border-line p-3">
        <legend className="px-1 text-sm font-semibold text-ink">Modules</legend>
        <p className="mb-3 text-xs text-ink/70">Every role includes Dashboard and User details.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {modulePermissions.map(module => <label key={module.id}
            className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md bg-background px-2.5 py-1.5 text-sm text-ink">
            <Checkbox checked={modules.includes(module.id)} onCheckedChange={value => toggleModule(module.id, value === true)} />
            {module.label}
          </label>)}
        </div>
      </fieldset>
      {!builtIn && <div className="rounded-lg border border-line px-3 py-2.5">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
          <Checkbox checked={administrator} onCheckedChange={value => { setAdministrator(value === true); setError(''); }} />
          Administrator access
        </label>
        <p className="mt-1 pl-6 text-xs leading-relaxed text-ink/70">Manage user records within the assigned staff access.</p>
      </div>}
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <div className="modal-actions flex-wrap">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        {!role && <Button type="submit" value="add-another" variant="outline">Save &amp; Add Another</Button>}
        <Button type="submit">Save role</Button>
      </div>
    </form>
  </Modal>;
}

function ManagePermission({ role, onClose }: { role: AccessRole; onClose: () => void }) {
  const { systemAdminSite, saveAccessRole, toast } = useStore();
  const [search, setSearch] = useState('');
  const [rootId, setRootId] = useState('');
  const [permissions, setPermissions] = useState(role.programPermissions ?? {});
  const [error, setError] = useState('');
  const broadestRole = { ...role, modules: modulePermissions.map(item => item.id), programPermissions: undefined };
  const navigation = workspaceMenuNavigation(systemAdminSite, broadestRole, true);
  const used = new Set<string>();
  const programs = navigation.flatMap(root => [...(root.primary ? [root.primary] : []), ...root.links].flatMap(link => {
    const path = link.path.split('?')[0];
    if (link.external || link.shortcut || used.has(path) || path === 'overview' || path === userDetailsPath
      || !canViewWorkspaceProgram(path, broadestRole)) return [];
    used.add(path);
    return [{ path, label: link.label, rootId: root.id, module: root.label }];
  }));
  const modules = [...new Map(programs.map(program => [program.rootId, program.module]))]
    .map(([value, label]) => ({ value, label }));
  const query = search.trim().toLowerCase();
  const filtered = programs.filter(program => (!rootId || program.rootId === rootId)
    && [program.label, program.module, program.path].some(value => value.toLowerCase().includes(query)));
  const paging = usePagination(filtered, JSON.stringify([rootId, query]), 10);

  function flags(path: string): ProgramPermission {
    if (Object.hasOwn(permissions, path)) return permissions[path];
    const view = canViewWorkspaceProgram(path, role);
    return { view, add: false, update: view && path === systemAdminPath('users') && role.administrator, delete: false };
  }

  function change(path: string, action: keyof ProgramPermission, checked: boolean) {
    const next = action === 'view' && !checked ? { view: false, add: false, update: false, delete: false }
      : { ...flags(path), [action]: checked };
    setPermissions(previous => ({ ...previous, [path]: next }));
    setError('');
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = saveAccessRole({ name: role.name, modules: role.modules, administrator: role.administrator, programPermissions: permissions }, role.id);
    if (result) { setError(result); return; }
    toast('Program permissions saved.');
    onClose();
  }

  return <Modal open onOpenChange={open => { if (!open) onClose(); }} title="Manage Permission"
    description={`${role.name} · View controls page access. User account edits follow Update. Other action settings are recorded for the demo.`}
    className="sm:!max-w-4xl">
    <form onSubmit={save} className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="field min-w-0">Search programs
          <Input type="search" value={search} onChange={event => setSearch(event.currentTarget.value)} />
        </label>
        <SearchableComboboxField id="role-program-module" label="Filter by menu" value={rootId} onValueChange={setRootId}
          options={[{ value: '', label: 'All menus' }, ...modules]} />
      </div>
      <div className="min-w-0 rounded-lg border border-line">
        <div className="table-wrap max-h-80" role="region" aria-label="Program permission table" tabIndex={0}>
          <table className="data-table min-w-[34rem]" aria-label="Program permissions">
            <thead><tr><th scope="col">Menu program</th>
              {programActions.map(action => <th scope="col" key={action}>{actionLabels[action]}</th>)}
            </tr></thead>
            <tbody>{paging.items.map(program => {
              const current = flags(program.path);
              return <tr key={program.path}>
                <td><strong className="block font-semibold text-ink">{program.label}</strong><small className="text-xs text-ink/70">{program.module}</small></td>
                {programActions.map(action => <td key={action}>
                  <Checkbox aria-label={`${actionLabels[action]} ${program.label}`} checked={current[action]}
                    disabled={action !== 'view' && !current.view} onCheckedChange={checked => change(program.path, action, checked === true)} />
                </td>)}
              </tr>;
            })}</tbody>
          </table>
        </div>
        {!filtered.length && <EmptyState title="No matching programs" description="Search by menu name or route." />}
        <Pagination {...paging} numbered />
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="modal-actions"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit">Save permissions</Button></div>
    </form>
  </Modal>;
}

type RoleAction = { kind: 'add' } | { kind: 'edit' | 'permissions' | 'remove'; id: string };

export function RolePermissions() {
  const { accessRoles, isWorkspaceAdmin, removeAccessRole, toast } = useStore();
  const [action, setAction] = useState<RoleAction | null>(null);
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const roles = accessRoles.filter(role => role.name.toLowerCase().includes(query)).sort((a, b) => a.name.localeCompare(b.name));
  const paging = usePagination(roles, query, 10);
  const selected = action && 'id' in action ? accessRoles.find(role => role.id === action.id) : undefined;

  function remove() {
    if (!selected) return 'Role could not be found.';
    const result = removeAccessRole(selected.id);
    if (!result) toast('Role removed.');
    return result;
  }

  if (!isWorkspaceAdmin) return null;
  return <>
    <section className="panel min-w-0" aria-label="Role listing">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
        <h2 className="panel-title">Role Listing</h2>
        <Button type="button" onClick={() => setAction({ kind: 'add' })}><Plus aria-hidden="true" />Add role</Button>
      </header>
      <div className="toolbar"><label className="register-search"><Search size={16} aria-hidden="true" />
        <input className="input" type="search" aria-label="Search roles" placeholder="Role name" value={search}
          onChange={event => setSearch(event.currentTarget.value)} />
      </label></div>
      <div className="table-wrap" role="region" aria-label="Role listing table" tabIndex={0}>
        <table className="data-table min-w-[44rem]" aria-label="Workspace roles">
          <thead><tr><th scope="col">Role name</th><th scope="col">Built-in</th><th scope="col">Created date</th>
            <th scope="col">Updated date</th><th scope="col" className="text-right">Actions</th></tr></thead>
          <tbody>{paging.items.map(role => {
            const builtIn = role.id === ADMINISTRATOR_ROLE_ID || role.id === EMPLOYEE_ROLE_ID;
            const moduleLabels = modulePermissions.filter(module => role.modules.includes(module.id)).map(module => module.label);
            const moduleSummary = moduleLabels.length === modulePermissions.length ? 'All modules'
              : moduleLabels.length ? moduleLabels.join(' · ') : 'Program access';
            return <tr key={role.id}>
              <td><p className="break-words font-semibold text-ink">{role.name}</p>
                <p className="max-w-72 break-words text-xs text-ink/70">{moduleSummary}</p></td>
              <td>{builtIn ? <Badge tone="gray">Built-in</Badge> : 'Custom'}</td>
              <td className="whitespace-nowrap">{dateLabel(role.createdAt, 'Not recorded')}</td><td className="whitespace-nowrap">{dateLabel(role.updatedAt, 'Never updated')}</td>
              <td><div className="flex flex-wrap justify-end gap-2">
                {role.id !== ADMINISTRATOR_ROLE_ID && <>
                  <Button type="button" variant="outline" size="sm" aria-label={`Manage permission: ${role.name}`}
                    onClick={() => setAction({ kind: 'permissions', id: role.id })}>Manage Permission</Button>
                  <Button type="button" variant="outline" size="sm" aria-label={`Edit role: ${role.name}`}
                    onClick={() => setAction({ kind: 'edit', id: role.id })}>Edit</Button>
                </>}
                {!builtIn && <Button type="button" variant="ghost" size="icon" title={`Remove ${role.name}`}
                  aria-label={`Remove role: ${role.name}`} onClick={() => setAction({ kind: 'remove', id: role.id })}><Trash2 aria-hidden="true" /></Button>}
              </div></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      {!roles.length && <EmptyState title="No matching roles" description="Search by role name or add a role." />}
      <Pagination {...paging} numbered />
    </section>
    {(action?.kind === 'add' || (action?.kind === 'edit' && selected)) && <RoleEditor role={selected}
      key={selected?.id ?? 'new'} onClose={() => setAction(null)} />}
    {action?.kind === 'permissions' && selected && <ManagePermission role={selected} onClose={() => setAction(null)} />}
    <ProfileRemoveDialog open={action?.kind === 'remove' && !!selected} onOpenChange={open => { if (!open) setAction(null); }}
      title="Remove role" description={`Remove ${selected?.name ?? ''} from the workspace?`} removeLabel="Remove role" onRemove={remove} />
  </>;
}
