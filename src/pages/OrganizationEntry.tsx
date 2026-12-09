import { useId, useState, type FormEvent } from 'react';
import { ChevronRight, Folder, FolderOpen } from 'lucide-react';
import { companyProfileLimits, type CompanyProfile } from '../companyProfile';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { normalizeDepartmentName, type Department, type OrganizationUnitDraft, type OrganizationUnitPath } from '../data';
import { primaryCompanyId, type OrganizationGroup } from '../organizationGroups';
import { useStore } from '../store';
import { CompanyProfileFiles } from './CompanyProfile';
import { ProfileRemoveDialog } from './EmployeeProfileEditor';

const levels = { company: 'Company', branch: 'Branch', department: 'Department', team: 'Team', section: 'Section' };
type Level = keyof typeof levels;
type UnitLevel = 'department' | 'team' | 'section';
type TreeNode = { key: string; name: string; children: TreeNode[] } & (
  { level: 'company' | 'branch'; group: OrganizationGroup }
  | { level: UnitLevel; path: OrganizationUnitPath; unit: OrganizationUnitDraft; parentId: string }
);
type Creation = { level: Level; parentId?: string; parent?: OrganizationUnitPath; chooseLevel?: boolean };
type EntryDraft = OrganizationUnitDraft & (
  { kind: 'company'; profile: CompanyProfile } | { kind: 'branch'; branchCode?: string } | { kind: UnitLevel }
);

const unitKey = ({ department, team, section }: OrganizationUnitPath) => JSON.stringify([department, team ?? '', section ?? '']);
const groupKey = (id: string) => 'group:' + id;
const unitName = ({ department, team, section }: OrganizationUnitPath) => section ?? team ?? department;

function parentPath({ department, team, section }: OrganizationUnitPath): OrganizationUnitPath | undefined {
  if (section) return { department, team };
  if (team) return { department };
}

function childPath(parent: OrganizationUnitPath | undefined, name: string): OrganizationUnitPath {
  if (!parent) return { department: name };
  return parent.team ? { ...parent, section: name } : { ...parent, team: name };
}

function organizationNodes(groups: readonly OrganizationGroup[], departments: readonly Department[]): TreeNode[] {
  function departmentNodes(parentId: string): TreeNode[] {
    return departments.filter(department => (department.parentId ?? primaryCompanyId) === parentId).map(department => {
      const path = { department: department.name };
      return {
        key: unitKey(path), name: department.name, level: 'department', path, unit: department, parentId,
        children: (department.teams ?? []).map(team => {
          const teamPath = { ...path, team: team.name };
          return {
            key: unitKey(teamPath), name: team.name, level: 'team', path: teamPath, unit: team, parentId,
            children: (team.sections ?? []).map(section => {
              const sectionPath = { ...teamPath, section: section.name };
              return { key: unitKey(sectionPath), name: section.name, level: 'section', path: sectionPath, unit: section, parentId, children: [] };
            }),
          };
        }),
      };
    });
  }

  return groups.flatMap(company => company.kind !== 'company' ? [] : [{
    key: groupKey(company.id), name: company.name, level: 'company', group: company,
    children: [
      ...groups.flatMap<TreeNode>(branch => branch.kind === 'branch' && branch.parentId === company.id ? [{
        key: groupKey(branch.id), name: branch.name, level: 'branch', group: branch, children: departmentNodes(branch.id),
      }] : []),
      ...departmentNodes(company.id),
    ],
  }]);
}

function nodePath(nodes: readonly TreeNode[], key: string): TreeNode[] {
  for (const node of nodes) {
    if (node.key === key) return [node];
    const path = nodePath(node.children, key);
    if (path.length) return [node, ...path];
  }
  return [];
}

function sameLevel(node: TreeNode): Creation {
  if ('group' in node) return node.group.kind === 'branch' ? { level: 'branch', parentId: node.group.parentId } : { level: 'company' };
  return node.level === 'department' ? { level: 'department', parentId: node.parentId }
    : { level: node.level, parent: parentPath(node.path) };
}

function childOf(node: TreeNode): Creation | undefined {
  if ('group' in node) return node.group.kind === 'company'
    ? { level: 'branch', parentId: node.group.id, chooseLevel: true }
    : { level: 'department', parentId: node.group.id };
  if (node.level === 'department') return { level: 'team', parent: node.path };
  if (node.level === 'team') return { level: 'section', parent: node.path };
}

