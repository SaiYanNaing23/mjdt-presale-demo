import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, ChevronRight, Folder, FolderOpen, Link2, Plus } from 'lucide-react';
import { Badge, Button, EmptyState } from '../components/ui';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { destinations, siteMenuModules } from '../navigation';
import { useStore } from '../store';
import {
  listSystemApplications, listSystemMenuGroups, listSystemMenuLinks, listSystemMenuRoots, listSystemMenuTargets,
  type SystemAdminSite, type SystemMenuDraft,
} from '../systemAdminSite';
import { ProfileRemoveDialog } from './EmployeeProfileEditor';

export { SystemAdminApplicationPage } from './SystemAdminApplications';
export { SystemAdminMenuGroupingPage } from './SystemAdminMenuGrouping';

type Application = ReturnType<typeof listSystemApplications>[number];
type MenuRoot = ReturnType<typeof listSystemMenuRoots>[number];
type MenuLink = ReturnType<typeof listSystemMenuLinks>[number];
type MenuGroup = ReturnType<typeof listSystemMenuGroups>[number];
type MenuEntryDraft = SystemMenuDraft & { parentId?: string };
const editableBuiltInLinks = new Set(listSystemMenuTargets(siteMenuModules).map(item => item.key));

type Node = (
  | { kind: 'root'; root: MenuRoot }
  | { kind: 'group'; group: MenuGroup }
  | { kind: 'link'; link: MenuLink }
) & { id: string; label: string; module: string; hidden?: boolean; children?: Node[] };

function menuTree(site: SystemAdminSite, applications: Application[]): Node[] {
  const groups = listSystemMenuGroups(siteMenuModules, site);
  const roots = listSystemMenuRoots(siteMenuModules, site, applications).map(root => {
    const definition = siteMenuModules.find(module => module.label === root.id);
    const links = listSystemMenuLinks(root.id, definition?.links ?? [], site, applications).filter(link =>
      !link.shortcut && (!definition?.links.find(item => item.path === link.originalPath)?.hidden || !link.builtIn));
    const programNode = (link: MenuLink): Node => ({ kind: 'link', id: link.id, label: link.label, module: root.id, hidden: link.hidden, link });
    const sections = groups.filter(group => group.module === root.id).map((group): Node => ({
      kind: 'group', id: group.id, label: group.name, module: root.id, group,
      children: links.filter(link => link.groupId === group.id || (!link.groupId && link.section === group.name)).map(programNode),
    }));
    const children = [
      ...links.filter(link => !link.groupId && !link.section).map(link => ({ node: programNode(link), order: link.order })),
      ...sections.flatMap(node => node.kind === 'group' ? [{ node, order: node.group.order ?? Number.MAX_SAFE_INTEGER }] : []),
    ].sort((a, b) => a.order - b.order).map(item => item.node);
    return { kind: 'root' as const, id: root.id, label: root.label, module: root.id, hidden: root.hidden, root, children };
  });
  const byId = new Map(roots.map(node => [node.id, node]));
  for (const node of roots) {
    const parent = node.root.parentId && byId.get(node.root.parentId);
    if (parent) parent.children.push(node);
  }
  return roots.filter(node => !node.root.parentId || !byId.has(node.root.parentId));
}

function findNode(nodes: readonly Node[], id: string): Node | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    const nested = node.children && findNode(node.children, id);
    if (nested) return nested;
  }
}

function siblingsOf(nodes: readonly Node[], id: string): readonly Node[] {
  if (nodes.some(node => node.id === id)) return nodes;
  for (const node of nodes) {
    const siblings = node.children && siblingsOf(node.children, id);
    if (siblings?.length) return siblings;
  }
  return [];
}

function editableNode(node: Node) {
  switch (node.kind) {
    case 'root': return node.id !== 'Settings';
    case 'group': return !node.group.builtIn;
    case 'link': return !node.link.builtIn || editableBuiltInLinks.has(node.id);
  }
}

