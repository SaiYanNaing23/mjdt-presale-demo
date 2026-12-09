export const systemAdminResources = {
  settings: { kind: 'text', english: 'Settings' },
  systemAdmin: { kind: 'text', english: 'System Admin' },
  codeSetup: { kind: 'text', english: 'Code Setup' },
  userManagement: { kind: 'text', english: 'User Management' },
  system: { kind: 'text', english: 'System' },
  siteManagement: { kind: 'text', english: 'Site Management' },
  culture: { kind: 'text', english: 'Culture' },
  language: { kind: 'text', english: 'Language' },
  resourceTextEditor: { kind: 'text', english: 'Resource Text Editor' },
  invalidCultureCode: { kind: 'error', english: 'Enter a supported culture code, such as en-GB or my-MM.' },
  invalidCultureDescription: { kind: 'error', english: 'Enter a culture description with up to 100 characters.' },
  duplicateCultureCode: { kind: 'error', english: 'A culture with this code already exists.' },
  missingCulture: { kind: 'error', english: 'Choose a culture from the culture register.' },
  activeCulture: { kind: 'error', english: 'Choose a different language before removing this culture.' },
  invalidResourceValue: { kind: 'error', english: 'Enter a resource value with up to 160 characters.' },
} as const;

export type SystemAdminResourceKey = keyof typeof systemAdminResources;
export type SystemAdminCultureDraft = { code: string; description: string };
export type SystemAdminCulture = SystemAdminCultureDraft & { id: string; createdAt?: string; updatedAt?: string };
export type SystemAdminResourceOverride = { cultureId: string; key: SystemAdminResourceKey; value: string };
export type SystemAdminLocale = {
  cultures: SystemAdminCulture[];
  activeCultureId: string;
  resources: SystemAdminResourceOverride[];
};

const defaultCultureId = 'en-GB';
const builtInCultures: SystemAdminCulture[] = [
  { id: defaultCultureId, code: 'en-GB', description: 'English', createdAt: '2026-10-01T09:00:00+06:30', updatedAt: '2026-11-16T09:00:00+06:30' },
  { id: 'my-MM', code: 'my-MM', description: 'Myanmar (Burmese)', createdAt: '2026-10-01T09:15:00+06:30', updatedAt: '2026-11-16T09:15:00+06:30' },
];
export const initialSystemAdminLocale: SystemAdminLocale = {
  cultures: builtInCultures,
  activeCultureId: defaultCultureId,
  resources: [],
};

export function isBuiltInCulture(id: string) {
  return builtInCultures.some(culture => culture.id === id);
}

export function systemAdminCulture(settings: SystemAdminLocale, cultureId = settings.activeCultureId): SystemAdminCulture {
  return settings.cultures.find(culture => culture.id === cultureId) ?? builtInCultures[0];
}

export function isSystemAdminResourceKey(value: unknown): value is SystemAdminResourceKey {
  return typeof value === 'string' && Object.hasOwn(systemAdminResources, value);
}

export function systemAdminText(settings: SystemAdminLocale, key: SystemAdminResourceKey, cultureId = settings.activeCultureId) {
  return settings.resources.find(record => record.cultureId === cultureId && record.key === key)?.value
    ?? systemAdminResources[key].english;
}

function cultureCode(value: unknown) {
  if (typeof value !== 'string' || value.length > 80) return undefined;
  try {
    const [code] = Intl.getCanonicalLocales(value.trim().replaceAll('_', '-'));
    if (code && Intl.DateTimeFormat.supportedLocalesOf([code]).length && Intl.NumberFormat.supportedLocalesOf([code]).length) return code;
  } catch { /* Invalid locale syntax. */ }
  return undefined;
}

export function prepareSystemAdminCulture(draft: SystemAdminCultureDraft) {
  const code = cultureCode(draft.code);
  if (!code) return { error: 'invalidCultureCode' as const };
  const description = typeof draft.description === 'string' ? draft.description.normalize('NFC').trim() : '';
  if (!description || description.length > 100) return { error: 'invalidCultureDescription' as const };
  return { code, description };
}

export function normalizeSystemAdminResource(value: unknown) {
  if (typeof value !== 'string') return '';
  const normalized = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
  return normalized.length <= 160 ? normalized : '';
}

export function restoreSystemAdminLocale(value: unknown): SystemAdminLocale {
  if (!value || typeof value !== 'object') return initialSystemAdminLocale;
  const saved = value as Partial<SystemAdminLocale>;
  const cultures = [...builtInCultures];
  if (Array.isArray(saved.cultures)) {
    for (const record of saved.cultures) {
      if (!record || typeof record.id !== 'string' || !record.id || record.id.length > 100) continue;
      const culture = prepareSystemAdminCulture(record);
      if ('error' in culture) continue;
      const { id, createdAt, updatedAt } = record;
      const timestamps = {
        createdAt: typeof createdAt === 'string' && Number.isFinite(Date.parse(createdAt)) ? createdAt : undefined,
        updatedAt: typeof updatedAt === 'string' && Number.isFinite(Date.parse(updatedAt)) ? updatedAt : undefined,
      };
      if (isBuiltInCulture(id)) {
        const index = cultures.findIndex(item => item.id === id);
        const original = cultures[index];
        if (original.code === culture.code) cultures[index] = { id, ...culture,
          createdAt: timestamps.createdAt ?? original.createdAt, updatedAt: timestamps.updatedAt ?? original.updatedAt };
      } else if (!cultures.some(item => item.id === id || item.code === culture.code)) {
        cultures.push({ id, ...culture, ...timestamps });
      }
    }
  }
  const resources: SystemAdminResourceOverride[] = [];
  if (Array.isArray(saved.resources)) {
    for (const record of saved.resources) {
      if (!record || !cultures.some(item => item.id === record.cultureId) || !isSystemAdminResourceKey(record.key)) continue;
      const resourceValue = normalizeSystemAdminResource(record.value);
      if (resourceValue && !resources.some(item => item.cultureId === record.cultureId && item.key === record.key)) {
        resources.push({ cultureId: record.cultureId, key: record.key, value: resourceValue });
      }
    }
  }
  const activeCultureId = cultures.find(item => item.id === saved.activeCultureId)?.id ?? defaultCultureId;
  return { cultures, activeCultureId, resources };
}