function TreeBranches({ nodes, selected, expanded, onSelect, onToggle }: {
  nodes: readonly TreeNode[];
  selected?: string;
  expanded: ReadonlySet<string>;
  onSelect: (key: string) => void;
  onToggle: (key: string) => void;
}) {
  return <ul className="min-w-0 space-y-1">{nodes.map(({ key, name, level, children }) => {
    const open = expanded.has(key);
    const Icon = open ? FolderOpen : Folder;
    return <li key={key}>
      <div className="flex min-w-0 items-start gap-1">
        {children.length > 0 ? <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 text-muted hover:bg-brand-light hover:text-brand"
          aria-expanded={open} aria-label={(open ? 'Collapse ' : 'Expand ') + name} onClick={() => onToggle(key)}>
          <ChevronRight className={open ? 'rotate-90' : undefined} aria-hidden="true" />
        </Button> : <span className="w-8 shrink-0" aria-hidden="true" />}
        <Button type="button" variant="ghost" aria-pressed={selected === key} onClick={() => onSelect(key)}
          className="h-auto min-h-8 min-w-0 flex-1 justify-start whitespace-normal px-2 py-1.5 text-left text-ink hover:bg-background aria-pressed:bg-brand-light aria-pressed:text-brand">
          <Icon aria-hidden="true" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
          {(level === 'company' || level === 'branch') && <span aria-hidden="true" className="ml-auto shrink-0 text-xs text-muted">{levels[level]}</span>}
        </Button>
      </div>
      {open && children.length > 0 && <div className="ml-3 border-l border-line pl-1">
        <TreeBranches nodes={children} selected={selected} expanded={expanded} onSelect={onSelect} onToggle={onToggle} />
      </div>}
    </li>;
  })}</ul>;
}

const choiceOptions = [{ value: 'branch', label: 'Branch' }, { value: 'department', label: 'Department' }];
const codeLabel = (level: Level) => level === 'branch' ? 'Organization Code' : levels[level] + ' Code';

function OrganizationRecordForm({ unit, creation, parentName, onSave, onCancel, onDelete }: {
  unit?: TreeNode;
  creation?: Creation;
  parentName?: string;
  onSave: (draft: EntryDraft) => string | null;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [level, setLevel] = useState<Level>(creation?.level ?? unit?.level ?? 'company');
  const [error, setError] = useState('');
  const [preparing, setPreparing] = useState(false);
  const existingGroup = unit && 'group' in unit ? unit.group : undefined;
  const record = unit && 'unit' in unit ? unit.unit : existingGroup;
  const profile = existingGroup?.kind === 'company' ? existingGroup.profile : undefined;
  const [logo, setLogo] = useState(profile?.logo);
  const [aboutCompany, setAboutCompany] = useState(profile?.aboutCompany);
  const chooserId = useId();
  const levelLabel = levels[level];
  const company = level === 'company';
  const branch = level === 'branch';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preparing) return;
    const data = new FormData(event.currentTarget);
    const field = (name: string) => String(data.get(name) ?? '');
    const unit = {
      name: normalizeDepartmentName(field('name')), description: field('description'), descriptionMyanmar: field('descriptionMyanmar'),
      phone: field('phone'), extension: field('extension'), address: field('address'),
      ssbNumber: record?.ssbNumber,
      serialNumber: field('serialNumber'), costCenter: field('costCenter'),
    };
    const draft: EntryDraft = level === 'company'
      ? { ...unit, kind: level, profile: { contactAddress: unit.address, phone: unit.phone, email: field('email'), fax: profile?.fax ?? '', logo, aboutCompany } }
      : level === 'branch' ? { ...unit, kind: level, branchCode: field('branchCode') } : { ...unit, kind: level };
    setError(onSave(draft) ?? '');
  }

  return <form aria-label="Organization entry" onSubmit={submit} onChange={() => setError('')} className="grid min-w-0 gap-3">
    <div>
      <h2 className="panel-title">{(creation ? 'Add ' : 'Edit ') + levelLabel.toLowerCase()}</h2>
      {parentName && <p className="mt-1 break-words text-sm text-muted">Under {parentName}</p>}
    </div>
    {creation?.chooseLevel && <SearchableComboboxField id={chooserId} label="Organization level" options={choiceOptions}
      value={level} onValueChange={value => {
        if (value === 'branch' || value === 'department') {
          setLevel(value);
          setError('');
        }
      }} required />}
    <label className="field min-w-0">{codeLabel(level)}
      <Input name="name" defaultValue={record?.name} required maxLength={company ? companyProfileLimits.company : 200}
        autoComplete="off" autoFocus={Boolean(creation && !creation.chooseLevel)} />
    </label>
    <label className="field min-w-0">{levelLabel} Description
      <textarea name="description" className="input h-auto min-h-16 resize-y py-2" defaultValue={record?.description} rows={2}
        required maxLength={company ? companyProfileLimits.company : 500} />
    </label>
    <label className="field min-w-0">{levelLabel} Description (Myanmar)
      <textarea name="descriptionMyanmar" className="input h-auto min-h-16 resize-y py-2" defaultValue={record?.descriptionMyanmar}
        rows={2} required={!company && !branch} maxLength={500} />
    </label>
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      {branch && <label className="field min-w-0">Branch Code
        <Input name="branchCode" defaultValue={existingGroup?.kind === 'branch' ? existingGroup.branchCode : undefined} maxLength={50} />
      </label>}
      <label className="field min-w-0">Phone No
        <Input name="phone" type="tel" defaultValue={record?.phone ?? profile?.phone} maxLength={company ? companyProfileLimits.phone : 20} />
      </label>
      <label className="field min-w-0">Extension<Input name="extension" inputMode="numeric" defaultValue={record?.extension} maxLength={15} /></label>
      {company && <label className="field min-w-0">Serial No
        <Input name="serialNumber" defaultValue={record?.serialNumber} required maxLength={50} />
      </label>}
      {level === 'department' && <label className="field min-w-0">Cost Center
        <Input name="costCenter" defaultValue={record?.costCenter} maxLength={50} />
      </label>}
      {company && <label className="field min-w-0">Email Address
        <Input name="email" type="email" defaultValue={profile?.email} maxLength={companyProfileLimits.email} />
      </label>}
    </div>
    <label className="field min-w-0">{company ? 'Contact Address' : 'Address'}
      <textarea name="address" className="input h-auto min-h-16 resize-y py-2" defaultValue={record?.address ?? profile?.contactAddress}
        rows={2} maxLength={company ? companyProfileLimits.contactAddress : undefined} />
    </label>
    {company && <CompanyProfileFiles profile={{ logo, aboutCompany }} onLogoChange={setLogo} onAboutCompanyChange={setAboutCompany} onPreparingChange={setPreparing} />}
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={preparing}>{creation ? 'Save' : 'Update'}</Button>
      <Button type="button" variant="outline" disabled={preparing} onClick={onCancel}>Cancel</Button>
      {onDelete && <Button type="button" variant="outline" className="text-danger hover:text-danger" disabled={preparing} onClick={onDelete}>Delete</Button>}
    </div>
  </form>;
}

