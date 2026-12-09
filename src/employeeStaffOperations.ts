import { isCalendarDate, workExperienceSampleStaff } from './data';
import type { EmployeeCodeRecords, ManagedEmployeeCodeCatalog } from './employeeCodeSetup';
import { readEmployeeRecordDate } from './lib/employee-record-date';

type StaffOperationCatalog = ManagedEmployeeCodeCatalog | 'payroll-allowance';

export type StaffOperationField = {
  name: string;
  label: string;
  type?: 'date' | 'number';
  catalog?: StaffOperationCatalog;
  required?: boolean;
  detailsOnly?: boolean;
};

export type StaffOperationDefinition = {
  title: string;
  itemLabel: string;
  reportTitle?: string;
  showPosition?: boolean;
  fields: readonly StaffOperationField[];
};

export const staffOperationDefinitions = {
  'work-experience': {
    title: 'Work Experience',
    itemLabel: 'work experience',
    reportTitle: 'Working Experience Listing',
    showPosition: true,
    fields: [
      { name: 'company', label: 'Company', required: true },
      { name: 'position', label: 'Previous position', required: true },
      { name: 'from', label: 'Start date', type: 'date', required: true },
      { name: 'to', label: 'End date', type: 'date' },
      { name: 'basicPay', label: 'Previous basic pay (MMK)', type: 'number', detailsOnly: true },
      { name: 'notes', label: 'Notes', detailsOnly: true },
    ],
  },
  award: {
    title: 'Award',
    itemLabel: 'award',
    reportTitle: 'Award Listing',
    showPosition: true,
    fields: [
      { name: 'type', label: 'Award type', catalog: 'award-type', required: true },
      { name: 'date', label: 'Award date', type: 'date', required: true },
      { name: 'description', label: 'Description', required: true },
      { name: 'amount', label: 'Award amount (MMK)', type: 'number', detailsOnly: true },
    ],
  },
  disciplinary: {
    title: 'Disciplinary',
    itemLabel: 'disciplinary record',
    reportTitle: 'Disciplinary Listing',
    showPosition: true,
    fields: [
      { name: 'order', label: 'Order No.', detailsOnly: true },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'reason', label: 'Reason', required: true },
      { name: 'action', label: 'Action taken', required: true },
      { name: 'notes', label: 'Notes', detailsOnly: true },
    ],
  },
  travel: {
    title: 'Travel',
    itemLabel: 'travel record',
    reportTitle: 'Staff Travel',
    fields: [
      { name: 'order', label: 'Order No.', detailsOnly: true },
      { name: 'place', label: 'Travel place', required: true },
      { name: 'destination', label: 'To location', required: true },
      { name: 'from', label: 'From date', type: 'date', required: true },
      { name: 'to', label: 'To date', type: 'date', required: true },
      { name: 'purpose', label: 'Travel purpose' },
      { name: 'sponsor', label: 'Sponsored by' },
      { name: 'fareType', label: 'Fare type', catalog: 'fare-type', detailsOnly: true },
      { name: 'amount', label: 'Travel amount (MMK)', type: 'number', detailsOnly: true },
    ],
  },
  activities: {
    title: 'Activities',
    itemLabel: 'activity',
    fields: [
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'description', label: 'Description', required: true },
      { name: 'remark', label: 'Remark' },
    ],
  },
  'staff-welfare': {
    title: 'Staff Welfare',
    itemLabel: 'staff welfare record',
    fields: [
      { name: 'from', label: 'From date', type: 'date', required: true },
      { name: 'to', label: 'To date', type: 'date', required: true },
      { name: 'allowanceType', label: 'Allowance type', catalog: 'payroll-allowance', required: true },
      { name: 'allowanceAmount', label: 'Allowance amount (MMK)', type: 'number', required: true },
      { name: 'remark', label: 'Remark' },
    ],
  },
} satisfies Record<string, StaffOperationDefinition>;

export type StaffOperationRegister = keyof typeof staffOperationDefinitions;
export type StaffOperationRecord = {
  id: string;
  register: StaffOperationRegister;
  employeeId: string | null;
  details: Record<string, string>;
  createdAt?: string;
  updatedAt?: string;
};

