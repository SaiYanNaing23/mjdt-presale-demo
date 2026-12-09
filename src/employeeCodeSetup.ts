import { initialEmployees, type EmployeeOption } from './data';
import { employeeCodeSamples, fillDemoCatalogDetails } from './employeeCodeSamples';
import { readEmployeeRecordDate } from './lib/employee-record-date';

export const employeeCodeCatalogs = [
  { slug: 'position', name: 'Position' },
  { slug: 'grade', name: 'Grade' },
  { slug: 'level', name: 'Level' },
  { slug: 'country', name: 'Country' },
  { slug: 'religion', name: 'Religion' },
  { slug: 'race', name: 'Race' },
  { slug: 'nationality', name: 'Nationality' },
  { slug: 'occupation', name: 'Occupation' },
  { slug: 'education', name: 'Education' },
  { slug: 'subject', name: 'Subject' },
  { slug: 'course', name: 'Course' },
  { slug: 'training-type', name: 'Training Type' },
  { slug: 'award-type', name: 'Award Type' },
  { slug: 'termination-type', name: 'Termination Type' },
  { slug: 'property-type', name: 'Property Type' },
  { slug: 'card-type', name: 'Card Type' },
  { slug: 'bank', name: 'Bank' },
  { slug: 'bank-account-type', name: 'Bank Account Type' },
  { slug: 'bank-branches', name: 'Bank Branches' },
  { slug: 'fare-type', name: 'Fare Type' },
  { slug: 'other-qualification', name: 'Other Qualification' },
] as const;

export type EmployeeCodeCatalog = typeof employeeCodeCatalogs[number]['slug'];
export type ManagedEmployeeCodeCatalog = Exclude<EmployeeCodeCatalog, 'race' | 'religion'>;

const managedEmployeeCodeCatalogs = employeeCodeCatalogs.filter(
  (catalog): catalog is Extract<typeof employeeCodeCatalogs[number], { slug: ManagedEmployeeCodeCatalog }> =>
    catalog.slug !== 'race' && catalog.slug !== 'religion',
);

export type EmployeeCodeRecord = {
  id: string;
  code: string;
  name: string;
  createdAt?: string;
  updatedAt?: string;
  basicPay?: number;
  finalPay?: number;
  allowIncrement?: boolean;
  incrementAmount?: number;
  intervalMonths?: number;
  myanmarDescription?: string;
  levelId?: string;
  bankId?: string;
  courseOutline?: string;
};

export type EmployeeCodeRecords = Record<ManagedEmployeeCodeCatalog, EmployeeCodeRecord[]>;

export function employeeCodeKey(value: string) {
  return value.normalize('NFC').trim().toLowerCase();
}

export function isNameOnlyEmployeeCatalog(catalog: EmployeeCodeCatalog) {
  return catalog === 'bank' || catalog === 'bank-account-type';
}

const cleanText = (value: unknown) => typeof value === 'string' ? value.normalize('NFC').trim() : '';

function initialPositions(employees: readonly { role: string }[]): EmployeeCodeRecord[] {
  const byName = new Map<string, string>();
  for (const { role } of employees) {
    const name = cleanText(role);
    if (name && !byName.has(employeeCodeKey(name))) byName.set(employeeCodeKey(name), name);
  }
  return [...byName].sort(([, a], [, b]) => a.localeCompare(b, 'en')).map(([key, name], index) => ({
    id: `position:${key}`,
    code: `POS-${String(index + 1).padStart(3, '0')}`,
    name,
  }));
}

const positionDemoRoles = new Map(initialEmployees.map(({ role, salary, classType }) => [
  employeeCodeKey(role), {
    basicPay: salary,
    levelCode: classType === 'Class B' ? 'S9-Sr.Associate' : salary >= 1_500_000 ? 'E5-Manager' : 'E1-Assistant Manager',
  },
]));
positionDemoRoles.set('payroll demo associate', { basicPay: 850_000, levelCode: 'S9-Sr.Associate' });
const generatedPositionSample = { basicPay: 750_000, levelCode: 'S9-Sr.Associate' };
const positionDemoCreated = '2026-10-01T09:00:00+06:30';
const positionDemoUpdated = '2026-11-16T14:00:00+06:30';