function OrganizationUnitDetails({ node }: { node: TreeNode }) {
  const level = levels[node.level];
  const record = 'unit' in node ? node.unit : node.group;
  const details = [[codeLabel(node.level), record.name], [level + ' Description', record.description],
    [level + ' Description (Myanmar)', record.descriptionMyanmar], ['Phone No', record.phone], ['Extension', record.extension], ['Address', record.address]];
  if ('group' in node && node.group.kind === 'branch') details.push(['Branch Code', node.group.branchCode]);
  if (node.level === 'department') details.push(['Cost Center', record.costCenter]);
  if ('group' in node && node.group.kind === 'company') details.push(['Serial No', record.serialNumber],
    ['Email Address', node.group.profile.email]);
  return <>
    <h2 className="panel-title">{level} details</h2>
    <dl className="mt-3 grid gap-3 sm:grid-cols-2">{details.map(([label, value]) => <div className="min-w-0" key={label}>
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-1 whitespace-pre-line break-words text-sm text-ink">{value || 'Not recorded'}</dd>
    </div>)}</dl>
  </>;
}

function OrganizationStaffAssignment({ path }: { path: OrganizationUnitPath }) {
  const { employees, assignOrganizationEmployee, toast } = useStore();
  const id = useId();
  const [employeeId, setEmployeeId] = useState('');
  const [error, setError] = useState('');
  const options = employees.filter(employee => employee.department === path.department && !employee.employmentEndedOn)
    .map(employee => ({ value: employee.id, label: employee.name + ' · ' + employee.id }));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = assignOrganizationEmployee(employeeId, path);
    setError(result ?? '');
    if (!result) {
      setEmployeeId('');
      toast('Employee assigned.');
    }
  }

  if (!options.length) return null;
  return <form aria-label="Employee assignment" className="mt-5 border-t border-line pt-4" onSubmit={submit}>
    <div className="flex flex-wrap items-end gap-2">
      <SearchableComboboxField id={id} label="Employee" className="min-w-36 flex-1" options={options} value={employeeId}
        onValueChange={value => { setEmployeeId(value); setError(''); }} required />
      <Button type="submit" variant="outline" disabled={!employeeId}>Assign employee</Button>
    </div>
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
  </form>;
}

