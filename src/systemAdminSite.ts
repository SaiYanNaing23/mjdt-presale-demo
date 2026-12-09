export type SystemMenuLink = {
  label: string;
  path: string;
  section?: string;
  searchLabel?: string;
  shortcut?: boolean;
  hidden?: boolean;
};

export type SystemMenuModule = { label: string; path?: string; links: readonly SystemMenuLink[]; defaultParentId?: string };

export type SystemMenuOverride = {
  label?: string;
  hidden?: boolean;
  groupId?: string;
  order?: number;
  applicationId?: string;
};

export type SystemMenuRootOverride = Omit<SystemMenuOverride, 'groupId'> & { parentId?: string };
export type SystemMenuGroupDraft = { module: string; name: string; description: string; order?: number };
export type SystemMenuGroup = SystemMenuGroupDraft & { id: string; createdAt: string; updatedAt?: string };
export type SystemApplicationDraft = { name: string; path: string };
export type SystemApplication = SystemApplicationDraft & { id: string; createdAt: string; updatedAt?: string };
export type SystemApplicationOption = Omit<SystemApplication, 'createdAt'> & { builtIn: boolean; createdAt?: string };
export type SystemMenuDraft = {
  name: string;
  description: string;
  module: string;
  groupId?: string;
  applicationId?: string;
  hidden: boolean;
  order?: number;
};
export type SystemMenu = SystemMenuDraft & { id: string; order: number; createdAt: string; updatedAt?: string; generated?: true };
export type SystemMenuRoot = {
  id: string; label: string; path?: string; hidden: boolean; order: number; builtIn: boolean;
  parentId?: string; defaultParentId?: string;
};
export type SystemMenuLinkEntry = SystemMenuLink & {
  id: string;
  originalPath: string;
  applicationId?: string;
  groupId?: string;
  order: number;
  builtIn: boolean;
};
export type SystemAdminSite = {
  menuOverrides: Record<string, SystemMenuOverride>;
  rootOverrides: Record<string, SystemMenuRootOverride>;
  menuGroups: SystemMenuGroup[];
  applications: SystemApplication[];
  menus: SystemMenu[];
};

export const emptySystemAdminSite: SystemAdminSite = { menuOverrides: {}, rootOverrides: {}, menuGroups: [], applications: [], menus: [] };

const previousRecruitmentMenuPaths: Partial<Record<string, string>> = {
  'recruitment/requisitions': 'recruitment',
  'recruitment/first-interviews': 'recruitment/interviews',
  'recruitment/medical-checks': 'recruitment/medical',
};

const protectedPaths = new Set(['settings', 'settings/system-admin', ...['menu', 'application', 'menu-grouping', 'resource-text']
  .map(view => `settings/system-admin/${view}`)]);

function isEditableSystemMenuLink(moduleLabel: string, link: SystemMenuLink) {
  return Boolean(moduleLabel && !protectedPaths.has(link.path) && !link.hidden && !link.shortcut && !link.path.endsWith('/management'));
}

export function systemMenuTargetKey(moduleLabel: string, path: string) {
  return `${moduleLabel}:${path}`;
}

export function listSystemMenuTargets(modules: readonly SystemMenuModule[]) {
  return modules.flatMap(module => module.links.flatMap((link, index) => isEditableSystemMenuLink(module.label, link)
    ? [{ ...link, module: module.label, key: systemMenuTargetKey(module.label, link.path), order: index + 1 }]
    : []));
}

function menuOverride(moduleLabel: string, link: SystemMenuLink, settings: SystemAdminSite) {
  return isEditableSystemMenuLink(moduleLabel, link) ? settings.menuOverrides[systemMenuTargetKey(moduleLabel, link.path)] : undefined;
}

