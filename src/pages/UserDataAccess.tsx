import { useState, type FormEvent } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, X } from 'lucide-react';
import { payrollRestrictionPositionOptions, sectionAccessKey, teamAccessKey, type DataAccessScope, type UserAccount } from '../accessControl';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { buildOrganizationChart } from '../organizationChart';
import { primaryCompanyId, type OrganizationGroup } from '../organizationGroups';
import { organizationUnitAt } from '../organizationUnits';
import { useStore } from '../store';

type GrantField = 'groups' | 'departments' | 'teams' | 'sections' | 'employeeIds';
type AccessNode = {
  id: string;
  name: string;
  code: string;
  description?: string;
  grant?: { field: GrantField; value: string };
  children: AccessNode[];
};

function initialGrants(node: AccessNode, scope: DataAccessScope): string[] {
  if (!node.grant && scope.mode === 'all') return [node.id];
  if (scope.mode !== 'selected') return [];
  if (node.grant && scope[node.grant.field]?.includes(node.grant.value)) return [node.id];
  return node.children.flatMap(child => initialGrants(child, scope));
}

function hasGrant(node: AccessNode, grants: ReadonlySet<string>): boolean {
  return grants.has(node.id) || node.children.some(child => hasGrant(child, grants));
}

function nodePath(node: AccessNode, id: string): AccessNode[] {
  if (node.id === id) return [node];
  for (const child of node.children) {
    const path = nodePath(child, id);
    if (path.length) return [node, ...path];
  }
  return [];
}

function changeGrant(root: AccessNode, node: AccessNode, checked: boolean, grants: ReadonlySet<string>) {
  const path = nodePath(root, node.id);
  const next = new Set(grants);
  function removeBranch(branch: AccessNode) {
    next.delete(branch.id);
    branch.children.forEach(removeBranch);
  }
  removeBranch(node);
  const ancestor = path.findIndex(branch => next.has(branch.id));
  if (checked && ancestor < 0) next.add(node.id);
  if (!checked && ancestor >= 0) {
    next.delete(path[ancestor].id);
    for (let index = ancestor; index < path.length - 1; index++) {
      const child = path[index + 1];
      path[index].children.filter(sibling => sibling.id !== child.id).forEach(sibling => next.add(sibling.id));
    }
  }
  return next;
}

function scopeFromGrants(root: AccessNode, grants: ReadonlySet<string>, positions: string[]): DataAccessScope {
  const selections: Record<GrantField, string[]> = { groups: [], departments: [], teams: [], sections: [], employeeIds: [] };
  if (grants.has(root.id)) return { ...selections, mode: 'all', positions: [] };
  function collect(node: AccessNode) {
    if (node.grant && grants.has(node.id)) selections[node.grant.field].push(node.grant.value);
    else node.children.forEach(collect);
  }
  root.children.forEach(collect);
  return { ...selections, positions, mode: grants.size || positions.length ? 'selected' : 'self' };
}