export function OrganizationEntry() {
  const { organization, organizationGroups, isWorkspaceAdmin, saveOrganizationGroup, removeOrganizationGroup,
    saveOrganizationUnit, removeOrganizationUnit, toast } = useStore();
  const nodes = organizationNodes(organizationGroups, organization);
  const initialKey = nodes[0]?.key ?? groupKey(primaryCompanyId);
  const [selectedKey, setSelectedKey] = useState(initialKey);
  const [creation, setCreation] = useState<Creation>();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set([initialKey]));
  const [deleting, setDeleting] = useState<TreeNode>();
  const [revision, setRevision] = useState(0);
  const path = nodePath(nodes, selectedKey);
  const selected = path[path.length - 1];
  const child = selected ? childOf(selected) : undefined;
  const parentKey = creation?.parentId ? groupKey(creation.parentId) : creation?.parent ? unitKey(creation.parent) : undefined;
  const creationPath = parentKey ? nodePath(nodes, parentKey) : [];
  const parentName = (creation ? creationPath[creationPath.length - 1] : path[path.length - 2])?.name;

  function select(key: string) {
    setSelectedKey(key);
    setCreation(undefined);
    setRevision(previous => previous + 1);
  }

  function save(draft: EntryDraft) {
    const ancestors = creation ? creationPath : path.slice(0, -1);
    let nextKey: string;
    if (draft.kind === 'company' || draft.kind === 'branch') {
      const current = !creation && selected && 'group' in selected ? selected.group : undefined;
      const parentId = creation?.parentId ?? (current?.kind === 'branch' ? current.parentId : undefined);
      if (draft.kind === 'branch' && !parentId) return 'Choose a parent company for this branch.';
      const result = saveOrganizationGroup(draft.kind === 'branch' ? { ...draft, parentId: parentId! } : draft, current?.id);
      if ('error' in result) return result.error;
      nextKey = groupKey(result.id);
    } else {
      const current = !creation && selected && 'path' in selected ? selected.path : undefined;
      const parent = creation?.parent;
      const result = saveOrganizationUnit(draft, current ? { current } : { parent, parentId: creation?.parentId });
      if (result) return result;
      nextKey = unitKey(childPath(current ? parentPath(current) : parent, draft.name));
    }
    setExpanded(previous => new Set([...previous, ...ancestors.map(node => node.key), ...(previous.has(selectedKey) && !creation ? [nextKey] : [])]));
    toast(creation ? 'Organization entry added.' : 'Organization entry updated.');
    select(nextKey);
    return null;
  }

  function remove(node: TreeNode) {
    const result = 'group' in node ? removeOrganizationGroup(node.group.id) : removeOrganizationUnit(node.path);
    if (!result) {
      select(path[path.length - 2]?.key ?? groupKey(primaryCompanyId));
      toast('Organization entry deleted.');
    }
    return result;
  }

  function add(target: Creation) {
    setCreation(target);
    setRevision(previous => previous + 1);
  }

  return <div className="mb-6 grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)]">
    <section aria-label="Organization tree" className="panel min-w-0">
      <div className="border-b border-line p-4"><h2 className="panel-title">Organization tree</h2></div>
      <div className="max-h-[31rem] overflow-auto p-3">
        {nodes.length ? <TreeBranches nodes={nodes} selected={selected?.key} expanded={expanded} onSelect={select}
          onToggle={key => setExpanded(current => {
            const next = new Set(current);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
          })} /> : <p className="p-2 text-sm text-muted">No companies to display.</p>}
      </div>
      {isWorkspaceAdmin && <div className="flex flex-wrap gap-2 border-t border-line p-4">
        <Button type="button" size="sm" onClick={() => add({ level: 'company' })}>Add company</Button>
        <Button type="button" size="sm" variant="outline" disabled={!selected} onClick={() => selected && add(sameLevel(selected))}>Add same level</Button>
        <Button type="button" size="sm" variant="outline" disabled={!child} onClick={() => child && add(child)}>Add child</Button>
      </div>}
    </section>
    <section className="panel min-w-0 p-4 sm:p-5" aria-label="Organization detail">
      {isWorkspaceAdmin && (creation || selected) ? <>
        <OrganizationRecordForm key={revision} unit={creation ? undefined : selected} creation={creation} parentName={parentName}
          onSave={save} onCancel={() => select(selectedKey)}
          onDelete={!creation && selected && selected.key !== groupKey(primaryCompanyId) ? () => setDeleting(selected) : undefined} />
        {!creation && selected && 'path' in selected && <OrganizationStaffAssignment key={selected.key} path={selected.path} />}
      </> : selected ? <OrganizationUnitDetails node={selected} /> : <p className="text-sm text-muted">Select an organization entry to view its details.</p>}
    </section>
    {deleting && <ProfileRemoveDialog open onOpenChange={open => { if (!open) setDeleting(undefined); }}
      title={'Delete ' + levels[deleting.level].toLowerCase()} description={'Delete ' + deleting.name + ' from the organization?'}
      removeLabel="Delete" onRemove={() => remove(deleting)} />}
  </div>;
}