function TreeNodes({ nodes, selectedId, expanded, toggle, select }: {
  nodes: readonly Node[];
  selectedId: string;
  expanded: ReadonlySet<string>;
  toggle: (id: string) => void;
  select: (node: Node) => void;
}) {
  return <ul className="space-y-1" aria-label="Menu entries">{nodes.map(node => {
    const open = expanded.has(node.id);
    const hasChildren = Boolean(node.children?.length);
    const Icon = node.kind === 'link' ? Link2 : open ? FolderOpen : Folder;
    return <li key={node.id}>
      <div className="flex items-start gap-1">
        {hasChildren ? <button type="button" className="grid size-8 shrink-0 place-items-center rounded-md text-muted hover:bg-brand-light hover:text-brand"
          aria-expanded={open} aria-label={`${open ? 'Collapse' : 'Expand'} ${node.label}`} onClick={() => toggle(node.id)}>
          <ChevronRight size={15} className={open ? 'rotate-90' : undefined} aria-hidden="true" />
        </button> : <span className="w-8 shrink-0" />}
        <button type="button" aria-pressed={node.id === selectedId} onClick={() => select(node)}
          className="flex min-h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-semibold text-ink hover:bg-background aria-pressed:bg-brand-light aria-pressed:text-brand">
          <Icon size={15} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{node.label}</span>
          {node.hidden && <span className="ml-auto text-xs font-normal text-muted" aria-hidden="true">Hidden</span>}
        </button>
      </div>
      {open && hasChildren && <div className="ml-4 border-l border-line pl-1">
        <TreeNodes nodes={node.children ?? []} selectedId={selectedId} expanded={expanded} toggle={toggle} select={select} />
      </div>}
    </li>;
  })}</ul>;
}

