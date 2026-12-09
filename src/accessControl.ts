import type { Employee } from './data';
import { employeeCodeKey, type EmployeeCodeRecord } from './employeeCodeSetup';
import { organizationPlacement } from './organizationChart';

export const modulePermissions = [
  { id: 'organization', label: 'Organization' },
  { id: 'employees', label: 'Employees' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'leave', label: 'Leave' },
  { id: 'overtime', label: 'Overtime' },
  { id: 'payroll', label: 'Payroll' },
  { id: 'performance', label: 'Performance Management' },
  { id: 'recruitment', label: 'Recruitment' },
  { id: 'reports', label: 'Reports' },
] as const;

export type ModulePermission = (typeof modulePermissions)[number]['id'];
export type ProgramPermission = { view: boolean; add: boolean; update: boolean; delete: boolean };

export type AccessRole = {
  id: string;
  name: string;
  modules: ModulePermission[];
  administrator: boolean;
  programPermissions?: Record<string, ProgramPermission>;
  createdAt?: string;
  updatedAt?: string;
  members?: readonly AccessRole[];
};

export type DataAccessScope = {
  mode: 'self' | 'all' | 'selected';
  groups?: string[];
  departments: string[];
  teams: string[];
  sections?: string[];
  positions: string[];
  employeeIds: string[];
};

export type UserDataAccessPolicy = {
  showSalary: boolean;
  authorizedApprove: boolean;
  restrictedPayrollPositions: string[];
};

export type UserDetailsDraft = {
  username: string;
  name: string;
  email: string;
  phone: string;
  nrcNumber?: string;
  designation?: string;
  mobile?: string;
  fax?: string;
  directLine?: string;
};
export type UserAccountDraft = UserDetailsDraft & { employeeId?: string; password: string };
export type UserAccount = UserDetailsDraft & {
  id: string;
  employeeId?: string;
  roleId: string;
  roleIds: string[];
  scope: DataAccessScope;
  dataAccessPolicy: UserDataAccessPolicy;
  hasPassword: boolean;
  builtIn: boolean;
  createdAt?: string;
  updatedAt?: string;
};

type PasswordCredential = { salt: string; digest: string };
export type UserAccountOverride = Partial<UserDetailsDraft> & {
  roleId?: string;
  roleIds?: string[];
  scope?: DataAccessScope;
  scopeAssigned?: true;
  dataAccessPolicy?: UserDataAccessPolicy;
  credential?: PasswordCredential;
  standalone?: true;
  removed?: true;
  createdAt?: string;
  updatedAt?: string;
};

export const WORKSPACE_ADMIN_ID = 'workspace-admin';
export const DEFAULT_ADMIN_USERNAME = 'admin';
export const DEFAULT_ADMIN_PASSWORD = 'PeopleHR-Demo-2026';
export const EMPLOYEE_ROLE_ID = 'employee';
export const ADMINISTRATOR_ROLE_ID = 'administrator';
const unassignedRole: AccessRole = { id: 'unassigned', name: 'No roles assigned', modules: [], administrator: false };
const builtInAccessDates = { createdAt: '2026-10-01T09:00:00+06:30', updatedAt: '2026-11-16T09:00:00+06:30' };

export const initialAccessRoles: AccessRole[] = [
  { id: EMPLOYEE_ROLE_ID, name: 'Employee', modules: ['employees', 'attendance', 'leave'], administrator: false, ...builtInAccessDates },
  { id: ADMINISTRATOR_ROLE_ID, name: 'Administrator', modules: modulePermissions.map(module => module.id), administrator: true, ...builtInAccessDates },
];