function OrganizationBranch({ node, grants, inherited = false, focused, onFocus, onGrant }: {
  node: AccessNode;
  grants: ReadonlySet<string>;
  inherited?: boolean;
  focused?: string;
  onFocus: (node: AccessNode) => void;
  onGrant: (node: AccessNode, checked: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(() => !node.grant || node.grant.field === 'groups' || node.children.some(child => hasGrant(child, grants)));
  const checked = inherited || grants.has(node.id);
  const partial = !checked && node.children.some(child => hasGrant(child, grants));

  return <li className="min-w-0">
    <div className={`flex min-w-0 items-center gap-2 rounded-md pr-1 ${focused === node.id ? 'bg-brand-light text-brand' : ''}`}>
      {node.children.length > 0 ? <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0"
        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${node.name}`} aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
        {expanded ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
      </Button> : <span className="size-7 shrink-0" aria-hidden="true" />}
      <Checkbox aria-label={node.name} checked={partial ? 'indeterminate' : checked}
        onCheckedChange={value => onGrant(node, value === true)} />
      <button type="button" aria-pressed={focused === node.id} onClick={() => onFocus(node)}
        className="min-w-0 flex-1 rounded px-1 py-1.5 text-left text-sm font-semibold [overflow-wrap:anywhere] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
        {node.name}
      </button>
    </div>
    {expanded && node.children.length > 0 && <ul className="ml-2 border-l border-line pl-1 sm:ml-3 sm:pl-2">
      {node.children.map(child => <OrganizationBranch key={child.id} node={child} grants={grants} inherited={checked}
        focused={focused} onFocus={onFocus} onGrant={onGrant} />)}
    </ul>}
  </li>;
}

type PositionOption = { value: string; label: string };

function PositionList({ label, positions, marked, mark, empty }: {
  label: string;
  positions: readonly PositionOption[];
  marked: readonly string[];
  mark: (name: string, selected: boolean) => void;
  empty: string;
}) {
  return <fieldset className="min-w-0 rounded-lg border border-line bg-background px-2 pb-2 sm:px-3">
    <legend className="px-1 text-sm font-semibold text-ink">{label}</legend>
    <ul className="max-h-36 min-h-20 space-y-0.5 overflow-y-auto py-1 sm:h-36">
      {positions.map(position => <li key={position.value}>
        <label className="flex cursor-pointer items-start gap-2 rounded px-1.5 py-1.5 text-sm hover:bg-brand-light">
          <Checkbox className="mt-0.5" checked={marked.includes(position.value)} onCheckedChange={checked => mark(position.value, checked === true)} />
          <span className="min-w-0 [overflow-wrap:anywhere]">{position.label}</span>
        </label>
      </li>)}
      {!positions.length && <li className="px-1.5 py-1 text-sm text-ink/70">{empty}</li>}
    </ul>
  </fieldset>;
}

function PositionRestrictions({ options, selected, onChange }: {
  options: PositionOption[];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  const [markedAvailable, markAvailable] = useState<string[]>([]);
  const [markedSelected, markSelected] = useState<string[]>([]);
  const selectedKeys = new Set(selected);
  const available = options.filter(position => !selectedKeys.has(position.value));
  const restrictions = options.filter(position => selectedKeys.has(position.value));

  function transfer(names: string[], add: boolean) {
    onChange(add ? [...selected, ...names] : selected.filter(name => !names.includes(name)));
    markAvailable([]);
    markSelected([]);
  }

  return <fieldset className="min-w-0 rounded-lg border border-line p-3 sm:p-4">
    <legend className="px-1 text-sm font-semibold text-ink">Positions to restrict from payroll calculation</legend>
    <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      <PositionList label="Available positions" positions={available} marked={markedAvailable} empty="All positions are selected."
        mark={(name, checked) => markAvailable(previous => checked ? [...previous, name] : previous.filter(item => item !== name))} />
      <div className="flex flex-wrap justify-center gap-1.5 self-center sm:flex-col" role="group" aria-label="Move positions">
        <Button type="button" variant="outline" size="icon" aria-label="Add selected positions" title="Add selected positions"
          disabled={!markedAvailable.length} onClick={() => transfer(markedAvailable, true)}><ChevronRight className="rotate-90 sm:rotate-0" aria-hidden="true" /></Button>
        <Button type="button" variant="outline" size="icon" aria-label="Add all positions" title="Add all positions"
          disabled={!available.length} onClick={() => transfer(available.map(position => position.value), true)}><ChevronsRight className="rotate-90 sm:rotate-0" aria-hidden="true" /></Button>
        <Button type="button" variant="outline" size="icon" aria-label="Remove all positions" title="Remove all positions"
          disabled={!selected.length} onClick={() => transfer(selected, false)}><ChevronsLeft className="rotate-90 sm:rotate-0" aria-hidden="true" /></Button>
        <Button type="button" variant="outline" size="icon" aria-label="Remove selected positions" title="Remove selected positions"
          disabled={!markedSelected.length} onClick={() => transfer(markedSelected, false)}><ChevronLeft className="rotate-90 sm:rotate-0" aria-hidden="true" /></Button>
      </div>
      <PositionList label="Selected positions" positions={restrictions} marked={markedSelected} empty="No payroll positions restricted."
        mark={(name, checked) => markSelected(previous => checked ? [...previous, name] : previous.filter(item => item !== name))} />
    </div>
  </fieldset>;
}

export function UserDataAccess({ account, onClose }: { account: UserAccount; onClose: () => void }) {
  const { organization, organizationGroups, departmentDescriptions, employees, employeeCodeRecords, saveUserScope, toast } = useStore();
  const departmentNodes: AccessNode[] = buildOrganizationChart(organization, employees).map(department => ({
      id: `department:${department.name}`, grant: { field: 'departments', value: department.name }, name: department.name, code: department.name,
      description: departmentDescriptions[department.name],
      children: department.teams.map(team => {
        const teamKey = teamAccessKey(department.name, team.name);
        return {
          id: `team:${teamKey}`, grant: { field: 'teams', value: teamKey }, name: team.name, code: team.name,
          description: organizationUnitAt(organization, { department: department.name, team: team.name })?.description || department.name,
          children: team.sections.map(section => {
            const sectionKey = sectionAccessKey(department.name, team.name, section.name);
            return {
              id: `section:${sectionKey}`, grant: { field: 'sections', value: sectionKey }, name: section.name, code: section.name,
              description: organizationUnitAt(organization, { department: department.name, team: team.name, section: section.name })?.description
                || `${team.name} · ${department.name}`,
              children: section.positions.flatMap(position => position.employees.map(employee => ({
                id: `employee:${employee.id}`, grant: { field: 'employeeIds', value: employee.id }, name: `${employee.name} (${employee.id})`, code: employee.id,
                description: `${position.name} · ${section.name}`, children: [],
              }))),
            };
          }),
        };
      }),
  }));
  const parents = new Map(organization.map(department => [department.name, department.parentId ?? primaryCompanyId]));
  function groupNode(group: OrganizationGroup, children: AccessNode[]): AccessNode {
    return { id: `group:${group.id}`, name: group.name, code: group.name, description: group.description,
      grant: { field: 'groups', value: group.id }, children };
  }
  const root: AccessNode = {
    id: 'organization', name: 'All organizations', code: '',
    children: organizationGroups.filter(group => group.kind === 'company').map(company => groupNode(company, [
      ...organizationGroups.filter(group => group.kind === 'branch' && group.parentId === company.id).map(branch =>
        groupNode(branch, departmentNodes.filter(department => parents.get(department.name) === branch.id))),
      ...departmentNodes.filter(department => (parents.get(department.name) ?? primaryCompanyId) === company.id),
    ])),
  };
  const [grants, setGrants] = useState(() => new Set(initialGrants(root, account.scope)));
  const [positionGrants, setPositionGrants] = useState(account.scope.positions);
  const [focused, setFocused] = useState<string>();
  const [policy, setPolicy] = useState(account.dataAccessPolicy);
  const [error, setError] = useState('');
  const details = focused ? nodePath(root, focused).at(-1) : undefined;
  const positions = payrollRestrictionPositionOptions(employees, employeeCodeRecords.position, account.dataAccessPolicy.restrictedPayrollPositions);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = saveUserScope(account.id, scopeFromGrants(root, grants, positionGrants), policy);
    if (result) {
      setError(result);
      return;
    }
    toast('Data access level saved.');
    onClose();
  }

  return <form className="space-y-4" onSubmit={save}>
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-end">
      <label className="field">Username<Input value={account.username} readOnly className="bg-background" /></label>
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm font-semibold">
          <Checkbox checked={policy.showSalary} onCheckedChange={checked => { setPolicy(previous => ({ ...previous, showSalary: checked === true })); setError(''); }} />
          Show salary information
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <Checkbox checked={policy.authorizedApprove} onCheckedChange={checked => { setPolicy(previous => ({ ...previous, authorizedApprove: checked === true })); setError(''); }} />
          Authorized to approve
        </label>
      </div>
    </div>
    <fieldset className="min-w-0 rounded-lg border border-line p-3 sm:p-4">
      <legend className="px-1 text-sm font-semibold text-ink">Select organization level</legend>
      <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <ul className="min-w-0 max-h-64 overflow-y-auto rounded-lg border border-line bg-background p-1 sm:p-2" aria-label="Organization levels">
          <OrganizationBranch node={root} grants={grants} focused={focused} onFocus={node => setFocused(node.id)}
            onGrant={(node, checked) => { setGrants(previous => changeGrant(root, node, checked, previous)); setError(''); }} />
        </ul>
        <div className="min-w-0 space-y-2">
          <label className="field">Code<Input value={details?.code ?? ''} readOnly className="bg-background" /></label>
          <label className="field">Description<textarea value={details?.description ?? ''} readOnly rows={2}
            className="input resize-none bg-background" /></label>
        </div>
      </div>
      <p className="mt-2 text-xs text-ink/70">Selecting a branch includes its levels below. Without a selection, access is limited to the user's own staff record.</p>
      {positionGrants.length > 0 && <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-semibold">Saved staff position grants</span>
        {positionGrants.map(name => <span key={name} className="inline-flex max-w-full items-center gap-1 rounded-md bg-brand-light px-1.5 text-brand">
          <span className="[overflow-wrap:anywhere]">{name}</span>
          <Button type="button" variant="ghost" size="icon" className="size-6 shrink-0" aria-label={`Remove staff access to ${name}`}
            onClick={() => { setPositionGrants(current => current.filter(item => item !== name)); setError(''); }}><X size={12} aria-hidden="true" /></Button>
        </span>)}
      </div>}
    </fieldset>
    <PositionRestrictions options={positions} selected={policy.restrictedPayrollPositions}
      onChange={restrictedPayrollPositions => { setPolicy(previous => ({ ...previous, restrictedPayrollPositions })); setError(''); }} />
    {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    <div className="modal-actions">
      <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
      <Button type="submit">Save data access</Button>
    </div>
  </form>;
}