function MenuEntry({ initial, selected, groups, applications, parentLabel, save, cancel, remove }: {
  initial: MenuEntryDraft;
  selected?: Node;
  groups: readonly MenuGroup[];
  applications: readonly Application[];
  parentLabel?: string;
  save: (draft: MenuEntryDraft) => string | null;
  cancel: () => void;
  remove?: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState('');
  const root = draft.module === '';
  const group = selected?.kind === 'group';
  const builtIn = selected?.kind === 'root' ? selected.root.builtIn : selected?.kind === 'link' && selected.link.builtIn;
  const defaultParent = selected?.kind === 'root' ? selected.root.defaultParentId : undefined;
  const selectedApplication = applications.find(item => item.id === draft.applicationId);
  const applicationRequired = !root || Boolean(initial.applicationId && builtIn);
  const applicationOptions = applications.map(item => ({ value: item.id, label: `${item.name} · ${/^https?:\/\//u.test(item.path) ? item.path : `#/${item.path}`}` }));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(save(draft) ?? '');
  }

  return <section className="panel min-w-0 p-4 sm:p-5" aria-label="Menu entry">
    <h2 className="panel-title mb-4">{selected ? selected.kind === 'group' ? 'Edit submenu' : 'Edit menu' : root ? 'Add main menu' : 'Add child menu'}</h2>
    <form onSubmit={submit} className="grid gap-4">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <label className="field">{group ? 'Submenu name' : 'Menu name'}
        <Input required maxLength={100} value={draft.name} onChange={event => setDraft({ ...draft, name: event.currentTarget.value })} />
      </label>
      {!builtIn && <label className="field">Description
        <textarea className="input min-h-20 resize-y" maxLength={300} value={draft.description}
          onChange={event => setDraft({ ...draft, description: event.currentTarget.value })} />
      </label>}
      {defaultParent && <SearchableComboboxField id="system-menu-parent" label="Parent menu"
        options={[{ value: defaultParent, label: parentLabel ?? defaultParent }, { value: '', label: 'Top level' }]}
        value={draft.parentId ?? ''} onValueChange={parentId => setDraft({ ...draft, parentId })} />}
      {!group && !root && groups.length > 0 && <SearchableComboboxField id="system-menu-submenu" label="Submenu"
        options={[{ value: '', label: builtIn ? 'Default placement' : 'No submenu' }, ...groups.map(item => ({ value: item.id, label: item.name }))]}
        value={draft.groupId ?? ''} onValueChange={groupId => setDraft({ ...draft, groupId })} />}
      {!group && <>
        <SearchableComboboxField id="system-menu-application" label="Application" required={applicationRequired}
          options={applicationRequired ? applicationOptions : [{ value: '', label: 'No application' }, ...applicationOptions]}
          value={draft.applicationId ?? ''} onValueChange={applicationId => setDraft({ ...draft, applicationId })} />
        {selectedApplication && <p className="-mt-2 text-xs text-ink/70 [overflow-wrap:anywhere]">{selectedApplication.path}</p>}
        <div className="flex items-center gap-2">
          <Checkbox id="system-menu-hidden" checked={draft.hidden} onCheckedChange={hidden => setDraft({ ...draft, hidden: hidden === true })} />
          <label htmlFor="system-menu-hidden" className="text-sm font-semibold">No show</label>
        </div>
      </>}
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        <Button type="submit">{group ? 'Save submenu' : selected ? 'Update menu' : 'Save menu'}</Button>
        {remove && <Button type="button" variant="danger" onClick={remove}>{group ? 'Delete submenu' : 'Delete menu'}</Button>}
        <Button type="button" variant="ghost" onClick={cancel}>Cancel</Button>
      </div>
    </form>
  </section>;
}

export function SystemAdminMenuPage() {
  const {
    systemAdminSite, saveSystemMenu, removeSystemMenu, moveSystemMenu, saveSystemMenuOverride,
    saveSystemMenuRootOverride, saveSystemMenuGroup, removeSystemMenuGroup, toast,
  } = useStore();
  const [selectionId, setSelectionId] = useState('');
  const [adding, setAdding] = useState<'main' | 'child' | null>(null);
  const [revision, setRevision] = useState(0);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [removing, setRemoving] = useState<Node | null>(null);
  const applications = listSystemApplications(destinations, systemAdminSite);
  const roots = menuTree(systemAdminSite, applications);
  const current = findNode(roots, selectionId);
  const selected = adding ? undefined : current;
  const stored = selected ? systemAdminSite.menus.find(item => item.id === selected.id) : undefined;
  const module = adding === 'main' || selected?.kind === 'root' ? '' : current?.module ?? '';
  const groups = listSystemMenuGroups(siteMenuModules, systemAdminSite).filter(group => group.module === module);
  const record = selected?.kind === 'root' ? systemAdminSite.rootOverrides[selected.id] : undefined;
  const initial: MenuEntryDraft = {
    name: selected?.label ?? '',
    description: selected?.kind === 'group' ? selected.group.description : stored?.description ?? '',
    module,
    groupId: selected?.kind === 'link' ? selected.link.groupId : adding === 'child' && current?.kind === 'group' ? current.id : undefined,
    applicationId: selected?.kind === 'link' ? selected.link.applicationId
      : selected?.kind === 'root' ? stored?.applicationId ?? record?.applicationId ??
        (selected.root.path ? `route:${selected.root.path}` : undefined) : undefined,
    hidden: selected?.hidden ?? false,
    order: stored?.order,
    parentId: selected?.kind === 'root' && selected.root.defaultParentId ? selected.root.parentId ?? '' : undefined,
  };
  const parentLabel = selected?.kind === 'root' && selected.root.defaultParentId
    ? findNode(roots, selected.root.defaultParentId)?.label : undefined;
  const siblings = current ? siblingsOf(roots, current.id).filter(node => node.kind === current.kind && editableNode(node)) : [];
  const siblingIndex = current ? siblings.findIndex(node => node.id === current.id) : -1;
  const removable = selected && (selected.kind === 'root' ? !selected.root.builtIn
    : selected.kind === 'group' ? !selected.group.builtIn : !selected.link.builtIn);
  const editable = !selected || editableNode(selected);

  function select(node: Node) {
    setSelectionId(node.id);
    setAdding(null);
    if (node.children?.length) setExpanded(current => new Set([...current, node.id]));
  }

  function save(draft: MenuEntryDraft) {
    let error: string | null;
    if (selected?.kind === 'group') {
      error = saveSystemMenuGroup({ name: draft.name, module: draft.module, description: draft.description }, selected.id);
    } else if (selected?.kind === 'root' && selected.root.builtIn) {
      error = saveSystemMenuRootOverride(selected.id, { ...record, label: draft.name, hidden: draft.hidden,
        applicationId: draft.applicationId, parentId: draft.parentId });
    } else if (selected?.kind === 'link' && selected.link.builtIn) {
      error = saveSystemMenuOverride(selected.id, { ...systemAdminSite.menuOverrides[selected.id],
        label: draft.name, hidden: draft.hidden, applicationId: draft.applicationId, groupId: draft.groupId });
    } else {
      error = saveSystemMenu(draft, selected?.id);
    }
    if (error) return error;
    toast(selected ? 'Menu updated.' : 'Menu added.');
    if (adding === 'child' && current) setExpanded(prev => new Set([...prev, current.id]));
    setAdding(null);
    return null;
  }

  function move(direction: 'up' | 'down') {
    if (!current) return;
    const error = moveSystemMenu(current.id, direction);
    if (error) toast(error);
  }

  return <>
    <div className="page-heading flex-wrap"><h1 className="page-title">Menus Entry</h1></div>
    <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
      <section className="panel min-w-0" aria-label="Menu tree">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
          <h2 className="panel-title">Menu tree</h2>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" disabled={siblingIndex <= 0} onClick={() => move('up')}>
              <ArrowUp size={14} aria-hidden="true" />Up
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={siblingIndex < 0 || siblingIndex >= siblings.length - 1} onClick={() => move('down')}>
              <ArrowDown size={14} aria-hidden="true" />Down
            </Button>
          </div>
        </div>
        <div className="max-h-[27rem] overflow-auto p-3">
          <TreeNodes nodes={roots} selectedId={selectionId} expanded={expanded} select={select} toggle={id => setExpanded(current => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          })} />
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line p-4">
          <Button type="button" onClick={() => setAdding('main')}><Plus size={16} aria-hidden="true" />Add main menu</Button>
          <Button type="button" variant="outline" disabled={!current || current.kind === 'link'}
            onClick={() => setAdding('child')}>Add child menu</Button>
        </div>
      </section>
      {(adding || selected) && editable ? <MenuEntry key={`${adding ?? selected?.id}:${revision}`} initial={initial} selected={selected}
        groups={groups} applications={applications} parentLabel={parentLabel} save={save} cancel={() => {
          if (adding) setAdding(null);
          else setRevision(current => current + 1);
        }} remove={removable ? () => setRemoving(selected) : undefined} /> :
        <section className="panel p-4" aria-label="Menu entry">
          {selected?.kind === 'group' ? <div className="space-y-3">
            <h2 className="panel-title">{selected.label}</h2>
            <Badge tone="gray">Built-in submenu</Badge>
            <p className="text-sm text-ink/70">Add a child menu here or manage its application links in Menu Grouping.</p>
          </div> : <EmptyState title="Choose a menu" description="Select one in the tree or add a main menu." />}
        </section>}
    </div>
    {removing && <ProfileRemoveDialog open onOpenChange={open => { if (!open) setRemoving(null); }}
      title={removing.kind === 'group' ? 'Delete submenu' : 'Delete menu'}
      description={removing.kind === 'group' ? `Remove ${removing.label} from workspace navigation?` : `Delete ${removing.label} from workspace navigation?`}
      removeLabel={removing.kind === 'group' ? 'Delete submenu' : 'Delete menu'} onRemove={() => {
        const error = removing.kind === 'group' ? removeSystemMenuGroup(removing.id) : removeSystemMenu(removing.id);
        if (!error) {
          setSelectionId('');
          toast('Menu deleted.');
        }
        return error;
      }} />}
  </>;
}
