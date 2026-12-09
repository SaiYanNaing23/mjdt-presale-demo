import { isCalendarDate } from './data';

export const applicationSettingKeyLimit = 100;
export const applicationSettingValueLimit = 1000;

export type ApplicationSettingDraft = {
  keyName: string;
  keyValue: string;
  encrypted: boolean;
};

export type ApplicationSetting = ApplicationSettingDraft & {
  createdDate: string;
  updatedDate?: string;
};

const normalizeKey = (name: string) => name.normalize('NFC').trim();
const compareKey = (name: string) => normalizeKey(name).toLowerCase();

export function prepareApplicationSetting(
  draft: ApplicationSettingDraft, records: readonly ApplicationSetting[], today: string, existingKey?: string,
): ApplicationSetting | string {
  const keyName = normalizeKey(draft.keyName);
  if (!keyName || keyName.length > applicationSettingKeyLimit) return 'Enter a key name of 1 to 100 characters.';
  if (!draft.keyValue.trim() || draft.keyValue.length > applicationSettingValueLimit) return 'Enter a key value of 1 to 1,000 characters.';
  const existing = records.find(record => record.keyName === existingKey);
  if (existingKey !== undefined && !existing) return 'This application setting is no longer available.';
  if (existing && keyName !== existing.keyName) return 'An existing key name cannot be changed.';
  if (!existing && records.some(record => compareKey(record.keyName) === compareKey(keyName))) {
    return 'This key name already exists.';
  }

  return {
    keyName,
    keyValue: draft.encrypted ? '' : draft.keyValue,
    encrypted: draft.encrypted,
    createdDate: existing?.createdDate ?? today,
    ...(existing ? { updatedDate: today } : {}),
  };
}

export function restoreApplicationSettings(saved: unknown, initial: ApplicationSetting[]): ApplicationSetting[] {
  if (!Array.isArray(saved)) return initial;
  const usedKeys = new Set<string>();
  return saved.flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return [];
    const { keyName: rawName, keyValue, encrypted, createdDate, updatedDate } = item as Partial<ApplicationSetting>;
    if (typeof rawName !== 'string' || typeof encrypted !== 'boolean' || !isCalendarDate(createdDate)) return [];
    const keyName = normalizeKey(rawName);
    const match = compareKey(keyName);
    if (!keyName || keyName.length > applicationSettingKeyLimit || usedKeys.has(match)) return [];
    const value = encrypted ? '' : keyValue;
    if (typeof value !== 'string' || (!encrypted && (!value.trim() || value.length > applicationSettingValueLimit))) return [];
    usedKeys.add(match);
    return [{ keyName, keyValue: value, encrypted, createdDate,
      updatedDate: isCalendarDate(updatedDate) && updatedDate >= createdDate ? updatedDate : undefined }];
  });
}
