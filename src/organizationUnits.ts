import {
  normalizeDepartmentName, type Department, type Employee, type OrganizationUnitDraft, type OrganizationUnitPath,
} from './data';

export type OrganizationUnitTarget = { parent?: OrganizationUnitPath; current?: OrganizationUnitPath; parentId?: string };

export function organizationUnitAt(organization: readonly Department[], path: OrganizationUnitPath) {
  const department = organization.find(unit => unit.name === path.department);
  if (!path.team) return path.section ? undefined : department;
  const team = department?.teams?.find(unit => unit.name === path.team);
  return path.section ? team?.sections?.find(unit => unit.name === path.section) : team;
}

export function containsOrganizationPath(parent: OrganizationUnitPath, child: OrganizationUnitPath) {
  return parent.department === child.department && (!parent.team || parent.team === child.team)
    && (!parent.section || parent.section === child.section);
}

export function renameOrganizationPath(path: OrganizationUnitPath, current: OrganizationUnitPath, name: string): OrganizationUnitPath {
  if (!containsOrganizationPath(current, path)) return path;
  if (current.section) return { ...path, section: name };
  if (current.team) return { ...path, team: name };
  return { ...path, department: name };
}

function restoreUnits(value: unknown): (OrganizationUnitDraft & { children?: unknown })[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap(entry => {
    if (!entry || typeof entry.name !== 'string' || !entry.name.trim()) return [];
    const key = normalizeDepartmentName(entry.name).toLowerCase();
    if (seen.has(key)) return [];
    seen.add(key);
    const text = (field: string) => typeof entry[field] === 'string' ? entry[field] as string : undefined;
    return [{ name: entry.name, description: text('description') ?? '', descriptionMyanmar: text('descriptionMyanmar'),
      phone: text('phone'), extension: text('extension'), address: text('address'), ssbNumber: text('ssbNumber'),
      serialNumber: text('serialNumber'), costCenter: text('costCenter'), children: entry.teams ?? entry.sections }];
  });
}

export function restoreOrganizationUnits(value: unknown): Department[] {
  const hrDepartment = Array.isArray(value) ? value.find(entry => entry?.isHrDepartment === true)?.name : undefined;
  const parents = new Map<string, string>((Array.isArray(value) ? value : []).flatMap(entry =>
    typeof entry?.name === 'string' && typeof entry.parentId === 'string' ? [[entry.name, entry.parentId]] : []));
  return restoreUnits(value).map(({ children, ...department }) => ({
    ...department,
    parentId: parents.get(department.name),
    ...(department.name === hrDepartment ? { isHrDepartment: true as const } : {}),
    teams: restoreUnits(children).map(({ children: sections, ...team }) => ({
      ...team, sections: restoreUnits(sections).map(({ children: _ignored, ...section }) => section),
    })),
  }));
}

export function restoreOrganizationAssignment(employee: Employee, organization: readonly Department[]): Employee {
  const saved = employee.organizationAssignment;
  if (saved === undefined) return employee;
  if (!saved || saved.department !== employee.department || (saved.team !== undefined && typeof saved.team !== 'string')
    || (saved.section !== undefined && typeof saved.section !== 'string') || !organizationUnitAt(organization, saved)) {
    return { ...employee, organizationAssignment: undefined };
  }
  const { department, team, section } = saved;
  return { ...employee, organizationAssignment: { department, team, section } };
}

export function prepareOrganizationUnit(draft: OrganizationUnitDraft, { requireMyanmar = true, maxPhoneLength = 20, allowPhoneText = false } = {}): OrganizationUnitDraft | string {
  const name = normalizeDepartmentName(draft.name);
  const description = draft.description.trim();
  const descriptionMyanmar = draft.descriptionMyanmar?.trim() ?? '';
  const phone = draft.phone?.trim() ?? '';
  const extension = draft.extension?.trim() ?? '';
  const address = draft.address?.trim() ?? '';
  const ssbNumber = draft.ssbNumber?.trim() ?? '';
  const serialNumber = draft.serialNumber?.trim() ?? '';
  const costCenter = draft.costCenter?.trim() ?? '';
  if (!name || name.length > 200) return 'Enter an organization code up to 200 characters.';
  if (!description || description.length > 500) return 'Enter a description up to 500 characters.';
  if ((requireMyanmar && !descriptionMyanmar) || descriptionMyanmar.length > 500) return 'Enter a Myanmar description up to 500 characters.';
  if (phone.length > maxPhoneLength || (!allowPhoneText && phone && !/^[\p{Nd}+()\s-]+$/u.test(phone))) return `Enter a valid phone number up to ${maxPhoneLength} characters.`;
  if (extension.length > 15 || (extension && !/^\p{Nd}+$/u.test(extension))) return 'Enter an extension with up to 15 digits.';
  if ([ssbNumber, serialNumber, costCenter].some(value => value.length > 50)) return 'Use up to 50 characters for organization reference fields.';
  return { name, description, descriptionMyanmar, phone, extension, address, ssbNumber, serialNumber, costCenter };
}

export function replaceOrganizationUnit(organization: readonly Department[], path: OrganizationUnitPath, record?: OrganizationUnitDraft): Department[] {
  return organization.flatMap(department => {
    if (department.name !== path.department) return [department];
    if (!path.team) return record ? [{ ...department, ...record }] : [];
    return [{ ...department, teams: department.teams?.flatMap(team => {
      if (team.name !== path.team) return [team];
      if (!path.section) return record ? [{ ...team, ...record }] : [];
      return [{ ...team, sections: team.sections?.flatMap(section => section.name !== path.section ? [section] : record ? [record] : []) }];
    }) }];
  });
}

export function saveOrganizationUnitRecord(organization: readonly Department[], draft: OrganizationUnitDraft,
  { parent, current, parentId }: OrganizationUnitTarget) {
  const unit = prepareOrganizationUnit(draft);
  if (typeof unit === 'string') return unit;
  if (parent?.section || (parent && current) || (parentId && (parent || current))) return 'Select a department or team to add a child.';
  if (current && !organizationUnitAt(organization, current)) return 'This organization unit could not be found.';
  if (parent && !organizationUnitAt(organization, parent)) return 'Select an existing parent organization unit.';

  const path = parent?.team ? { ...parent, section: unit.name }
    : parent ? { ...parent, team: unit.name }
      : current ? renameOrganizationPath(current, current, unit.name) : { department: unit.name };
  const department = organization.find(item => item.name === path.department);
  const team = department?.teams?.find(item => item.name === path.team);
  const siblings = path.section ? team?.sections ?? [] : path.team ? department?.teams ?? [] : organization;
  const previousName = current?.section ?? current?.team ?? current?.department;
  if (siblings.some(item => item.name !== previousName && item.name.toLowerCase() === unit.name.toLowerCase())) {
    return path.team ? 'An organization unit with this code already exists under the same parent.'
      : 'A department with this code already exists in this workspace.';
  }
  if (current) return { path, organization: replaceOrganizationUnit(organization, current, unit) };
  if (!parent) return { path, organization: [...organization, { ...unit, parentId }] };

  return {
    path,
    organization: organization.map(item => item.name !== parent.department ? item : {
      ...item,
      teams: parent.team ? item.teams?.map(child => child.name !== parent.team ? child
        : { ...child, sections: [...(child.sections ?? []), unit] }) : [...(item.teams ?? []), unit],
    }),
  };
}