export function presentSystemMenuLink<T extends SystemMenuLink>(moduleLabel: string, link: T, settings: SystemAdminSite,
  applications: readonly SystemApplicationOption[] = [], groups: readonly SystemMenuGroup[] = settings.menuGroups) {
  const override = menuOverride(moduleLabel, link, settings);
  if (!override) return link;
  const group = groups.find(item => item.id === override.groupId && item.module === moduleLabel);
  return {
    ...link,
    label: override.label ?? link.label,
    path: applications.find(item => item.id === override.applicationId)?.path ?? link.path,
    searchLabel: override.label ?? link.searchLabel,
    section: group?.name ?? link.section,
    hidden: Boolean(link.hidden || override.hidden),
  };
}

const cleanText = (value: string) => value.normalize('NFC').trim();
const comparable = (value: string) => cleanText(value).toLowerCase();
const validMenuOrder = (value: unknown): value is number => typeof value === 'number'
  && Number.isSafeInteger(value) && value >= 1 && value <= 10000;

export function prepareSystemMenuOverride(draft: SystemMenuOverride, moduleLabel: string, groups: readonly SystemMenuGroup[],
  applications: readonly SystemApplicationOption[] = []) {
  const label = typeof draft.label === 'string' ? cleanText(draft.label) : '';
  if (label.length > 100) return 'Use up to 100 characters for the menu label.';
  if (draft.order !== undefined && !validMenuOrder(draft.order)) return 'Use a whole sort order between 1 and 10,000.';
  if (draft.groupId && !groups.some(group => group.id === draft.groupId && group.module === moduleLabel)) {
    return 'Choose a menu grouping from this application.';
  }
  if (draft.applicationId && !applications.some(application => application.id === draft.applicationId)) return 'Choose an available application.';
  return {
    ...(label ? { label } : {}),
    ...(draft.hidden ? { hidden: true } : {}),
    ...(draft.groupId ? { groupId: draft.groupId } : {}),
    ...(draft.applicationId ? { applicationId: draft.applicationId } : {}),
    ...(draft.order === undefined ? {} : { order: draft.order }),
  } satisfies SystemMenuOverride;
}

export function prepareSystemMenuGroup(draft: SystemMenuGroupDraft, modules: readonly SystemMenuModule[], groups: readonly SystemMenuGroup[], id?: string,
  menus: readonly SystemMenu[] = []) {
  const module = modules.find(item => item.label === draft.module);
  const customRoot = menus.find(item => item.id === draft.module && !item.module);
  const name = typeof draft.name === 'string' ? cleanText(draft.name) : '';
  const description = typeof draft.description === 'string' ? cleanText(draft.description) : '';
  if (!module && !customRoot) return 'Choose an available main menu.';
  if (!name || name.length > 100) return 'Enter a grouping name with up to 100 characters.';
  if (description.length > 300) return 'Use up to 300 characters for the description.';
  const key = comparable(name);
  if (draft.order !== undefined && !validMenuOrder(draft.order)) return 'Use a whole sort order between 1 and 10,000.';
  if (module?.links.some(link => link.section && comparable(link.section) === key)
    || groups.some(group => group.id !== id && group.module === draft.module && comparable(group.name) === key)) {
    return 'That menu grouping name is already used in this main menu.';
  }
  return { module: draft.module, name, description, ...(draft.order === undefined ? {} : { order: draft.order }) };
}