const scopeKeys = ['departments', 'teams', 'positions', 'employeeIds'] as const;
export const additionalUserDetailLimits = { nrcNumber: 128, designation: 128, mobile: 100, fax: 24, directLine: 100 } as const;
const additionalDetails = Object.keys(additionalUserDetailLimits) as (keyof typeof additionalUserDetailLimits)[];
const detailsKeys = ['username', 'name', 'email', 'phone', ...additionalDetails] as const;
const selfScope: DataAccessScope = { mode: 'self', departments: [], teams: [], positions: [], employeeIds: [] };
const allScope: DataAccessScope = { ...selfScope, mode: 'all' };
const defaultDataAccessPolicy: UserDataAccessPolicy = { showSalary: true, authorizedApprove: true, restrictedPayrollPositions: [] };
const standaloneId = /^USER-[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function teamAccessKey(department: string, team: string) {
  return JSON.stringify([department, team]);
}

export function sectionAccessKey(department: string, team: string, section: string) {
  return JSON.stringify([department, team, section]);
}

const positionNamePrefix = 'position-name:';
const fallbackPositionId = (name: string) => `${positionNamePrefix}${employeeCodeKey(name)}`;
type PayrollPosition = Pick<EmployeeCodeRecord, 'id' | 'name'>;

export function payrollRestrictionPositionOptions(
  employees: readonly Employee[], positions: readonly PayrollPosition[], savedIds: readonly string[] = [],
) {
  const options = new Map(positions.map(({ id, name }) => [id, name]));
  const catalogued = new Set(positions.map(({ name }) => employeeCodeKey(name)));
  const saved = new Set(savedIds);
  for (const employee of employees) {
    const { position } = organizationPlacement(employee);
    const fallback = fallbackPositionId(position);
    if (!catalogued.has(employeeCodeKey(position)) || saved.has(fallback)) options.set(fallback, position);
  }
  for (const id of saved) if (!options.has(id)) options.set(id, id.startsWith(positionNamePrefix) ? id.slice(positionNamePrefix.length) : id);
  return [...options].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
}

export function isPayrollPositionRestricted(
  employee: Pick<Employee, 'role' | 'positionCodeId'>, positions: readonly PayrollPosition[], restricted: readonly string[],
) {
  if (restricted.length === 0) return false;
  const name = employee.role.trim() || 'Unassigned position';
  const key = employeeCodeKey(name);
  return restricted.includes(fallbackPositionId(name))
    || Boolean(employee.positionCodeId && restricted.includes(employee.positionCodeId))
    || positions.some(position => restricted.includes(position.id) && employeeCodeKey(position.name) === key);
}

export function canAccessModule(role: AccessRole | null, module: ModulePermission) {
  return role?.modules.includes(module) ?? false;
}

export function canViewModule(role: AccessRole | null, module: ModulePermission) {
  return Boolean(role && (canAccessModule(role, module) || (role.members ?? [role]).some(member =>
    Object.entries(member.programPermissions ?? {}).some(([path, permission]) => path.split('/')[0] === module && permission.view))));
}

export function effectiveUserRole(account: Pick<UserAccount, 'roleIds'>, roles: readonly AccessRole[]): AccessRole {
  const memberships = account.roleIds.flatMap(id => roles.find(role => role.id === id) ?? []);
  const primary = memberships[0];
  if (!primary) return unassignedRole;
  if (memberships.length === 1) return primary;
  return {
    ...primary,
    name: memberships.map(role => role.name).join(', '),
    modules: normalizeRoleModules(memberships.flatMap(role => role.modules)),
    administrator: memberships.some(role => role.administrator),
    members: memberships,
  };
}

export function isStoredUserAvailable(id: string, employees: readonly Employee[], overrides: Readonly<Record<string, UserAccountOverride>>) {
  if (id === WORKSPACE_ADMIN_ID) return true;
  const override = overrides[id];
  return Boolean(!override?.removed && ((override?.standalone && standaloneId.test(id)) || employees.some(employee => employee.id === id)));
}

export function canCreateLinkedUser(employee: Employee, overrides: Readonly<Record<string, UserAccountOverride>>) {
  const record = overrides[employee.id];
  return Boolean(record?.removed || (!record?.credential && !record?.createdAt));
}

export function isEmployeeInScope(user: UserAccount | null, role: AccessRole | null, employee: Employee, groupIds: readonly string[] = []) {
  if (!user || !role) return false;
  if (user.id === WORKSPACE_ADMIN_ID || user.employeeId === employee.id) return true;
  if (user.scope.mode === 'self') return false;
  if (user.scope.mode === 'all') return true;

  const { team, section, position } = organizationPlacement(employee);
  return groupIds.some(id => user.scope.groups?.includes(id)) || user.scope.departments.includes(employee.department)
    || user.scope.teams.includes(teamAccessKey(employee.department, team))
    || Boolean(user.scope.sections?.includes(sectionAccessKey(employee.department, team, section)))
    || user.scope.positions.includes(position)
    || user.scope.employeeIds.includes(employee.id);
}

export function resolveUserAccounts(
  employees: readonly Employee[],
  settings: { adminName: string; adminEmail: string },
  overrides: Readonly<Record<string, UserAccountOverride>>,
  roles: readonly AccessRole[],
): UserAccount[] {
  const administrator = overrides[WORKSPACE_ADMIN_ID];
  const accounts: UserAccount[] = [{
    id: WORKSPACE_ADMIN_ID,
    username: administrator?.username ?? DEFAULT_ADMIN_USERNAME,
    name: settings.adminName,
    email: settings.adminEmail,
    phone: administrator?.phone ?? '',
    roleId: ADMINISTRATOR_ROLE_ID,
    roleIds: [ADMINISTRATOR_ROLE_ID],
    scope: allScope,
    dataAccessPolicy: defaultDataAccessPolicy,
    hasPassword: true,
    builtIn: true,
    ...userAccountMetadata(administrator),
    createdAt: administrator?.createdAt ?? builtInAccessDates.createdAt,
    updatedAt: administrator?.updatedAt ?? builtInAccessDates.updatedAt,
  }];
  for (const employee of employees) {
    const override = overrides[employee.id];
    if (override?.removed) continue;
    const roleIds = accountRoleIds(override, roles);
    accounts.push({
      ...userAccountMetadata(override),
      id: employee.id,
      employeeId: employee.id,
      username: override?.username ?? employee.id.toLowerCase(),
      name: override?.name ?? employee.name,
      email: override?.email ?? employee.email,
      phone: override?.phone ?? employee.phone ?? '',
      nrcNumber: override?.nrcNumber ?? employee.nrcNumber,
      designation: override?.designation ?? employee.role,
      roleId: roleIds[0] ?? unassignedRole.id,
      roleIds,
      scope: resolvedUserScope(override, roleIds, roles),
      dataAccessPolicy: override?.dataAccessPolicy ?? defaultDataAccessPolicy,
      hasPassword: Boolean(override?.credential),
      builtIn: false,
    });
  }
  for (const [id, override] of Object.entries(overrides)) {
    if (!override.standalone || !standaloneId.test(id) || !override.username || !override.name || !override.email) continue;
    const roleIds = accountRoleIds(override, roles);
    accounts.push({
      ...userAccountMetadata(override),
      id,
      username: override.username,
      name: override.name,
      email: override.email,
      phone: override.phone ?? '',
      roleId: roleIds[0] ?? unassignedRole.id,
      roleIds,
      scope: resolvedUserScope(override, roleIds, roles),
      dataAccessPolicy: override.dataAccessPolicy ?? defaultDataAccessPolicy,
      hasPassword: Boolean(override.credential),
      builtIn: false,
    });
  }
  return accounts;
}

function userAccountMetadata(override?: UserAccountOverride): Pick<UserAccount, keyof typeof additionalUserDetailLimits | 'createdAt' | 'updatedAt'> {
  return {
    nrcNumber: override?.nrcNumber, designation: override?.designation, mobile: override?.mobile, fax: override?.fax,
    directLine: override?.directLine, createdAt: override?.createdAt, updatedAt: override?.updatedAt,
  };
}

function accountRoleIds(override: UserAccountOverride | undefined, roles: readonly AccessRole[]): string[] {
  const saved = override?.roleIds ?? (override?.roleId ? [override.roleId] : []);
  const valid = [...new Set(saved.filter(id => roles.some(role => role.id === id)))];
  return override?.roleIds !== undefined || valid.length ? valid : [EMPLOYEE_ROLE_ID];
}

function resolvedUserScope(override: UserAccountOverride | undefined, roleIds: string[], roles: readonly AccessRole[]) {
  return override?.scope && (override.scopeAssigned || effectiveUserRole({ roleIds }, roles).administrator) ? override.scope : selfScope;
}

export function normalizeRoleModules(value: unknown): ModulePermission[] {
  return Array.isArray(value)
    ? modulePermissions.filter(module => value.includes(module.id)).map(module => module.id)
    : [];
}

export function normalizeProgramPermissions(value: unknown): Record<string, ProgramPermission> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap<[string, ProgramPermission]>(([path, entry]) => {
    if (path.length > 512 || !/^[\w~-][\w.~-]*(\/[\w~-][\w.~-]*)*$/.test(path) || !entry || typeof entry !== 'object'
      || typeof entry.view !== 'boolean' || typeof entry.add !== 'boolean' || typeof entry.update !== 'boolean' || typeof entry.delete !== 'boolean') return [];
    return [[path, { view: entry.view, add: entry.add, update: entry.update, delete: entry.delete }]];
  }));
}

