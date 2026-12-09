import { BriefcaseBusiness, Building2, CalendarCheck, CalendarDays, ClipboardCheck, Clock3, FileChartColumn, Folder, LayoutDashboard, Settings2, ShieldCheck, Users, Wallet, type LucideIcon } from 'lucide-react';
import { canViewModule, modulePermissions, type AccessRole } from './accessControl';
import type { Page } from './data';
import { employeeManagement, employeeProfileChangesPath, organizationDepartmentsPath, organizationManagement } from './peopleManagement';
import { attendanceManagementSections } from './attendanceManagement';
import { payrollReportOptions } from './payrollReports';
import { systemAdminPath, systemAdminSections } from './systemAdmin';
import { listSystemApplications, listSystemMenuLinks, listSystemMenuRoots, type SystemAdminSite, type SystemApplication } from './systemAdminSite';

type Destination = { label: string; path: string; searchLabel?: string; hidden?: boolean; section?: string; shortcut?: boolean };
type Route = Destination & { employeeProfileId?: string; recruitmentCandidateId?: string; demoApplication?: SystemApplication };
type Module = { label: string; icon: LucideIcon; links: Destination[]; path?: string; defaultParentId?: string };

function link(label: string, path: string): Destination {
  return { label, path };
}

function sectionLinks(title: string, links: Destination[]): Destination[] {
  return links.map(item => ({ ...item, section: title }));
}

function attendanceLinks(module: 'attendance' | 'leave' | 'overtime') {
  const seen = new Set<string>();
  return attendanceManagementSections.flatMap(({ id, title, links }) => {
    const owner = id.startsWith('leave') ? 'leave' : id.startsWith('overtime') ? 'overtime' : 'attendance';
    if (owner !== module) return [];
    return sectionLinks(title, links.filter(item => {
      if (seen.has(item.path)) return false;
      seen.add(item.path);
      return true;
    }).map(item => ({ ...item, shortcut: item.path.includes('?') || item.path.split('/')[0] !== module })));
  });
}

export function attendanceRequestPath(requestId?: string) {
  const path = 'attendance/requests';
  return requestId ? `${path}?request=${encodeURIComponent(requestId)}` : path;
}

export function leaveApprovalPath(requestId?: string) {
  const path = 'leave/approve';
  return requestId ? `${path}?request=${encodeURIComponent(requestId)}` : path;
}

const employeeProfileBasePath = 'employees/profile';

export function employeeProfilePath(employeeId: string) {
  return `${employeeProfileBasePath}/${encodeURIComponent(employeeId)}`;
}

