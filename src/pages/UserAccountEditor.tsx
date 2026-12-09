import { useId, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { teamAccessKey, type DataAccessScope, type UserAccount } from '../accessControl';
import { Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { buildOrganizationChart, organizationChartRows } from '../organizationChart';
import { useStore } from '../store';
import { userExtraFields } from './UserAccountEntry';
import { UserDataAccess } from './UserDataAccess';

const detailFields = [
  { key: 'name', label: 'Full name', type: 'text', autoComplete: 'name', maxLength: 100 },
  { key: 'username', label: 'Username', type: 'text', autoComplete: 'username', maxLength: 60 },
  { key: 'email', label: 'Email', type: 'email', autoComplete: 'email', maxLength: 150 },
  { key: 'phone', label: 'Phone', type: 'tel', autoComplete: 'tel', maxLength: 40 },
  ...userExtraFields,
] as const;
const accessModes = {
  self: 'Own profile',
  all: 'All staff',
  selected: 'Selected staff',
} satisfies Record<DataAccessScope['mode'], string>;
const accessModeOptions = [
  { value: 'self', label: accessModes.self },
  { value: 'all', label: accessModes.all },
  { value: 'selected', label: accessModes.selected },
] satisfies readonly { value: DataAccessScope['mode']; label: string }[];
const grantLabels = {
  groups: 'Companies and branches',
  departments: 'Departments',
  teams: 'Teams',
  positions: 'Positions',
  employeeIds: 'Employees',
} satisfies Record<Exclude<keyof DataAccessScope, 'mode' | 'sections'>, string>;
const inputStyle = 'h-10 border-line bg-surface font-normal focus-visible:ring-sidebar-ring';

type GrantKey = keyof typeof grantLabels;
type EditableAccess = Omit<DataAccessScope, 'mode' | 'groups'> & { mode: DataAccessScope['mode'] | ''; groups: string[] };
type ChoiceOption = { value: string; label: string };
type PickerName = GrantKey | 'role' | 'scope';
export type UserAccountEditorMode = 'edit' | 'activate' | 'roles' | 'scope';
const accountDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'Asia/Yangon' });

export function accountAccessLabel(account: UserAccount) {
  return accessModes[account.scope.mode];
}

function AccountDetails({ account, onClose }: { account: UserAccount; onClose: () => void }) {
  const { saveUserDetails, toast } = useStore();
  const [error, setError] = useState('');

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const field = (name: string) => String(values.get(name) ?? '');
    const result = saveUserDetails(account.id, {
      name: field('name'), username: field('username'), email: field('email'), phone: field('phone'),
      nrcNumber: field('nrcNumber'), designation: field('designation'), mobile: field('mobile'),
    });
    if (result) {
      setError(result);
      return;
    }
    toast('User details saved.');
    onClose();
  }

  return <form className="space-y-4" onSubmit={save} onChange={() => setError('')}>
    {account.employeeId && <p className="text-sm text-ink/70">Staff no. <strong className="text-ink">{account.employeeId}</strong></p>}
    <div className="grid gap-4 sm:grid-cols-2">
      {detailFields.map(field => <label key={field.key} className="field min-w-0">
        {field.label}
        <Input type={'type' in field ? field.type : 'text'} name={field.key} autoComplete={'autoComplete' in field ? field.autoComplete : undefined}
          maxLength={field.maxLength} required={field.key === 'name' || field.key === 'username' || field.key === 'email'}
          defaultValue={account[field.key]} className={inputStyle} />
      </label>)}
    </div>
    {(account.createdAt || account.updatedAt) && <dl className="flex flex-wrap gap-x-6 gap-y-2 rounded-lg bg-background p-3 text-sm">
      {account.createdAt && <div><dt className="text-xs text-ink/70">Created date</dt>
        <dd><time dateTime={account.createdAt}>{accountDate.format(new Date(account.createdAt))}</time></dd></div>}
      {account.updatedAt && <div><dt className="text-xs text-ink/70">Updated date</dt>
        <dd><time dateTime={account.updatedAt}>{accountDate.format(new Date(account.updatedAt))}</time></dd></div>}
    </dl>}
    {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    <div className="modal-actions">
      <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
      <Button type="submit">Save user details</Button>
    </div>
  </form>;
}