function validTimestamp(value: unknown) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : undefined;
}

export function restoreAccessRoles(value: unknown): AccessRole[] {
  const roles = initialAccessRoles.map(role => ({ ...role }));
  if (!Array.isArray(value)) return roles;
  for (const candidate of value) {
    if (!candidate || typeof candidate.id !== 'string' || typeof candidate.name !== 'string'
      || typeof candidate.administrator !== 'boolean' || !Array.isArray(candidate.modules)) continue;
    const id = candidate.id;
    const name = candidate.name.trim().normalize('NFC');
    if (!id || !name || name.length > 100 || id === ADMINISTRATOR_ROLE_ID) continue;
    const modules = normalizeRoleModules(candidate.modules);
    const programPermissions = normalizeProgramPermissions(candidate.programPermissions);
    const permissions = Object.keys(programPermissions).length ? { programPermissions } : {};
    const timestamps = { createdAt: validTimestamp(candidate.createdAt), updatedAt: validTimestamp(candidate.updatedAt) };
    if (id === EMPLOYEE_ROLE_ID) {
      roles[0] = { ...roles[0], modules, ...permissions,
        createdAt: timestamps.createdAt ?? roles[0].createdAt, updatedAt: timestamps.updatedAt ?? roles[0].updatedAt };
    } else if (!roles.some(role => role.id === id || role.name.toLowerCase() === name.toLowerCase())) {
      roles.push({ id, name, modules, administrator: candidate.administrator, ...permissions, ...timestamps });
    }
  }
  return roles;
}