function fillDemoPositions({ position, level }: EmployeeCodeRecords) {
  return position.map(record => {
    const role = employeeCodeKey(record.name);
    if (record.id !== `position:${role}` || !/^POS-\d{3,}$/.test(record.code)) return record;

    const savedUpdate = readEmployeeRecordDate(record.updatedAt);
    // The pay editor always saves an explicit increment choice. Older generated
    // rows could have edit dates even though the pay fields had never been set.
    if (record.basicPay !== undefined && record.allowIncrement !== undefined && savedUpdate
      && Date.parse(savedUpdate) !== Date.parse(positionDemoUpdated)) return record;

    const sample = positionDemoRoles.get(role) ?? generatedPositionSample;
    const createdAt = readEmployeeRecordDate(record.createdAt)
      ?? (savedUpdate && Date.parse(savedUpdate) < Date.parse(positionDemoCreated) ? savedUpdate : positionDemoCreated);
    const updatedAt = savedUpdate ?? (Date.parse(createdAt) > Date.parse(positionDemoUpdated) ? createdAt : positionDemoUpdated);
    const basicPay = record.basicPay ?? sample.basicPay;
    const levelId = record.levelId ?? (level.find(item => item.code === sample.levelCode) ?? level[0])?.id;

    if (record.allowIncrement === false) return { ...record, createdAt, updatedAt, basicPay, levelId };
    const incrementAmount = record.incrementAmount ?? 25_000;
    return {
      ...record, createdAt, updatedAt, basicPay, levelId, allowIncrement: true, incrementAmount,
      finalPay: record.finalPay ?? basicPay + incrementAmount * 4,
      intervalMonths: record.intervalMonths ?? 12,
    };
  });
}

export function fillDemoEmployeeCodeDetails(records: EmployeeCodeRecords): EmployeeCodeRecords {
  return Object.fromEntries(managedEmployeeCodeCatalogs.map(({ slug }) => [
    slug, slug === 'position' ? fillDemoPositions(records) : fillDemoCatalogDetails(slug, records[slug]),
  ])) as EmployeeCodeRecords;
}

function restoreCatalog(value: unknown): EmployeeCodeRecord[] {
  if (!Array.isArray(value)) return [];
  const records: EmployeeCodeRecord[] = [];
  const ids = new Set<string>();
  const codes = new Set<string>();
  const names = new Set<string>();
  for (const candidate of value) {
    if (!candidate || typeof candidate !== 'object') continue;
    const id = cleanText(candidate.id);
    const code = cleanText(candidate.code);
    const name = cleanText(candidate.name);
    const codeKey = employeeCodeKey(code);
    const nameKey = employeeCodeKey(name);
    if (!id || !code || !name || ids.has(id) || codes.has(codeKey) || names.has(nameKey)) continue;
    ids.add(id);
    codes.add(codeKey);
    names.add(nameKey);
    const record: EmployeeCodeRecord = { id, code, name };
    for (const key of ['createdAt', 'updatedAt', 'myanmarDescription', 'levelId', 'bankId', 'courseOutline'] as const) {
      const text = cleanText(candidate[key]);
      if (text) record[key] = text;
    }
    for (const key of ['basicPay', 'finalPay', 'incrementAmount', 'intervalMonths'] as const) {
      const amount: unknown = candidate[key];
      if (typeof amount === 'number' && Number.isFinite(amount) && amount >= 0) record[key] = amount;
    }
    if (typeof candidate.allowIncrement === 'boolean') record.allowIncrement = candidate.allowIncrement;
    records.push(record);
  }
  return records;
}

export function restoreEmployeeCodeRecords(
  value: unknown, employees: readonly { role: string }[], includeSamples: boolean,
): EmployeeCodeRecords {
  const saved = value && typeof value === 'object' ? value as Partial<Record<ManagedEmployeeCodeCatalog, unknown>> : {};
  return Object.fromEntries(managedEmployeeCodeCatalogs.map(({ slug }) => {
    if (slug === 'training-type' && !Array.isArray(saved[slug])) return [slug, employeeCodeSamples(slug)];
    const records = slug === 'position' && !Array.isArray(saved[slug]) ? initialPositions(employees) : restoreCatalog(saved[slug]);
    if (!includeSamples) return [slug, records];

    const ids = new Set(records.map(item => item.id));
    const codes = new Set(records.map(item => employeeCodeKey(item.code)));
    const names = new Set(records.map(item => employeeCodeKey(item.name)));
    const missingSamples = employeeCodeSamples(slug).filter(item => !ids.has(item.id)
      && !codes.has(employeeCodeKey(item.code)) && !names.has(employeeCodeKey(item.name)));
    return [slug, [...records, ...missingSamples]];
  })) as EmployeeCodeRecords;
}