function AccessDetails({
  account, picker, onPickerChange, onClose,
}: {
  account: UserAccount;
  picker: PickerName | null;
  onPickerChange: (field: PickerName, open: boolean) => void;
  onClose: () => void;
}) {
  const { accessRoles, departments, organization: organizationUnits, organizationGroups, employees, saveUserAccess, saveUserScope, toast } = useStore();
  const [roleId, setRoleId] = useState(account.roleId);
  const [scope, setScope] = useState<EditableAccess>(() => ({ ...account.scope, groups: account.scope.groups ?? [] }));
  const [error, setError] = useState('');
  const formId = useId();
  const role = accessRoles.find(item => item.id === roleId);
  const changesRole = roleId !== account.roleId;
  const canSetScope = changesRole ? role?.administrator : accessRoles.some(item => item.administrator && account.roleIds.includes(item.id));
  const organization = buildOrganizationChart(organizationUnits, employees);
  const scopeOptions: Record<GrantKey, ChoiceOption[]> = {
    groups: organizationGroups.map(group => ({ value: group.id, label: group.kind === 'company' ? group.name
      : `${group.name} · ${organizationGroups.find(company => company.id === group.parentId)?.name ?? 'Branch'}` })),
    departments: departments.map(department => ({ value: department, label: department })),
    teams: organization.flatMap(department => department.teams.map(team => ({
      value: teamAccessKey(department.name, team.name), label: `${team.name} · ${department.name}`,
    }))),
    positions: [...new Set(organizationChartRows(organization).map(row => row.position).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b)).map(position => ({ value: position, label: position })),
    employeeIds: employees.map(employee => ({ value: employee.id, label: `${employee.name} · ${employee.id}` })),
  };

  function selectScope(mode: string) {
    const option = accessModeOptions.find(item => item.value === mode)?.value;
    setScope(previous => ({ ...previous, mode: option ?? '' }));
    setError('');
  }

  function changeGrant(field: GrantKey, value: string, selected: boolean) {
    if (!value) return;
    setScope(previous => ({
      ...previous,
      [field]: selected ? [...new Set([...previous[field], value])] : previous[field].filter(item => item !== value),
    }));
    setError('');
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!role) {
      setError('Choose a role.');
      return;
    }
    const mode = canSetScope ? scope.mode : account.scope.mode;
    if (!mode) {
      setError('Choose a staff access level.');
      return;
    }
    const result = changesRole ? saveUserAccess(account.id, roleId, { ...scope, mode }) : saveUserScope(account.id, { ...scope, mode });
    if (result) {
      setError(result);
      return;
    }
    toast('User access saved.');
    onClose();
  }

  return <form className="space-y-4" onSubmit={save}>
    <div className="grid gap-4 sm:grid-cols-2">
      <SearchableComboboxField id={`${formId}-role`} label="Role" required
        options={accessRoles.map(item => ({ value: item.id, label: item.name }))} value={roleId}
        open={picker === 'role'} onOpenChange={open => onPickerChange('role', open)}
        onValueChange={value => { setRoleId(value); setError(''); }} />
      {canSetScope && <SearchableComboboxField id={`${formId}-scope`} label="Staff access" required
        options={accessModeOptions} value={scope.mode} open={picker === 'scope'} onOpenChange={open => onPickerChange('scope', open)}
        onValueChange={selectScope} />}
    </div>
    {!canSetScope && <p className="text-sm text-ink/70">Staff access is configured in Manage data access level.</p>}
    {canSetScope && scope.mode === 'selected' && <fieldset className="min-w-0 rounded-lg border border-line p-3 sm:p-4">
      <legend className="px-1 text-sm font-semibold text-ink">Visible staff</legend>
      <p className="mb-3 text-sm text-ink/70">Staff matching any selection are visible.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {(Object.keys(grantLabels) as GrantKey[]).map(field => <div key={field} className="min-w-0">
          <SearchableComboboxField id={`${formId}-${field}`} label={grantLabels[field]}
            options={scopeOptions[field].filter(option => !scope[field].includes(option.value))}
            value="" open={picker === field} onOpenChange={open => onPickerChange(field, open)}
            onValueChange={value => changeGrant(field, value, true)} />
          {scope[field].length > 0 && <ul className="mt-2 flex flex-wrap gap-2" aria-label={`Selected ${grantLabels[field].toLowerCase()}`}>
            {scope[field].map(value => {
              const label = scopeOptions[field].find(option => option.value === value)?.label ?? value;
              return <li key={value} className="flex max-w-full items-center gap-1.5 rounded-md bg-brand-light py-1 pl-2.5 pr-1 text-xs font-medium text-brand">
                <span className="min-w-0 break-words">{label}</span>
                <Button type="button" variant="ghost" size="icon" className="size-6 shrink-0 text-brand hover:bg-surface"
                  aria-label={`Remove ${label}`} onClick={() => changeGrant(field, value, false)}><X size={14} /></Button>
              </li>;
            })}
          </ul>}
        </div>)}
      </div>
    </fieldset>}
    {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    <div className="modal-actions">
      <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
      <Button type="submit">Save access</Button>
    </div>
  </form>;
}