export function normalizeDataAccessScope(value: unknown): DataAccessScope | null {
  if (!value || typeof value !== 'object' || !('mode' in value)) return null;
  if (value.mode === 'self') return selfScope;
  if (value.mode === 'all') return allScope;
  if (value.mode !== 'selected') return null;
  const selections = {} as Pick<DataAccessScope, (typeof scopeKeys)[number]>;
  const rawSelections = value as Record<string, unknown>;
  for (const key of scopeKeys) {
    const options = rawSelections[key];
    if (!Array.isArray(options) || !options.every(item => typeof item === 'string' && item)) return null;
    selections[key] = [...new Set(options)];
  }
  const optional: Pick<DataAccessScope, 'groups' | 'sections'> = {};
  for (const key of ['groups', 'sections'] as const) {
    const options = rawSelections[key];
    if (options === undefined) continue;
    if (!Array.isArray(options) || !options.every(item => typeof item === 'string' && item)) return null;
    optional[key] = [...new Set(options)];
  }
  return { mode: 'selected', ...selections, ...optional };
}

export function normalizeUserDataAccessPolicy(value: unknown): UserDataAccessPolicy | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { showSalary, authorizedApprove, restrictedPayrollPositions } = value as Record<string, unknown>;
  if (typeof showSalary !== 'boolean' || typeof authorizedApprove !== 'boolean' || !Array.isArray(restrictedPayrollPositions)
    || !restrictedPayrollPositions.every(position => typeof position === 'string' && position.trim())) return null;
  return { showSalary, authorizedApprove, restrictedPayrollPositions: [...new Set(restrictedPayrollPositions)] };
}

