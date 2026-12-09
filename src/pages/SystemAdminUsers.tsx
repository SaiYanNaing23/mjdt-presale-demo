import { useId, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, EllipsisVertical, Plus, Search, SlidersHorizontal, Trash2 } from 'lucide-react';
import { WORKSPACE_ADMIN_ID, type UserAccount } from '../accessControl';
import { Pagination, usePagination } from '../components/pagination';
import { Badge, EmptyState } from '../components/ui';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { useStore } from '../store';
import { ProfileRemoveDialog } from './EmployeeProfileEditor';
import { accountAccessLabel, UserAccountEditor, type UserAccountEditorMode } from './UserAccountEditor';
import { UserAccountEntry } from './UserAccountEntry';

const fields = [
  { value: 'username', label: 'Username' },
  { value: 'email', label: 'Email' },
  { value: 'roles', label: 'Role' },
  { value: 'department', label: 'Department' },
  { value: 'createdAt', label: 'Created date' },
  { value: 'updatedAt', label: 'Updated date' },
] as const;
const sortableColumns = [
  { key: 'username', title: 'Username' }, { key: 'name', title: 'Staff name' }, { key: 'email', title: 'Email' },
  { key: 'createdAt', title: 'Created date' }, { key: 'updatedAt', title: 'Updated date' },
] as const;
type FilterField = typeof fields[number]['value'];
type SortField = typeof sortableColumns[number]['key'];
type Filter = { field: FilterField; mode: 'exact' | 'contains'; value: string };
type UserAction = { kind: 'add' } | { kind: 'remove' } | { kind: UserAccountEditorMode; id: string };
const initialFilter: Filter = { field: 'username', mode: 'exact', value: '' };
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Yangon' });
const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

function dateLabel(value?: string) {
  return value ? dayFormat.format(new Date(value)).replaceAll('/', '-') : '';
}

function matches(value: string, filter: Filter) {
  const search = filter.value.toLowerCase().trim();
  const text = value.toLowerCase();
  return filter.mode === 'contains' ? text.includes(search) : text === search;
}

function matchesFilter(account: UserAccount, filter: Filter, roleNames: readonly string[], department: string) {
  if (!filter.value.trim()) return true;
  if (filter.field === 'roles') return roleNames.some(role => matches(role, filter));
  if (filter.field === 'department') return matches(department, filter);
  if (filter.field === 'createdAt' || filter.field === 'updatedAt') {
    const timestamp = account[filter.field];
    return Boolean(timestamp && (matches(dateLabel(timestamp), filter) || matches(timestamp.slice(0, 10), filter)));
  }
  return matches(account[filter.field], filter);
}

function UserFilter({ id, draft, setDraft, apply, clear }: {
  id: string; draft: Filter; setDraft: (draft: Filter) => void; apply: () => void; clear: () => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    apply();
  }

  return <form id={id} onSubmit={submit} aria-label="User filters" className="space-y-3 border-t border-line px-4 py-3">
    <fieldset className="flex flex-wrap gap-4 text-sm text-ink">
      <legend className="sr-only">Match</legend>
      <label className="flex items-center gap-2"><input type="radio" name="user-search-mode" className="accent-brand"
        checked={draft.mode === 'exact'} onChange={() => setDraft({ ...draft, mode: 'exact' })} /> Full Text</label>
      <label className="flex items-center gap-2"><input type="radio" name="user-search-mode" className="accent-brand"
        checked={draft.mode === 'contains'} onChange={() => setDraft({ ...draft, mode: 'contains' })} /> Contains</label>
    </fieldset>
    <div className="flex flex-wrap items-end gap-2">
      <SearchableComboboxField id={`${id}-field`} label="Search field" className="w-full sm:w-44" options={fields} value={draft.field}
        onValueChange={value => {
          const field = fields.find(item => item.value === value)?.value;
          if (field) setDraft({ ...draft, field });
        }} />
      <label className="field min-w-36 grow sm:max-w-sm">Filter value
        <Input value={draft.value} onChange={event => setDraft({ ...draft, value: event.currentTarget.value })} className="bg-surface" />
      </label>
      <Button type="submit">Search</Button>
      <Button type="button" variant="outline" onClick={clear}>Clear filter</Button>
    </div>
  </form>;
}