function AssignRoles({ account, onClose }: { account: UserAccount; onClose: () => void }) {
  const { accessRoles, saveUserRoles, toast } = useStore();
  const [roleIds, setRoleIds] = useState(account.roleIds);
  const [error, setError] = useState('');

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = saveUserRoles(account.id, roleIds);
    if (result) {
      setError(result);
      return;
    }
    toast('User roles saved.');
    onClose();
  }

  return <form className="space-y-4" onSubmit={save}>
    <fieldset className="grid max-h-72 gap-2 overflow-auto rounded-lg border border-line p-3 sm:grid-cols-2">
      <legend className="px-1 text-sm font-semibold text-ink">Available roles</legend>
      {accessRoles.map(role => <label key={role.id} className="flex cursor-pointer items-center gap-2 rounded-md bg-background p-2 text-sm">
        <Checkbox checked={roleIds.includes(role.id)} onCheckedChange={checked => {
          setRoleIds(previous => checked === true ? [...new Set([...previous, role.id])] : previous.filter(id => id !== role.id));
          setError('');
        }} /> {role.name}
      </label>)}
    </fieldset>
    {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    <div className="modal-actions">
      <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
      <Button type="submit">Save roles</Button>
    </div>
  </form>;
}

function PasswordReset({ account, onClose, activating = false }: { account: UserAccount; onClose: () => void; activating?: boolean }) {
  const { changeUserPassword, toast } = useStore();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const password = String(values.get('password') ?? '');
    if (password !== values.get('confirmation')) {
      setError('The passwords must match.');
      return;
    }
    setSaving(true);
    const result = await changeUserPassword(account.id, password);
    setSaving(false);
    if (result) {
      setError(result);
      return;
    }
    form.reset();
    toast(activating ? 'User activated.' : 'User password reset.');
    onClose();
  }

  return <form className="space-y-4" onSubmit={save} onChange={() => setError('')}>
    <p className="text-sm text-ink/70">{account.hasPassword ? 'Set a new password for this account.' : 'Set a password to enable demo sign-in for this account.'}</p>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="field min-w-0">New password
        <Input type="password" name="password" autoComplete="new-password" required minLength={8} maxLength={128}
          className={inputStyle} disabled={saving} />
      </label>
      <label className="field min-w-0">Confirm password
        <Input type="password" name="confirmation" autoComplete="new-password" required minLength={8} maxLength={128}
          className={inputStyle} disabled={saving} />
      </label>
    </div>
    {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    <div className="modal-actions">
      <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
      <Button type="submit" disabled={saving}>{saving ? 'Saving password…' : activating ? 'Activate user' : 'Reset password'}</Button>
    </div>
  </form>;
}

export function UserAccountEditor({ account, onClose, activate = false, mode = activate ? 'activate' : 'edit' }: {
  account: UserAccount; onClose: () => void; activate?: boolean; mode?: UserAccountEditorMode;
}) {
  const { isWorkspaceAdmin } = useStore();
  const [picker, setPicker] = useState<PickerName | null>(null);
  const activating = mode === 'activate' && !account.hasPassword;
  const title = activating ? 'Activate user' : mode === 'roles' ? 'Assign role' : mode === 'scope' ? 'Manage data access level' : 'Edit user';

  function changePicker(field: PickerName, isOpen: boolean) {
    setPicker(previous => isOpen ? field : previous === field ? null : previous);
  }

  return <Modal open onOpenChange={open => { if (!open) onClose(); }} title={title} description={account.name}
    className={mode === 'scope' ? 'sm:max-w-4xl' : 'sm:max-w-2xl'} onEscapeKeyDown={event => {
      if (picker) {
        event.preventDefault();
        setPicker(null);
      }
    }}>
    {activating ? <PasswordReset account={account} onClose={onClose} activating /> :
      mode === 'roles' && isWorkspaceAdmin ? <AssignRoles account={account} onClose={onClose} /> :
      mode === 'scope' && isWorkspaceAdmin ? <UserDataAccess account={account} onClose={onClose} /> :
      <Tabs defaultValue="details" onValueChange={() => setPicker(null)}>
        <TabsList className="mb-3 h-auto max-w-full flex-wrap justify-start" aria-label="Edit user sections">
          <TabsTrigger value="details">Account details</TabsTrigger>
          {isWorkspaceAdmin && <TabsTrigger value="access">Access</TabsTrigger>}
          <TabsTrigger value="password">Password</TabsTrigger>
        </TabsList>
        <TabsContent value="details"><AccountDetails account={account} onClose={onClose} /></TabsContent>
        {isWorkspaceAdmin && <TabsContent value="access">
          <AccessDetails account={account} picker={picker} onPickerChange={changePicker} onClose={onClose} />
        </TabsContent>}
        <TabsContent value="password"><PasswordReset account={account} onClose={onClose} /></TabsContent>
      </Tabs>}
  </Modal>;
}