export function addEmployeeOptionSamples(catalog: 'race' | 'religion', options: EmployeeOption[]): EmployeeOption[] {
  const ids = new Set(options.map(option => option.id));
  const byName = new Map(options.map(option => [employeeCodeKey(option.name), option]));
  const codes = new Set(options.map(option => employeeCodeKey(cleanText(option.code))).filter(Boolean));
  const migrated = new Set<string>();
  const samples: EmployeeOption[] = [];

  for (const sample of employeeCodeSamples(catalog)) {
    const code = employeeCodeKey(sample.code);
    const existing = byName.get(employeeCodeKey(sample.name));
    if (codes.has(code) || cleanText(existing?.code) || (!existing && ids.has(sample.id))) continue;

    if (existing) {
      migrated.add(existing.id);
      samples.push({ ...existing, code: sample.code, createdAt: existing.createdAt ?? sample.createdAt });
    } else {
      samples.push(sample);
    }
    codes.add(code);
  }

  return [...samples, ...options.filter(option => !migrated.has(option.id))];
}

function amount(text: string): number | undefined {
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return undefined;
  const value = Number(text);
  return value <= 1_000_000_000 ? value : undefined;
}

export function positionIncrementCount(basicPay?: number, finalPay?: number, incrementAmount?: number) {
  if (basicPay === undefined || finalPay === undefined || finalPay <= basicPay || !incrementAmount) return undefined;
  const increment = Math.round(incrementAmount * 100);
  if (increment <= 0) return undefined;
  return Math.floor((Math.round(finalPay * 100) - Math.round(basicPay * 100)) / increment);
}

export function prepareEmployeeCode(
  catalog: ManagedEmployeeCodeCatalog,
  records: EmployeeCodeRecords,
  values: Record<string, string>,
  id?: string,
): Omit<EmployeeCodeRecord, 'id' | 'createdAt' | 'updatedAt'> | string {
  const code = cleanText(values.code);
  const name = cleanText(values.name);
  if (!code || code.length > 40) return 'Enter a code with up to 40 characters.';
  const nameLabel = isNameOnlyEmployeeCatalog(catalog) ? 'name' : 'description';
  if (!name || name.length > 100) return `Enter a ${nameLabel} with up to 100 characters.`;
  if (records[catalog].some(item => item.id !== id && employeeCodeKey(item.code) === employeeCodeKey(code))) {
    return 'This code is already in use.';
  }
  if (records[catalog].some(item => item.id !== id && employeeCodeKey(item.name) === employeeCodeKey(name))) {
    return `A record with this ${nameLabel} already exists.`;
  }

  if (catalog === 'training-type' && records[catalog].some(item => item.id !== id
    && (employeeCodeKey(item.code) === employeeCodeKey(name) || employeeCodeKey(item.name) === employeeCodeKey(code)))) {
    return 'Use a code and description that differ from other training types’ codes and descriptions.';
  }

  if (catalog === 'course') {
    const courseOutline = cleanText(values.courseOutline);
    if (courseOutline.length > 50) return 'Use 50 characters or fewer for the course outline.';
    return { code, name, courseOutline };
  }
  if (catalog === 'bank-branches') {
    const bankId = cleanText(values.bankId);
    if (bankId && !records.bank.some(bank => bank.id === bankId)) return 'Select an existing bank.';
    return { code, name, bankId: bankId || undefined };
  }
  if (catalog !== 'position') return { code, name };

  const basicPay = amount(cleanText(values.basicPay));
  const finalPayText = cleanText(values.finalPay);
  const finalPay = amount(finalPayText);
  const allowIncrement = values.allowIncrement === 'on';
  const incrementText = allowIncrement ? cleanText(values.incrementAmount) : '';
  const incrementAmount = amount(incrementText);
  const intervalText = allowIncrement ? cleanText(values.intervalMonths) : '';
  const intervalMonths = intervalText ? Number(intervalText) : undefined;
  const myanmarDescription = cleanText(values.myanmarDescription);
  const levelId = cleanText(values.levelId);

  if (basicPay === undefined || (finalPayText && finalPay === undefined) || (incrementText && incrementAmount === undefined)) {
    return 'Enter pay and increment amounts from 0 to 1,000,000,000 MMK, with up to two decimal places.';
  }
  if (allowIncrement) {
    if (finalPay === undefined || finalPay <= basicPay) return 'Enter a final pay greater than basic pay.';
    if (!incrementAmount) return 'Enter an increment amount greater than zero.';
    if (intervalMonths === undefined || !Number.isSafeInteger(intervalMonths) || intervalMonths < 1) {
      return 'Enter a positive whole number for the period interval in months.';
    }
  }
  if (myanmarDescription.length > 500) return 'Use 500 characters or fewer for the Myanmar description.';
  if (levelId && !records.level.some(level => level.id === levelId)) return 'Select an existing level.';
  return { code, name, basicPay, finalPay, allowIncrement, incrementAmount, intervalMonths, myanmarDescription, levelId };
}