export function SystemAdminUsersPage() {
  const { accessRoles, employees, userAccounts, canEditUserAccount, canRemoveUserAccount, isWorkspaceAdmin, removeUserAccounts, toast } = useStore();
  const [query, setQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [draft, setDraft] = useState(initialFilter);
  const [filter, setFilter] = useState(initialFilter);
  const [sort, setSort] = useState<{ field: SortField; direction: 'ascending' | 'descending' }>();
  const [action, setAction] = useState<UserAction>();
  const [checked, setChecked] = useState<string[]>([]);
  const filterId = useId();
  const search = query.trim().toLowerCase();
  const roleById = new Map(accessRoles.map(role => [role.id, role]));
  const employeeById = new Map(employees.map(employee => [employee.id, employee]));
  const accounts = userAccounts.filter(account => {
    const employee = account.employeeId ? employeeById.get(account.employeeId) : undefined;
    const roleNames = account.roleIds.flatMap(id => roleById.get(id)?.name ?? []);
    const searchValues = [account.name, account.username, account.email, account.employeeId ?? '', employee?.name ?? '', ...roleNames];
    return searchValues.some(value => value.toLowerCase().includes(search))
      && matchesFilter(account, filter, roleNames, employee?.department ?? '');
  });
  if (sort) accounts.sort((first, second) => {
    const order = collator.compare(first[sort.field] ?? '', second[sort.field] ?? '');
    return sort.direction === 'ascending' ? order : -order;
  });
  const paging = usePagination(accounts, JSON.stringify([search, filter, sort]), 10);
  const editing = action && 'id' in action ? userAccounts.find(account => account.id === action.id && canEditUserAccount(account.id)) : undefined;
  const selection = checked.filter(canRemoveUserAccount);
  const visibleSelectable = paging.items.filter(account => canRemoveUserAccount(account.id)).map(account => account.id);
  const allVisibleSelected = visibleSelectable.length > 0 && visibleSelectable.every(id => checked.includes(id));
  const someVisibleSelected = visibleSelectable.some(id => checked.includes(id));

  function selectVisible(selected: boolean) {
    setChecked(previous => selected ? [...new Set([...previous, ...visibleSelectable])] : previous.filter(id => !visibleSelectable.includes(id)));
  }

  function removeSelected() {
    const result = removeUserAccounts(selection);
    if (result) return result;
    setChecked([]);
    toast(selection.length === 1 ? 'User removed.' : 'Users removed.');
    return null;
  }

  return <>
    <section className="panel min-w-0" aria-label="User listing">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
        <h2 className="panel-title">User Listing</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" aria-expanded={showFilters} aria-controls={filterId}
            onClick={() => setShowFilters(value => !value)}><SlidersHorizontal size={16} aria-hidden="true" /> Filter</Button>
          {isWorkspaceAdmin && <Button type="button" onClick={() => setAction({ kind: 'add' })}>
            <Plus size={16} aria-hidden="true" /> Add user</Button>}
        </div>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="relative w-full max-w-sm">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <Input type="search" aria-label="Search users" placeholder="Name, username, or staff ID"
            value={query} onChange={event => { setQuery(event.currentTarget.value); setChecked([]); }} className="bg-surface pl-9" />
        </div>
        {selection.length > 0 && <Button type="button" variant="outline" onClick={() => setAction({ kind: 'remove' })}>
          <Trash2 size={16} aria-hidden="true" /> Delete selected users ({selection.length})</Button>}
      </div>
      <div hidden={!showFilters}>
        <UserFilter id={filterId} draft={draft} setDraft={setDraft} apply={() => { setFilter(draft); setChecked([]); }}
          clear={() => { setDraft(initialFilter); setFilter(initialFilter); setChecked([]); }} />
      </div>
      <div className="table-wrap min-w-0 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
        role="region" aria-label="User account table" tabIndex={0}>
        <table className="data-table min-w-[70rem]" aria-label="User accounts">
          <thead><tr>
            {isWorkspaceAdmin && <th scope="col" className="w-10">
              <Checkbox aria-label="Select users on this page" disabled={!visibleSelectable.length}
                checked={allVisibleSelected || (someVisibleSelected ? 'indeterminate' : false)}
                onCheckedChange={value => selectVisible(value === true)} />
            </th>}
            {sortableColumns.map(column => {
              const direction = sort?.field === column.key ? sort.direction : undefined;
              const Icon = direction === 'ascending' ? ArrowUp : direction === 'descending' ? ArrowDown : ArrowUpDown;
              return <th key={column.key} scope="col" aria-sort={direction}>
                <button type="button" className="inline-flex items-center gap-1.5 whitespace-nowrap hover:text-brand"
                  onClick={() => setSort({ field: column.key, direction: direction === 'ascending' ? 'descending' : 'ascending' })}>
                  {column.title}<Icon size={13} aria-hidden="true" />
                </button>
              </th>;
            })}
            <th scope="col">Role</th><th scope="col">Account</th><th scope="col" className="text-right">Actions</th>
          </tr></thead>
          <tbody>{paging.items.map(account => {
            const roleNames = account.roleIds.flatMap(id => roleById.get(id)?.name ?? []);
            const employee = account.employeeId ? employeeById.get(account.employeeId) : undefined;
            const editable = canEditUserAccount(account.id);
            const canAssign = isWorkspaceAdmin && account.id !== WORKSPACE_ADMIN_ID && editable;
            return <tr key={account.id}>
              {isWorkspaceAdmin && <td>{canRemoveUserAccount(account.id) && <Checkbox aria-label={`Select user: ${account.name}`}
                checked={checked.includes(account.id)} onCheckedChange={value => setChecked(previous => value === true
                  ? [...previous, account.id] : previous.filter(id => id !== account.id))} />}</td>}
              <td className="min-w-32 [overflow-wrap:anywhere]">
                <p className="font-semibold">@{account.username}</p>{account.employeeId && <p className="person-meta">{account.employeeId}</p>}
              </td>
              <td className="min-w-36 [overflow-wrap:anywhere]">{account.name}{employee?.name && employee.name !== account.name &&
                <p className="person-meta">{employee.name}</p>}</td>
              <td className="max-w-44 [overflow-wrap:anywhere]">{account.email}</td>
              <td className="whitespace-nowrap">{dateLabel(account.createdAt) || (account.hasPassword ? 'Not recorded' : 'Setup pending')}</td>
              <td className="whitespace-nowrap">{dateLabel(account.updatedAt) || 'Never updated'}</td>
              <td className="min-w-28">{roleNames.join(' · ') || 'No roles'}
                <p className="person-meta">{accountAccessLabel(account)}</p></td>
              <td className="whitespace-nowrap">{account.builtIn ? <Badge tone="gray">Built-in</Badge>
                : account.hasPassword ? <Badge tone="green">Can sign in</Badge> : <Badge tone="gray">Setup needed</Badge>}</td>
              <td>{editable && <div className="flex items-center justify-end gap-2">
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger aria-label={`Actions for ${account.name}`} openOnHover closeDelay={100}
                    render={<Button type="button" variant="ghost" size="icon" className="shrink-0 data-[popup-open]:bg-brand-light data-[popup-open]:text-brand" />}>
                    <EllipsisVertical aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {!account.hasPassword && <DropdownMenuItem onClick={() => setAction({ kind: 'activate', id: account.id })}>Activate</DropdownMenuItem>}
                    {canAssign && <>
                      <DropdownMenuItem onClick={() => setAction({ kind: 'roles', id: account.id })}>Assign role</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setAction({ kind: 'scope', id: account.id })}>Data access</DropdownMenuItem>
                    </>}
                    <DropdownMenuItem onClick={() => setAction({ kind: 'edit', id: account.id })}>Edit</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      {!paging.total && <EmptyState title="No matching user accounts" description="Try a different name or filter." />}
      <Pagination {...paging} numbered />
    </section>
    {action?.kind === 'add' && isWorkspaceAdmin && <UserAccountEntry onClose={() => setAction(undefined)} />}
    {action && 'id' in action && editing && <UserAccountEditor key={`${editing.id}:${action.kind}`} account={editing}
      mode={action.kind} onClose={() => setAction(undefined)} />}
    {action?.kind === 'remove' && <ProfileRemoveDialog open onOpenChange={open => { if (!open) setAction(undefined); }}
      title="Delete user accounts" description={`Remove sign-in for ${selection.length} selected ${selection.length === 1 ? 'user' : 'users'}?`}
      removeLabel="Delete users" onRemove={removeSelected} />}
  </>;
}