function isPasswordCredential(value: unknown): value is PasswordCredential {
  return Boolean(value && typeof value === 'object'
    && 'salt' in value && typeof value.salt === 'string' && /^[a-f0-9]{32}$/.test(value.salt)
    && 'digest' in value && typeof value.digest === 'string' && /^[a-f0-9]{64}$/.test(value.digest));
}

export function restoreUserAccountOverrides(
  value: unknown, employees: readonly Employee[],
): Record<string, UserAccountOverride> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const ids = new Set([WORKSPACE_ADMIN_ID, ...employees.map(employee => employee.id)]);
  const entries = Object.entries(value).flatMap<[string, UserAccountOverride]>(([id, candidate]) => {
    if (!candidate || typeof candidate !== 'object') return [];
    const standalone = standaloneId.test(id) && candidate.standalone === true;
    if (!ids.has(id) && !standalone) return [];
    if (id !== WORKSPACE_ADMIN_ID && !standalone && candidate.removed === true) return [[id, { removed: true }]];
    const account: UserAccountOverride = {};
    for (const key of detailsKeys) {
      const detail = candidate[key];
      if (typeof detail === 'string') account[key] = detail;
    }
    if (typeof candidate.roleId === 'string') account.roleId = candidate.roleId;
    if (Array.isArray(candidate.roleIds)) {
      const assignedIds: unknown[] = candidate.roleIds;
      account.roleIds = [...new Set(assignedIds.filter((item): item is string => typeof item === 'string' && Boolean(item)))];
    }
    const scope = normalizeDataAccessScope(candidate.scope);
    if (scope) account.scope = scope;
    if (scope && candidate.scopeAssigned === true) account.scopeAssigned = true;
    const dataAccessPolicy = normalizeUserDataAccessPolicy(candidate.dataAccessPolicy);
    if (dataAccessPolicy && id !== WORKSPACE_ADMIN_ID) account.dataAccessPolicy = dataAccessPolicy;
    if (isPasswordCredential(candidate.credential)) account.credential = candidate.credential;
    const createdAt = validTimestamp(candidate.createdAt);
    const updatedAt = validTimestamp(candidate.updatedAt);
    if (createdAt) account.createdAt = createdAt;
    if (updatedAt) account.updatedAt = updatedAt;
    if (standalone) {
      if (!account.username || !account.name || !account.email) return [];
      account.standalone = true;
    }
    return [[id, account]];
  });
  return Object.fromEntries(entries);
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function passwordDigest(password: string, salt: string) {
  const saltBytes = Uint8Array.from(salt.match(/.{2}/g) ?? [], byte => Number.parseInt(byte, 16));
  const algorithm = { name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations: 600_000 };
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(new Uint8Array(await crypto.subtle.deriveBits(algorithm, key, 256)));
}

export async function createPasswordCredential(password: string): Promise<PasswordCredential> {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return { salt, digest: await passwordDigest(password, salt) };
}

export async function verifyUserPassword(accountId: string, password: string, credential: PasswordCredential | undefined) {
  if (!credential) return accountId === WORKSPACE_ADMIN_ID && password === DEFAULT_ADMIN_PASSWORD;
  const digest = await passwordDigest(password, credential.salt);
  let difference = 0;
  for (let i = 0; i < credential.digest.length; i++) difference |= digest.charCodeAt(i) ^ credential.digest.charCodeAt(i);
  return difference === 0;
}