export function populateWorkExperienceSample(record: StaffOperationRecord): StaffOperationRecord {
  if (record.register !== 'work-experience' || record.updatedAt) return record;
  const index = workExperienceSampleStaff.findIndex(staff => record.id === `work-experience:${staff.staffNo}`);
  const employee = workExperienceSampleStaff[index];
  if (!employee) return record;
  const companies = ['Riverstone Services', 'Golden Mile Logistics', 'Evergreen Works'];
  return { ...record, updatedAt: `2021-07-0${index % 9 + 1}T09:30:00+06:30`, details: {
    company: companies[index % companies.length], position: employee.role, from: `${2016 + index % 3}-07-01`,
    to: '2021-04-30', basicPay: String(280_000 + (index % 5) * 35_000), notes: 'Prior experience recorded during onboarding.',
    ...record.details,
  } };
}

export const initialWorkExperienceRecords: StaffOperationRecord[] = workExperienceSampleStaff.map(staff => populateWorkExperienceSample({
  id: `work-experience:${staff.staffNo}`, register: 'work-experience', employeeId: staff.id,
  details: {}, createdAt: staff.createdAt,
}));

export function isWorkExperienceSampleStaff(register: StaffOperationRegister, employeeId: string) {
  return register === 'work-experience' && workExperienceSampleStaff.some(staff => staff.id === employeeId);
}

export function isStaffOperationRegister(value: unknown): value is StaffOperationRegister {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(staffOperationDefinitions, value);
}

export function staffOperationsUseCode(
  records: readonly StaffOperationRecord[], catalog: StaffOperationCatalog, id: string,
) {
  return records.some(record => {
    const fields: readonly StaffOperationField[] = staffOperationDefinitions[record.register].fields;
    return fields.some(field => field.catalog === catalog && record.details[field.name] === id);
  });
}

export function staffOperationFieldRequired(register: StaffOperationRegister, field: StaffOperationField,
  previous?: Readonly<Record<string, string>>) {
  if (register === 'work-experience' && previous && !previous[field.name]) return false;
  // Older travel records only stored the trip's end date.
  return Boolean(field.required && !(register === 'travel' && field.name === 'from' && previous && !previous.from));
}

export function prepareStaffOperation(
  register: StaffOperationRegister, values: Record<string, string>, catalogs: EmployeeCodeRecords,
  allowanceTypes: readonly { id: string }[], previous?: Readonly<Record<string, string>>,
): Record<string, string> | string {
  const fields: readonly StaffOperationField[] = staffOperationDefinitions[register].fields;
  const details: Record<string, string> = {};
  for (const field of fields) {
    const { name, label, type, catalog } = field;
    const value = typeof values[name] === 'string' ? values[name].trim() : '';
    if (!value) {
      if (staffOperationFieldRequired(register, field, previous)) return `Enter the ${label.toLowerCase()}.`;
      continue;
    }
    if (value.length > 500) return `Use up to 500 characters for ${label.toLowerCase()}.`;
    if (type === 'date' && !isCalendarDate(value)) return `Enter a valid ${label.toLowerCase()}.`;
    if (type === 'number' && (!/^\d+(?:\.\d{1,2})?$/.test(value) || Number(value) > 1_000_000_000)) {
      return `Enter an amount from 0 to 1,000,000,000 for ${label.toLowerCase()}.`;
    }
    if (catalog) {
      const options = catalog === 'payroll-allowance' ? allowanceTypes : catalogs[catalog];
      if (!options.some(item => item.id === value)) return `Select an existing ${label.toLowerCase()}.`;
    }
    details[name] = value;
  }
  if (details.from && details.to && details.to < details.from) return 'The end date must be on or after the start date.';
  return details;
}

export function restoreStaffOperations(value: unknown, employeeIds: ReadonlySet<string>): StaffOperationRecord[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  const records: StaffOperationRecord[] = [];
  for (const candidate of value) {
    if (!candidate || typeof candidate !== 'object') continue;
    const row = candidate as Partial<StaffOperationRecord>;
    if (typeof row.id !== 'string' || !row.id || ids.has(row.id) || !isStaffOperationRegister(row.register)
      || !row.details || typeof row.details !== 'object' || Array.isArray(row.details)) continue;
    const employeeId = row.register === 'activities' ? null : row.employeeId;
    if (employeeId !== null && (typeof employeeId !== 'string' ||
      (!employeeIds.has(employeeId) && !isWorkExperienceSampleStaff(row.register, employeeId)))) continue;
    if (employeeId === null && row.register !== 'activities') continue;
    const details = row.details;
    ids.add(row.id);
    records.push({
      id: row.id, register: row.register, employeeId,
      createdAt: readEmployeeRecordDate(row.createdAt), updatedAt: readEmployeeRecordDate(row.updatedAt),
      details: Object.fromEntries(staffOperationDefinitions[row.register].fields.flatMap(({ name }) =>
        typeof details[name] === 'string' ? [[name, details[name]]] : [])),
    });
  }
  return records;
}