export function normalizeSystemApplicationPath(rawPath: string) {
  const input = rawPath.trim();
  if (!input || input.length > 2048 || /[\\\x00-\x20\x7f]/.test(input)) return undefined;
  if (/^https?:\/\//i.test(input)) {
    try {
      const url = new URL(input);
      return url.hostname && !url.username && !url.password && url.href.length <= 2048 ? url.href : undefined;
    } catch {
      return undefined;
    }
  }

  const path = input.replace(/^#?\//, '');
  const [pathname] = path.split('?');
  if (!/^[\w~-][\w.~-]*(\/[\w~-][\w.~-]*)*$/.test(pathname) || path.includes('#')) return undefined;
  return path;
}

export function listSystemApplications(destinations: readonly SystemMenuLink[], site: SystemAdminSite): SystemApplicationOption[] {
  const builtIn = new Map<string, SystemApplicationOption>();
  for (const destination of destinations) {
    if (!builtIn.has(destination.path)) {
      const id = `route:${destination.path}`;
      builtIn.set(destination.path, { id, name: destination.searchLabel ?? destination.label, path: destination.path, builtIn: true, ...builtInMenuDates });
    }
  }
  return [...builtIn.values(), ...site.applications.map(application => ({ ...application, builtIn: false }))];
}

export function prepareSystemApplication(draft: SystemApplicationDraft, applications: readonly SystemApplicationOption[], id?: string) {
  const name = typeof draft.name === 'string' ? cleanText(draft.name) : '';
  const path = typeof draft.path === 'string' ? normalizeSystemApplicationPath(draft.path) : undefined;
  if (!name || name.length > 100) return 'Enter an application name of 1 to 100 characters.';
  if (!path) return 'Enter a workspace route or a valid HTTP or HTTPS URL.';
  if (applications.some(item => item.id !== id && comparable(item.name) === comparable(name))) return 'That application name is already in use.';
  return { name, path };
}

function systemMenuGroupKey(module: string, section: string) {
  return `section:${JSON.stringify([module, section])}`;
}

const builtInMenuDates = { createdAt: '2026-10-01T09:00:00+06:30', updatedAt: '2026-11-16T09:00:00+06:30' };

function builtInMenuGroups(module: string, links: readonly SystemMenuLink[]) {
  const groups = new Map<string, SystemMenuGroup>();
  links.forEach(({ section }, index) => {
    if (section && !groups.has(section)) {
      const id = systemMenuGroupKey(module, section);
      groups.set(section, { id, module, name: section, description: `${section} in ${module}`, ...builtInMenuDates, order: index + 1 });
    }
  });
  return [...groups.values()];
}

export function listSystemMenuGroups(modules: readonly SystemMenuModule[], site: SystemAdminSite) {
  return [
    ...modules.flatMap(({ label, links }) => builtInMenuGroups(label, links).map(group => ({ ...group, builtIn: true }))),
    ...site.menuGroups.map(group => ({ ...group, builtIn: false }))
      .sort((left, right) => (left.order ?? 10000) - (right.order ?? 10000)),
  ];
}

export function listSystemMenuRoots(modules: readonly SystemMenuModule[], site: SystemAdminSite,
  applications: readonly SystemApplicationOption[] = []): SystemMenuRoot[] {
  return [
    ...modules.map(({ label, path, defaultParentId }, index) => {
      const override = label === 'Settings' ? undefined : site.rootOverrides[label];
      return {
        id: label, label: override?.label ?? label, hidden: Boolean(override?.hidden), order: override?.order ?? index + 1,
        path: applications.find(item => item.id === override?.applicationId)?.path ?? path, builtIn: true,
        defaultParentId, parentId: (override?.parentId ?? defaultParentId) || undefined,
      };
    }),
    ...site.menus.filter(menu => !menu.module).map(menu => ({
      id: menu.id, label: menu.name, hidden: menu.hidden, order: menu.order,
      path: applications.find(item => item.id === menu.applicationId)?.path, builtIn: false,
    })),
  ].sort((left, right) => left.order - right.order);
}

export function listSystemMenuLinks(moduleId: string, links: readonly SystemMenuLink[], site: SystemAdminSite,
  applications: readonly SystemApplicationOption[]): SystemMenuLinkEntry[] {
  const groups = [...builtInMenuGroups(moduleId, links), ...site.menuGroups.filter(group => group.module === moduleId)];
  const byId = new Map(groups.map(group => [group.id, group]));
  const byName = new Map(groups.map(group => [group.name, group]));
  const choices = new Map(applications.map(application => [application.id, application]));
  const baseLinks = links.map((link, index) => {
    const override = menuOverride(moduleId, link, site);
    return {
      ...presentSystemMenuLink(moduleId, link, site, applications, groups),
      id: systemMenuTargetKey(moduleId, link.path), originalPath: link.path, builtIn: true,
      order: override?.order ?? index + 1, applicationId: override?.applicationId ?? `route:${link.path}`,
      groupId: override?.groupId ?? byName.get(link.section ?? '')?.id,
    };
  });
  const customLinks = site.menus.flatMap(menu => {
    if (menu.module !== moduleId || !menu.applicationId) return [];
    const application = choices.get(menu.applicationId);
    if (!application) return [];
    return [{
      id: menu.id, label: menu.name, path: application.path, originalPath: application.path, section: byId.get(menu.groupId ?? '')?.name,
      groupId: menu.groupId, applicationId: menu.applicationId, hidden: menu.hidden, order: menu.order, builtIn: false,
    }];
  });
  return [...baseLinks, ...customLinks].sort((left, right) => {
    const groupOrder = (item: SystemMenuLinkEntry) => site.menuGroups.find(group => group.id === item.groupId)?.order ?? item.order;
    return groupOrder(left) - groupOrder(right) || left.order - right.order;
  });
}

export function prepareSystemMenuRootOverride(draft: SystemMenuRootOverride, root: SystemMenuRoot,
  applications: readonly SystemApplicationOption[]) {
  if (!root.builtIn || root.id === 'Settings') return 'This main menu is fixed.';
  const { label, hidden, order, applicationId, parentId } = draft;
  if (parentId !== undefined && (!root.defaultParentId || (parentId !== '' && parentId !== root.defaultParentId))) {
    return 'Choose an available parent menu.';
  }
  const prepared = prepareSystemMenuOverride({ label, hidden, order, applicationId }, root.id, [], applications);
  if (typeof prepared === 'string') return prepared;
  return { ...prepared, ...(parentId === '' ? { parentId } : {}) } satisfies SystemMenuRootOverride;
}

export function prepareSystemMenu(draft: SystemMenuDraft, modules: readonly SystemMenuModule[], site: SystemAdminSite,
  applications: readonly SystemApplicationOption[], id?: string) {
  const name = typeof draft.name === 'string' ? cleanText(draft.name) : '';
  const description = typeof draft.description === 'string' ? cleanText(draft.description) : '';
  const module = draft.module;
  if (!name || name.length > 100) return 'Enter a menu name of 1 to 100 characters.';
  if (description.length > 300) return 'Use up to 300 characters for the description.';
  if (draft.order !== undefined && !validMenuOrder(draft.order)) return 'Use a whole sort order between 1 and 10,000.';
  if (draft.applicationId && !applications.some(application => application.id === draft.applicationId)) return 'Choose an available application.';
  const mainMenus = listSystemMenuRoots(modules, site, applications);
  const existing = site.menus.find(menu => menu.id === id);
  if (existing && !existing.module && module && (site.menus.some(menu => menu.module === id) || site.menuGroups.some(group => group.module === id))) {
    return 'Move or remove this main menu’s submenus and links before changing its parent.';
  }
  if (!module) {
    if (draft.groupId) return 'Choose a main menu before assigning a submenu.';
    if (mainMenus.some(root => root.id !== id && comparable(root.label) === comparable(name))) return 'That main menu name is already in use.';
  } else {
    const root = mainMenus.find(menu => menu.id === module && menu.id !== id);
    if (!root) return 'Choose an available main menu.';
    if (!draft.applicationId) return 'Choose an application for the menu link.';
    if (draft.groupId && !listSystemMenuGroups(modules, site).some(group => group.id === draft.groupId && group.module === module)) {
      return 'Choose a submenu from this main menu.';
    }
  }

  const baseOrder = modules.find(menu => menu.label === module)?.links.length ?? 0;
  const siblings = module ? site.menus.filter(item => item.module === module) : mainMenus;
  const order = draft.order ?? Math.min(10000, Math.max(baseOrder, ...siblings.map(item => item.order)) + 1);
  return { name, description, module, order, groupId: draft.groupId || undefined, applicationId: draft.applicationId || undefined, hidden: Boolean(draft.hidden) };
}

export function restoreSystemAdminSite(saved: unknown, modules: readonly SystemMenuModule[], destinations?: readonly SystemMenuLink[]): SystemAdminSite {
  if (!saved || typeof saved !== 'object') return emptySystemAdminSite;
  const values = saved as Partial<SystemAdminSite>;
  const site: SystemAdminSite = { menuOverrides: {}, rootOverrides: {}, menuGroups: [], applications: [], menus: [] };
  const routes = destinations ?? modules.flatMap(module => module.path
    ? [{ label: module.label, path: module.path }, ...module.links] : module.links);
  if (Array.isArray(values.applications)) for (const item of values.applications) {
    if (!validStoredRecord(item, site.applications) || item.id.startsWith('route:')) continue;
    const prepared = prepareSystemApplication(item, listSystemApplications(routes, site));
    if (typeof prepared !== 'string') site.applications.push(storedRecord(item, prepared));
  }
  const applications = listSystemApplications(routes, site);
  if (values.rootOverrides && typeof values.rootOverrides === 'object') for (const root of listSystemMenuRoots(modules, site)) {
    const draft = values.rootOverrides[root.id];
    if (!draft || typeof draft !== 'object') continue;
    const applicationId = applications.some(item => item.id === draft.applicationId) ? draft.applicationId : undefined;
    const parentId = root.defaultParentId && (draft.parentId === '' || draft.parentId === root.defaultParentId) ? draft.parentId : undefined;
    const prepared = prepareSystemMenuRootOverride({ ...draft, applicationId, parentId }, root, applications);
    if (typeof prepared !== 'string' && Object.keys(prepared).length) site.rootOverrides[root.id] = prepared;
  }
  const savedMenus = Array.isArray(values.menus) ? values.menus : [];
  function restoreMenu(menu: SystemMenu) {
    if (!validStoredRecord(menu, site.menus) || typeof menu.module !== 'string' || modules.some(module => module.label === menu.id)) return;
    const applicationId = applications.some(item => item.id === menu.applicationId) ? menu.applicationId : undefined;
    const prepared = prepareSystemMenu({ ...menu, applicationId }, modules, site, applications);
    if (typeof prepared !== 'string') site.menus.push({ ...storedRecord(menu, prepared), ...(menu.generated === true ? { generated: true } : {}) });
  }
  savedMenus.filter(menu => menu && !menu.module).forEach(restoreMenu);
  if (Array.isArray(values.menuGroups)) for (const group of values.menuGroups) {
    if (!validStoredRecord(group, site.menuGroups) || group.id.startsWith('section:')) continue;
    const prepared = prepareSystemMenuGroup(group, modules, site.menuGroups, undefined, site.menus);
    if (typeof prepared !== 'string') site.menuGroups.push(storedRecord(group, prepared));
  }
  const groups = listSystemMenuGroups(modules, site);
  if (values.menuOverrides && typeof values.menuOverrides === 'object') {
    for (const target of listSystemMenuTargets(modules)) {
      const previousPath = previousRecruitmentMenuPaths[target.path];
      const draft = values.menuOverrides[target.key] ?? (previousPath
        ? values.menuOverrides[systemMenuTargetKey(target.module, previousPath)] : undefined);
      if (!draft || typeof draft !== 'object') continue;
      const applicationId = applications.some(item => item.id === draft.applicationId) ? draft.applicationId : undefined;
      const groupId = groups.some(group => group.id === draft.groupId && group.module === target.module) ? draft.groupId : undefined;
      const prepared = prepareSystemMenuOverride({ ...draft, applicationId, groupId }, target.module, groups, applications);
      if (typeof prepared !== 'string' && Object.keys(prepared).length) site.menuOverrides[target.key] = prepared;
    }
  }
  savedMenus.filter(menu => menu?.module).forEach(menu => {
    if (menu.module !== 'Attendance') return restoreMenu(menu);
    const group = groups.find(item => item.builtIn && ['Leave', 'Overtime'].includes(item.module)
      && menu.groupId === systemMenuGroupKey('Attendance', item.name));
    restoreMenu(group ? { ...menu, module: group.module, groupId: group.id } : menu);
  });
  return site;
}

type StoredRecord = { id: string; createdAt: string; updatedAt?: string };
function validStoredRecord(item: StoredRecord, records: readonly StoredRecord[]) {
  return item && typeof item.id === 'string' && Boolean(item.id) && item.id.length <= 3000
    && typeof item.createdAt === 'string' && Number.isFinite(Date.parse(item.createdAt)) && !records.some(record => record.id === item.id);
}

function storedRecord<T>(item: StoredRecord, record: T) {
  const updatedAt = typeof item.updatedAt === 'string' && Number.isFinite(Date.parse(item.updatedAt)) ? item.updatedAt : undefined;
  return { ...record, id: item.id, createdAt: item.createdAt, updatedAt };
}

export function setSystemMenuGroupApplications(groupId: string, applicationIds: readonly string[], site: SystemAdminSite,
  applications: readonly SystemApplicationOption[], now: string, modules: readonly SystemMenuModule[] = []): SystemAdminSite | string {
  const group = listSystemMenuGroups(modules, site).find(item => item.id === groupId);
  if (!group) return 'Choose an available submenu.';
  const selected = new Set(applicationIds);
  const byId = new Map(applications.map(item => [item.id, item]));
  if ([...selected].some(id => !byId.has(id))) return 'Choose available applications for this submenu.';

  const menus = site.menus.filter(menu => menu.groupId !== groupId || !menu.generated || (menu.applicationId && selected.has(menu.applicationId)));
  const base = modules.find(module => module.label === group.module);
  const existing = listSystemMenuLinks(group.module, base?.links ?? [], { ...site, menus }, applications).filter(item => item.groupId === groupId);
  const assigned = new Set(existing.map(item => item.applicationId));
  const names = new Set(existing.map(item => comparable(item.label)));
  const menuIds = new Set(menus.map(menu => menu.id));
  let order = Math.max(0, ...existing.map(item => item.order));
  for (const id of selected) {
    const application = byId.get(id);
    if (!application || assigned.has(id)) continue;
    let name = application.name.slice(0, 100);
    let serial = 2;
    while (names.has(comparable(name))) {
      const suffix = ` (${serial++})`;
      name = `${application.name.slice(0, 100 - suffix.length)}${suffix}`;
    }
    names.add(comparable(name));
    const baseId = `menu-group:${JSON.stringify([group.id, id])}`;
    let menuId = baseId;
    let duplicate = 2;
    while (menuIds.has(menuId)) menuId = `${baseId}:${duplicate++}`;
    menuIds.add(menuId);
    menus.push({ id: menuId, name, description: '', module: group.module, groupId,
      applicationId: id, hidden: false, order: Math.min(10000, ++order), createdAt: now, generated: true });
  }
  return { ...site, menus };
}

export function removeSystemMenuRecord(id: string, site: SystemAdminSite): SystemAdminSite | string {
  const record = site.menus.find(menu => menu.id === id);
  if (!record) return 'Choose an available menu.';
  if (!record.module && (site.menus.some(menu => menu.module === id) || site.menuGroups.some(group => group.module === id))) {
    return 'Move or remove this main menu’s submenus and links first.';
  }
  return { ...site, menus: site.menus.filter(menu => menu.id !== id) };
}

export function removeSystemApplications(ids: readonly string[], site: SystemAdminSite): SystemAdminSite | string {
  const selected = new Set(ids);
  if (!selected.size || [...selected].some(id => !site.applications.some(item => item.id === id))) return 'Choose registered applications to delete.';
  const links = [...site.menus, ...Object.values(site.menuOverrides), ...Object.values(site.rootOverrides)];
  if (links.some(item => item.applicationId && selected.has(item.applicationId))) return 'Remove the application’s menu assignments before deleting it.';
  return { ...site, applications: site.applications.filter(item => !selected.has(item.id)) };
}

function moveSibling<T extends { id: string }>(siblings: readonly T[], id: string, direction: 'up' | 'down') {
  const index = siblings.findIndex(item => item.id === id);
  const nextIndex = index + (direction === 'up' ? -1 : 1);
  if (index < 0 || nextIndex < 0 || nextIndex >= siblings.length) return undefined;
  const result = [...siblings];
  [result[index], result[nextIndex]] = [result[nextIndex], result[index]];
  return result;
}

export function moveSystemMenu(id: string, direction: 'up' | 'down', modules: readonly SystemMenuModule[], site: SystemAdminSite,
  applications: readonly SystemApplicationOption[]): SystemAdminSite | string {
  const boundary = 'This menu cannot move further in that direction.';
  const roots = listSystemMenuRoots(modules, site, applications);
  const selectedRoot = roots.find(root => root.id === id);
  if (selectedRoot) {
    const items = roots.filter(root => root.id !== 'Settings' && root.parentId === selectedRoot.parentId);
    const siblings = moveSibling(items, id, direction);
    if (!siblings) return boundary;
    const settingsOrder = roots.find(root => root.id === 'Settings')?.order;
    const firstOrder = selectedRoot.parentId ? items[0].order : 1;
    const orders = new Map(siblings.map((root, index) => {
      const order = firstOrder + index;
      return [root.id, !selectedRoot.parentId && settingsOrder !== undefined && order >= settingsOrder ? order + 1 : order];
    }));
    const rootOverrides = { ...site.rootOverrides };
    for (const root of siblings) if (root.builtIn) rootOverrides[root.id] = { ...rootOverrides[root.id], order: orders.get(root.id) };
    const menus = site.menus.map(menu => ({ ...menu, order: orders.get(menu.id) ?? menu.order }));
    return { ...site, menus, rootOverrides };
  }

  const group = site.menuGroups.find(item => item.id === id);
  if (group) {
    const siblings = moveSibling(site.menuGroups.filter(item => item.module === group.module)
      .sort((a, b) => (a.order ?? 10000) - (b.order ?? 10000)), id, direction);
    if (!siblings) return boundary;
    const baseOrder = modules.find(module => module.label === group.module)?.links.length ?? 0;
    const orders = new Map(siblings.map((item, index) => [item.id, Math.min(10000, baseOrder + index + 1)]));
    return { ...site, menuGroups: site.menuGroups.map(item => orders.has(item.id) ? { ...item, order: orders.get(item.id) } : item) };
  }

  const targets = listSystemMenuTargets(modules);
  const moduleId = site.menus.find(menu => menu.id === id)?.module ?? targets.find(link => link.key === id)?.module;
  if (!moduleId) return 'Choose an available menu.';
  const links = listSystemMenuLinks(moduleId, modules.find(module => module.label === moduleId)?.links ?? [], site, applications);
  const selected = links.find(link => link.id === id);
  if (!selected) return 'Choose an available menu.';
  const editable = new Set(targets.map(item => item.key));
  const items = links.filter(link => link.groupId === selected.groupId && (!link.builtIn || editable.has(link.id)));
  const siblings = moveSibling(items, id, direction);
  if (!siblings) return boundary;
  const naturalOrder = [...new Set(items.map(item => item.order))];
  const firstOrder = Math.min(items[0].order, 10001 - items.length);
  const orders = new Map(siblings.map((item, index) => [item.id, naturalOrder.length === items.length ? naturalOrder[index] : firstOrder + index]));
  const menuOverrides = { ...site.menuOverrides };
  for (const link of siblings) if (link.builtIn) menuOverrides[link.id] = { ...menuOverrides[link.id], order: orders.get(link.id) };
  const menus = site.menus.map(menu => ({ ...menu, order: orders.get(menu.id) ?? menu.order }));
  return { ...site, menus, menuOverrides };
}