export const modules: Module[] = [
  { label: 'Organization', icon: Building2, links: organizationManagement.flatMap(({ title, links }) => sectionLinks(title, links)) },
  { label: 'Employees', icon: Users, links: employeeManagement.flatMap(({ title, links }) => sectionLinks(title, links)) },
  { label: 'Attendance', icon: CalendarDays, links: [
    ...attendanceLinks('attendance'),
    ...sectionLinks('Attendance Report', [link('Attendance reports', 'attendance/reports')]),
    { ...link('Device uploads', 'attendance/device-imports'), hidden: true },
  ] },
  { label: 'Leave', icon: CalendarCheck, defaultParentId: 'Attendance', links: [
    ...attendanceLinks('leave'),
    ...sectionLinks('Leave', [link('Approver assignments', 'leave/approvers')]),
    ...sectionLinks('Leave Report', [link('Leave reports', 'leave/reports')]),
  ] },
  { label: 'Overtime', icon: Clock3, defaultParentId: 'Attendance', links: [
    ...attendanceLinks('overtime'),
    ...sectionLinks('Overtime Report', [link('Overtime reports', 'overtime/reports')]),
  ] },
  { label: 'Payroll', icon: Wallet, links: [
    ...sectionLinks('Code Setup', [
      link('Company Rule', 'payroll/periods'), link('SSB Rate', 'payroll/ssb-rates'),
      link('Pay Type', 'payroll/pay-types'), link('Payroll Formula', 'payroll/formula'),
      link('Allowance Type', 'payroll/allowance-types'), link('Deduction Type', 'payroll/deduction-types'),
      link('Insurance Type', 'payroll/insurance-types'),
    ]),
    ...sectionLinks('Allowance', [
      link('Normal Allowance', 'payroll/allowances'), link('Fixed Allowance', 'payroll/fixed-allowances'),
      link('Allowance Upload By Type', 'payroll/allowance-upload-by-type'),
      link('Fixed Allowance Excel Upload', 'payroll/fixed-allowance-upload'),
    ]),
    ...sectionLinks('Deduction', [
      link('Normal Deduction', 'payroll/deductions'), link('Fixed Deduction', 'payroll/fixed-deductions'),
      link('Deduction Upload By Type', 'payroll/deduction-upload-by-type'),
    ]),
    ...sectionLinks('Bonus', [
      link('New Year Bonus Setup', 'payroll/bonus-setup'),
      link('New Year Bonus Process', 'payroll/bonus'), link('New Year Bonus Listing', 'payroll/bonus-listing'),
    ]),
    ...sectionLinks('Tax', [link('Tax Rate', 'payroll/tax-rates'), link('Tax Adjustment', 'payroll/tax-adjustment')]),
    ...sectionLinks('Payroll Processing', [
      link('Payroll Process', 'payroll/process'), link('Update Payroll History', 'payroll/history-update'),
      link('Payroll groups', 'payroll'), link('Bank information', 'payroll/bank'),
    ]),
    ...sectionLinks('Payroll Report', [
      link('Payroll reports', 'payroll/reports'),
      ...payrollReportOptions.map(report => link(report.label, `payroll/reports/${report.value}`)),
      link('Tax reports', 'payroll/tax'),
    ]),
  ] },
  { label: 'Performance Management', icon: ClipboardCheck, links: [
    link('Scoring policies', 'performance/scoring-policies'),
    link('Appraisal cycles', 'performance/cycles'),
    link('Appraisal groups', 'performance/groups'),
    link('Appraisals', 'performance'),
    link('Goals & action plans', 'performance/goals'),
    link('Officer appraisal', 'performance/officer-appraisal'),
    link('HR appraisal', 'performance/hr-appraisal'),
    link('Final composite & increments', 'performance/final-appraisal'),
    link('Performance reports', 'performance/reports'),
    { ...link('Appraisal overview', 'performance/overview'), hidden: true },
  ] },
  { label: 'Recruitment', icon: BriefcaseBusiness, links: [
    link('Staff requisitions', 'recruitment/requisitions'), link('Candidates', 'recruitment/candidates'),
    link('1st interview scoring', 'recruitment/first-interviews'),
    link('2nd interview scoring', 'recruitment/second-interviews'),
    link('Medical examination', 'recruitment/medical-checks'),
    link('Staff onboarding & exit', 'recruitment/onboard'),
    link('Recruitment reports', 'recruitment/reports'),
    { ...link('Recruitment overview', 'recruitment'), hidden: true },
    { ...link('Interviews', 'recruitment/interviews'), hidden: true },
    { ...link('Medical & hiring', 'recruitment/medical'), hidden: true },
  ] },
];

export const dashboardDestination = link('Dashboard', 'overview');
export const employeePayslipsDestination = link('My payslips', 'payslips');
export const systemAdminMenuId = 'System Admin';

export const settingsModule: Module = { label: 'Settings', icon: Settings2, links: [
  link('Employee management', 'settings/employee'),
  { ...link('Attendance', 'settings/attendance'), searchLabel: 'Attendance settings' },
  { ...link('Leave', 'settings/leave'), searchLabel: 'Leave settings' },
  { ...link('Payroll', 'settings/payroll'), searchLabel: 'Payroll settings' },
  { ...link(systemAdminMenuId, systemAdminPath()), hidden: true },
  ...systemAdminSections.flatMap(({ title, links }) =>
    sectionLinks(title, links.map(({ id, label }) => ({ label, path: systemAdminPath(id), searchLabel: `System Admin · ${label}` })))),
] };

const workspaceModules = [...modules, settingsModule];

const reportsDestination = link('Reports', 'reports');
export const siteMenuModules: Module[] = [
  { ...dashboardDestination, icon: LayoutDashboard, links: [] },
  { ...employeePayslipsDestination, icon: Wallet, links: [] },
  ...modules,
  { ...reportsDestination, icon: FileChartColumn, links: [] },
  settingsModule,
];

export function moduleForPath(path: string) {
  return workspaceModules.find(module => module.links.some(link => !link.shortcut && link.path === path));
}

