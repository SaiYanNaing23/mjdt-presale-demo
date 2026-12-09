import { companyProfileLimits, defaultCompanyLogo, defaultCompanyName, prepareCompanyProfile, restoreCompanyProfile, type CompanyProfile } from './companyProfile';
import type { Department, OrganizationUnitDraft } from './data';
import { prepareOrganizationUnit } from './organizationUnits';

export const primaryCompanyId = 'workspace-company';

export type OrganizationGroupDraft = OrganizationUnitDraft & (
  { kind: 'company'; profile: CompanyProfile } | { kind: 'branch'; parentId: string; branchCode?: string }
);
export type OrganizationGroup = OrganizationGroupDraft & { id: string };
export type OrganizationCompany = Extract<OrganizationGroup, { kind: 'company' }>;

export function migratePrimaryCompanyBrand(groups: OrganizationGroup[]): OrganizationGroup[] {
  const legacyNames = ['mjtd', 'myanmar japan thilawa development limited'];
  const codeTaken = groups.some(group => group.kind === 'company' && group.id !== primaryCompanyId
    && group.name.toLowerCase() === defaultCompanyName.toLowerCase());
  return groups.map(group => {
    if (group.kind !== 'company' || group.id !== primaryCompanyId || !legacyNames.includes(group.description.trim().toLowerCase())) return group;
    return {
      ...group,
      name: !codeTaken && legacyNames.includes(group.name.trim().toLowerCase()) ? defaultCompanyName : group.name,
      description: defaultCompanyName,
      profile: { ...group.profile, logo: group.profile.logo ?? defaultCompanyLogo },
    };
  });
}

export function companyForDepartment(groups: readonly OrganizationGroup[], department?: Pick<Department, 'parentId'>) {
  const parent = groups.find(group => group.id === (department?.parentId ?? primaryCompanyId));
  if (parent?.kind === 'company') return parent;
  if (parent?.kind === 'branch') return groups.find((group): group is OrganizationCompany => group.kind === 'company' && group.id === parent.parentId);
  return undefined;
}

export function departmentCoverageGroups(groups: readonly OrganizationGroup[], departments: readonly Department[], workspaceName: string) {
  const coverage = groups.flatMap(company => company.kind !== 'company' ? [] : [{
    id: company.id, company: company.description,
    departments: departments.filter(department => companyForDepartment(groups, department)?.id === company.id).map(department => department.name),
    branches: groups.flatMap(branch => branch.kind !== 'branch' || branch.parentId !== company.id ? [] : [{
      id: branch.id, name: branch.description, departments: departments.filter(department => department.parentId === branch.id).map(department => department.name),
    }]).filter(branch => branch.departments.length),
  }]).filter(company => company.departments.length);
  const ungrouped = departments.filter(department => !companyForDepartment(groups, department)).map(department => department.name);
  if (ungrouped.length) coverage.push({ id: 'other-departments', company: workspaceName, departments: ungrouped, branches: [] });
  return coverage;
}

export function groupIdsForDepartment(groups: readonly OrganizationGroup[], department: Pick<Department, 'parentId'>) {
  const parentId = department.parentId ?? primaryCompanyId;
  const parent = groups.find(group => group.id === parentId);
  if (parent?.kind === 'branch') return [parent.id, parent.parentId];
  return parent ? [parent.id] : [];
}

export function prepareOrganizationGroup(draft: OrganizationGroupDraft): OrganizationGroupDraft | string {
  const company = draft.kind === 'company';
  const unit = prepareOrganizationUnit(draft, { requireMyanmar: false, maxPhoneLength: company ? companyProfileLimits.phone : 20, allowPhoneText: company });
  if (typeof unit === 'string') return unit;
  if (!company) {
    const branchCode = draft.branchCode?.trim() ?? '';
    if (branchCode.length > 50) return 'Enter a branch identifier up to 50 characters.';
    return { ...unit, kind: 'branch', parentId: draft.parentId, branchCode };
  }
  if (!unit.serialNumber) return 'Enter a serial number for this company.';
  const profile = prepareCompanyProfile({ ...draft.profile, company: unit.description,
    contactAddress: draft.address ?? draft.profile.contactAddress, phone: draft.phone ?? draft.profile.phone });
  if (typeof profile === 'string') return profile;
  const { company: _name, ...companyProfile } = profile;
  return { ...unit, kind: 'company', profile: companyProfile, phone: companyProfile.phone, address: companyProfile.contactAddress };
}

export function restoreOrganizationGroups(value: unknown, company: string, profile: CompanyProfile): OrganizationGroup[] {
  const primary: OrganizationCompany = {
    id: primaryCompanyId, kind: 'company', name: company, description: company, serialNumber: '1.00',
    profile, phone: profile.phone, address: profile.contactAddress,
  };
  if (!Array.isArray(value)) return [primary];
  const candidates: OrganizationGroup[] = value.flatMap(record => {
    if (!record || typeof record.id !== 'string' || !record.id || typeof record.name !== 'string' || typeof record.description !== 'string') return [];
    const text = (field: string) => typeof record[field] === 'string' ? record[field] as string : undefined;
    const common = { name: record.name, description: record.description, descriptionMyanmar: text('descriptionMyanmar'),
      phone: text('phone'), extension: text('extension'), address: text('address'), ssbNumber: text('ssbNumber'),
      serialNumber: text('serialNumber'), costCenter: text('costCenter') };
    if (record.kind === 'company') {
      const fallback = record.id === primaryCompanyId ? profile : undefined;
      const storedProfile = restoreCompanyProfile(record.profile ?? fallback, common.address ?? fallback?.contactAddress ?? '');
      const prepared = prepareOrganizationGroup({ ...common, kind: 'company', profile: storedProfile });
      return typeof prepared === 'string' ? [] : [{ ...prepared, id: record.id }];
    }
    if (record.kind === 'branch' && typeof record.parentId === 'string' && record.id !== primaryCompanyId) {
      const prepared = prepareOrganizationGroup({ ...common, kind: 'branch', parentId: record.parentId, branchCode: text('branchCode') });
      return typeof prepared === 'string' ? [] : [{ ...prepared, id: record.id }];
    }
    return [];
  });
  const groups: OrganizationGroup[] = [candidates.find(group => group.id === primaryCompanyId) ?? primary];
  for (const group of candidates.filter(item => item.kind === 'company')) {
    if (!groups.some(item => item.id === group.id || item.name.toLowerCase() === group.name.toLowerCase())) groups.push(group);
  }
  for (const group of candidates.filter(item => item.kind === 'branch')) {
    if (groups.some(item => item.kind === 'company' && item.id === group.parentId)
      && !groups.some(item => item.id === group.id || (item.kind === 'branch' && item.parentId === group.parentId && item.name.toLowerCase() === group.name.toLowerCase()))) {
      groups.push(group);
    }
  }
  return groups;
}
