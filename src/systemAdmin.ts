export const systemAdminSections = [
  { id: 'code-setup', title: 'Code Setup', links: [
    { id: 'culture', label: 'Culture' },
  ] },
  { id: 'user-management', title: 'User Management', links: [
    { id: 'users', label: 'User' }, { id: 'roles', label: 'Role' },
    { id: 'user-detail', label: 'User Detail' }, { id: 'events', label: 'Event Viewer' },
  ] },
  { id: 'site-management', title: 'Site Management', links: [
    { id: 'menu', label: 'Menu' }, { id: 'application', label: 'Application' },
    { id: 'menu-grouping', label: 'Menu Grouping' }, { id: 'resource-text', label: 'Resource Text Editor' },
  ] },
  { id: 'system', title: 'System', links: [
    { id: 'application-settings', label: 'Application Setting' }, { id: 'language', label: 'Language' },
    { id: 'log', label: 'View Log' }, { id: 'employee-volume', label: 'Employee Volume' },
    { id: 'mobile-volume', label: 'Mobile User Volume' }, { id: 'backup', label: 'Database backup & download' },
  ] },
] as const;

export function systemAdminPath(view?: string) {
  return view ? `settings/system-admin/${view}` : 'settings/system-admin';
}

const settingsTextKeys = new Map<string, SystemAdminResourceKey>();
for (const key of Object.keys(systemAdminResources) as SystemAdminResourceKey[]) {
  const resource = systemAdminResources[key];
  if (resource.kind === 'text') settingsTextKeys.set(resource.english, key);
}

export function systemAdminLabel(locale: SystemAdminLocale, label: string) {
  const key = settingsTextKeys.get(label);
  return key ? systemAdminText(locale, key) : label;
}

export const systemAdminEventLabels = {
  'sign-in': 'Signed in',
  'sign-out': 'Signed out',
  'sign-in-rejected': 'Sign-in rejected',
  'role-saved': 'Role saved',
  'role-removed': 'Role removed',
  'user-created': 'User created',
  'user-removed': 'User removed',
  'user-access-saved': 'User access updated',
  'user-details-saved': 'User details saved',
  'password-changed': 'Password changed',
  'application-settings-saved': 'Company settings saved',
  'application-setting-record-saved': 'Application setting saved',
  'financial-year-saved': 'Financial year saved',
  'payroll-settings-saved': 'Payroll deduction rates saved',
  'locale-settings-saved': 'Culture or language settings saved',
  'site-settings-saved': 'Menu settings saved',
  'backup-prepared': 'Workspace backup prepared',
} as const;

export type SystemAdminEventKind = keyof typeof systemAdminEventLabels;
export type SystemAdminEvent = {
  id: string;
  time: string;
  kind: SystemAdminEventKind;
  actorId?: string;
  targetId?: string;
  channel?: 'mobile' | 'desktop';
};

export const systemAdminEventLimit = 250;

export const demoSystemAdminEvents: SystemAdminEvent[] = [
  { id: 'demo-event-payroll', kind: 'payroll-settings-saved', time: `${DEMO_DATE}T10:45:00+06:30`, actorId: 'workspace-admin', channel: 'desktop' },
  { id: 'demo-event-user-access', kind: 'user-access-saved', time: `${DEMO_DATE}T09:25:00+06:30`, actorId: 'workspace-admin', targetId: 'EMP-0248', channel: 'desktop' },
  { id: 'demo-event-mobile', kind: 'sign-in', time: `${DEMO_DATE}T08:48:00+06:30`, actorId: 'EMP-0248', targetId: 'EMP-0248', channel: 'mobile' },
  { id: 'demo-event-mobile-2', kind: 'sign-in', time: `${DEMO_DATE}T08:42:00+06:30`, actorId: 'EMP-0285', targetId: 'EMP-0285', channel: 'mobile' },
  { id: 'demo-event-rejected', kind: 'sign-in-rejected', time: `${DEMO_DATE}T08:39:00+06:30`, actorId: 'EMP-0285', targetId: 'EMP-0285', channel: 'mobile' },
];

function cleanId(value: unknown) {
  return typeof value === 'string' && value.length > 0 && value.length <= 150 ? value : undefined;
}

export function restoreSystemAdminEvents(source: unknown): SystemAdminEvent[] {
  if (!Array.isArray(source)) return [];
  return source.slice(0, systemAdminEventLimit).flatMap(row => {
    if (!row || typeof row !== 'object') return [];
    const id = cleanId(row.id);
    const { kind, time } = row;
    if (!id || typeof kind !== 'string' || !Object.hasOwn(systemAdminEventLabels, kind)
      || typeof time !== 'string' || !Number.isFinite(Date.parse(time))) return [];
    return [{
      id, time, kind: kind as SystemAdminEventKind,
      actorId: cleanId(row.actorId), targetId: cleanId(row.targetId),
      channel: row.channel === 'mobile' || row.channel === 'desktop' ? row.channel : undefined,
    }];
  });
}
import { DEMO_DATE } from './data';
import { systemAdminResources, systemAdminText, type SystemAdminLocale, type SystemAdminResourceKey } from './systemAdminLocale';