const administratorProgramPaths = new Set([
  'attendance/device-imports', 'attendance/driver-imports', 'attendance/day-end', 'attendance/attendance-approvals',
  'attendance/periods', 'attendance/rules', 'leave/approvers', 'overtime/setup', 'overtime/class-rates',
  'organization/company', 'organization/currencies', 'organization/exchange-rates', 'organization/year-end',
  'performance/scoring-policies',
]);

export const userDetailsPath = systemAdminPath('user-detail');
export const applicationSettingsPath = systemAdminPath('application-settings');

function roleCanViewProgram(role: AccessRole, path: string, defaultView: (member: AccessRole) => boolean) {
  return (role.members ?? [role]).some(member => {
    const permissions = member.programPermissions;
    return permissions && Object.hasOwn(permissions, path) ? permissions[path].view : defaultView(member);
  });
}

export function canAccessWorkspacePath(path: string, role: AccessRole | null, isWorkspaceAdmin: boolean, employeeId?: string) {
  path = routePath(path);
  if (!role) return false;
  if (path === employeePayslipsDestination.path) return Boolean(employeeId);
  if (isWorkspaceAdmin || path === 'overview' || path === userDetailsPath) return true;
  if (path === systemAdminPath() || path === systemAdminPath('users')) {
    return (role.members ?? [role]).some(member => member.administrator && roleCanViewProgram(member, path, () => true));
  }
  if (path.startsWith('employees/code-setup/')) return false;
  if (administratorProgramPaths.has(path)) return false;
  const module = modulePermissions.find(option => option.id === path.split('/')[0]);
  if (!module) return false;
  const scopedAdministratorOnly = [employeeProfileChangesPath, 'leave/entitlements', 'leave/approve', 'leave/decisions', 'overtime/weekly-process'].includes(path);
  // The department cards were part of Organization Chart Entry before they had their own route.
  const inheritedProgram = path === organizationDepartmentsPath ? 'organization' : undefined;
  return (role.members ?? [role]).some(member => (!scopedAdministratorOnly || member.administrator)
    && roleCanViewProgram(member, path, item => (inheritedProgram ? item.programPermissions?.[inheritedProgram]?.view : undefined)
      ?? item.modules.includes(module.id)));
}

export function canViewEmployeeWorkExperience(role: AccessRole | null, isWorkspaceAdmin: boolean) {
  // Keep saved Work Experience view permissions when moving its records into the profile.
  return isWorkspaceAdmin || Boolean(role && roleCanViewProgram(role, 'employees/work-experience',
    member => canAccessWorkspacePath('employees', member, false)));
}

export const destinations: Destination[] = [
  dashboardDestination,
  employeePayslipsDestination,
  ...workspaceModules.flatMap(module => module.links.filter(link => !link.shortcut)),
  { ...link('Company Profile', 'organization/company'), hidden: true },
  reportsDestination,
];

export type WorkspaceMenuLink = Destination & { id: string; href: string; external: boolean; configured: boolean };
export type WorkspaceMenuRoot = { id: string; label: string; icon: LucideIcon; links: WorkspaceMenuLink[]; primary?: WorkspaceMenuLink };

function isSystemAdminMenuLink(link: WorkspaceMenuLink) {
  return link.id.startsWith(`${settingsModule.label}:${systemAdminPath()}/`)
    || systemAdminSections.some(section => section.title === link.section);
}

function routePath(path: string) {
  const base = path.split('?')[0];
  return legacyModulePaths.get(base) ?? base;
}

function splitWorkspacePath(path: string): [string, string?] {
  const index = path.indexOf('?');
  return index < 0 ? [path] : [path.slice(0, index), path.slice(index + 1)];
}

export function canViewWorkspaceProgram(path: string, role: AccessRole, isRoot = false, employeeId?: string) {
  const canonical = routePath(path);
  const prefix = canonical.split('/')[0];
  const workspaceRoute = destinations.some(item => item.path === canonical) || prefix === 'settings'
    || modulePermissions.some(item => item.id === prefix);
  return workspaceRoute ? canAccessWorkspacePath(canonical, role, isRoot, employeeId)
    : isRoot || roleCanViewProgram(role, canonical, () => true);
}

function programRouteQuery(query?: string) {
  const params = new URLSearchParams(query);
  params.delete('menu');
  params.sort();
  return params.toString();
}

function workspaceMenuLink(item: Destination & { id: string }, configured: boolean): WorkspaceMenuLink {
  const external = /^https?:\/\//i.test(item.path);
  let href = external ? item.path : `#/${item.path}`;
  if (configured && !external) {
    const [path, query] = splitWorkspacePath(item.path);
    const params = new URLSearchParams(query);
    params.set('menu', item.id);
    href = `#/${path}?${params}`;
  }
  return { ...item, href, external, configured };
}

export function workspaceMenuNavigation(site: SystemAdminSite, role: AccessRole | null, isRoot: boolean, employeeId?: string): WorkspaceMenuRoot[] {
  if (!role) return [];
  const applications = listSystemApplications(destinations, site);
  const canOpen = (path: string) => canAccessWorkspacePath(path, role, isRoot, employeeId);
  const canOpenTarget = (path: string) => /^https?:\/\//i.test(path) || canViewWorkspaceProgram(path, role, isRoot, employeeId);

  const roots = listSystemMenuRoots(siteMenuModules, site, applications).flatMap<WorkspaceMenuRoot & { parentId?: string }>(root => {
    if (root.hidden) return [];
    const definition = siteMenuModules.find(module => module.label === root.id);
    const permission = modulePermissions.find(module => module.label === definition?.label);
    const canPlace = !definition || isRoot || (permission ? canViewModule(role, permission.id)
      : definition === settingsModule ? false : Boolean(definition.path && canOpen(definition.path)));
    const links = listSystemMenuLinks(root.id, definition?.links ?? [], site, applications).flatMap(item => {
      const configured = !item.builtIn || item.path !== item.originalPath;
      if (item.hidden || (configured && !canPlace) || (item.builtIn && !canOpen(item.originalPath)) || !canOpenTarget(item.path)) return [];
      const section = root.defaultParentId && (!item.section || item.section === root.id)
        ? root.parentId ? root.label : undefined : item.section;
      return [workspaceMenuLink({ ...item, section }, configured)];
    });
    const regularPrimary = definition?.path && root.path === definition.path;
    const primary = root.path && (regularPrimary || canPlace) && (!definition?.path || canOpen(definition.path)) && canOpenTarget(root.path)
      ? workspaceMenuLink({ id: root.id, label: root.label, path: root.path }, !regularPrimary) : undefined;
    return [{ id: root.id, label: root.label, icon: definition?.icon ?? Folder, links, primary, parentId: root.parentId }];
  });
  const navigation: WorkspaceMenuRoot[] = roots.filter(root => !root.parentId).flatMap(root => {
    const links = [...root.links, ...roots.filter(child => child.parentId === root.id).flatMap(child => [
      ...(child.primary ? [{ ...child.primary, section: child.label }] : []), ...child.links,
    ])];
    return root.primary || links.length ? [{ ...root, links }] : [];
  });

  // Keep the existing Site Management records and menu URLs when displaying System Admin as its own module.
  const settings = navigation.find(root => root.id === settingsModule.label);
  if (!settings) return navigation;
  const adminLinks = settings.links.filter(isSystemAdminMenuLink);
  if (!canOpen(systemAdminPath()) && !adminLinks.some(item => item.id !== `${settingsModule.label}:${userDetailsPath}`)) return navigation;

  const settingsLinks = settings.links.filter(item => !isSystemAdminMenuLink(item));
  const sidebar = navigation.flatMap(root => root !== settings ? [root]
    : settingsLinks.length || root.primary ? [{ ...root, links: settingsLinks }] : []);
  const firstModule = sidebar.findIndex(root => root.id !== dashboardDestination.label && root.id !== employeePayslipsDestination.label);
  sidebar.splice(firstModule < 0 ? sidebar.length : firstModule, 0, {
    id: systemAdminMenuId, label: systemAdminMenuId, icon: ShieldCheck, links: adminLinks,
  });
  return sidebar;
}

export function systemAdminProgramHref(navigation: readonly WorkspaceMenuRoot[], sectionId: string | null) {
  const section = systemAdminSections.find(item => item.id === sectionId)?.title;
  const programs = navigation.find(root => root.id === systemAdminMenuId)?.links
    .filter(item => !item.external && routePath(item.path) !== systemAdminPath()) ?? [];
  return (section ? programs.find(item => item.section === section)?.href : undefined)
    ?? programs[0]?.href ?? `#/${dashboardDestination.path}`;
}

export function activeWorkspaceMenu(navigation: readonly WorkspaceMenuRoot[], path: string, menuId: string | null) {
  const items = navigation.flatMap(root => [...(root.primary ? [root.primary] : []), ...root.links]
    .map(link => ({ root, link })));
  return (menuId ? items.find(({ link }) => link.id === menuId && !link.external && routePath(link.path) === path) : undefined)
    ?? items.find(({ link }) => !link.configured && !link.shortcut && link.path === path)
    ?? items.find(({ link }) => link.configured && !link.external && routePath(link.path) === path);
}

export const pagePaths: Record<Page, string> = {
  Overview: 'overview', Organization: 'organization', Employees: 'employees',
  Attendance: 'attendance', 'Leave requests': 'leave', Overtime: 'overtime',
  Payroll: 'payroll', Reports: 'reports', Settings: 'settings/employee',
};

export type OrganizationChartView = 'tree' | 'chart';

export function organizationChartLink(department = '', view: OrganizationChartView = 'chart', companyId = '') {
  const path = '#/organization/hierarchy';
  const params = new URLSearchParams();
  if (department) params.set('department', department);
  if (companyId) params.set('company', companyId);
  if (view === 'tree') params.set('view', view);
  return params.size ? `${path}?${params}` : path;
}

export function performanceGroupLink(cycleId?: string, appraisalId?: string) {
  const path = '#/performance/groups';
  const params = new URLSearchParams();
  if (cycleId) params.set('cycle', cycleId);
  if (appraisalId) params.set('appraisal', appraisalId);
  return params.size ? `${path}?${params}` : path;
}

const legacyModulePaths = new Map([
  ['appraisal', 'performance/overview'],
  ['organization/company', 'organization'],
  ['settings', 'organization'],
  ['employees/work-experience', 'employees'],
  [`${organizationDepartmentsPath}/`, organizationDepartmentsPath],
  ['attendance/management', 'attendance'],
  ['attendance/approvers', 'leave/approvers'],
  ['attendance/ot-plans', 'overtime/plans'],
  ['attendance/ot-plan-approvals', 'overtime/plan-approvals'],
  ['attendance/ot-setup', 'overtime/setup'],
  ['attendance/ot-weekly', 'overtime/weekly'],
]);

export function currentDestination(hash: string, site: SystemAdminSite): Route {
  const [hashPath, query] = splitWorkspacePath(hash.replace(/^#\/?/, ''));
  let path = legacyModulePaths.get(hashPath) ?? hashPath;
  if (path === 'settings/employee') {
    const legacyTab = new URLSearchParams(query).get('tab');
    if (legacyTab === 'roles') path = systemAdminPath('users');
    if (legacyTab === 'user') path = userDetailsPath;
  }
  if (path === employeeProfileBasePath || path.startsWith(`${employeeProfileBasePath}/`)) {
    let employeeProfileId = '';
    try {
      employeeProfileId = decodeURIComponent(path.slice(employeeProfileBasePath.length + 1));
    } catch {
      // An invalid URL still opens the employee profile's missing-record view.
    }
    return { path, label: 'Employee profile', employeeProfileId };
  }
  const destination = destinations.find(item => item.path === path);
  if (!destination) {
    const applications = site.applications.filter(item => !/^https?:\/\//i.test(item.path) && routePath(item.path) === path);
    const requestedQuery = programRouteQuery(query);
    const demoApplication = applications.find(item => programRouteQuery(splitWorkspacePath(item.path)[1]) === requestedQuery) ?? applications[0];
    return demoApplication ? { path, label: demoApplication.name, demoApplication } : dashboardDestination;
  }
  if (path === applicationSettingsPath) {
    const entry = new URLSearchParams(query).get('entry');
    return { ...destination, label: entry === 'add' || entry === 'edit' ? 'Application Setting Entry' : 'Application Setting Listing' };
  }
  const candidateId = path === 'employees' ? new URLSearchParams(query).get('candidate') : null;
  return candidateId ? { ...destination, recruitmentCandidateId: candidateId } : destination;
}
