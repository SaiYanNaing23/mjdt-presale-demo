import { employeeEducationRecords, isCalendarDate, type Employee, type EmployeeEducationRecord, type EmployeeFamilyMember, type EmployeeTaxStatus } from './data';

type ContactInformation = { phone: string; address: string; emergencyPhone: string };

export type EmployeeProfileChange =
  | { kind: 'contact'; before: ContactInformation; after: ContactInformation }
  | { kind: 'family'; before: EmployeeFamilyMember[]; after: EmployeeFamilyMember[] }
  | { kind: 'education'; before: EmployeeEducationRecord[]; after: EmployeeEducationRecord[] }
  | { kind: 'tax'; before: EmployeeTaxStatus | null; after: EmployeeTaxStatus };

export type EmployeeProfileChangeDraft =
  | { kind: 'contact'; values: ContactInformation }
  | { kind: 'family'; values: EmployeeFamilyMember[] }
  | { kind: 'education'; values: EmployeeEducationRecord[] }
  | { kind: 'tax'; values: EmployeeTaxStatus };

export type EmployeeProfileChangeRequest = {
  id: string;
  employeeId: string;
  submittedAt: string;
  change: EmployeeProfileChange;
} & ({ status: 'Pending' } | {
  status: 'Approved' | 'Rejected';
  reviewedAt: string;
  reviewerId: string;
  note: string;
});

export const profileChangeLabels = { contact: 'Contact information', family: 'Family information', education: 'Education', tax: 'Tax status' } as const;
export const contactFieldLabels = { phone: 'Phone number', address: 'Contact address', emergencyPhone: 'Emergency contact number' } as const;
export const taxStatusLabels = {
  enabled: 'Tax status', father: 'Tax for father', mother: 'Tax for mother', spouse: 'Tax for spouse', childCount: 'Child count',
  employeeLifeInsurance: 'Employee life insurance (MMK)', spouseLifeInsurance: 'Spouse life insurance (MMK)',
} as const satisfies Record<keyof EmployeeTaxStatus, string>;
export const profileChangeNoteLimit = 500;
export const educationValidationError = 'Enter a school or university, valid education dates, and an end date on or after the start date.';
export const taxStatusValidationError = 'Enter a whole number for child count and valid non-negative insurance amounts.';

const clean = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const object = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};

export function employeeContactInformation(employee: Employee): ContactInformation {
  return {
    phone: clean(employee.phone), address: clean(employee.staffInformation?.address),
    emergencyPhone: clean(employee.staffInformation?.emergencyPhone),
  };
}

function contactFields(value: unknown): ContactInformation {
  const fields = object(value);
  return { phone: clean(fields.phone), address: clean(fields.address), emergencyPhone: clean(fields.emergencyPhone) };
}

function validContacts(fields: ContactInformation) {
  return fields.phone.length <= 40 && fields.emergencyPhone.length <= 40 && fields.address.length <= 500;
}

function familyFields(value: unknown): EmployeeFamilyMember[] | null {
  if (!Array.isArray(value) || value.length > 100) return null;
  const ids = new Set<string>();
  const members: EmployeeFamilyMember[] = [];
  for (const member of value) {
    const item = object(member);
    const id = clean(item.id);
    const name = clean(item.name);
    const relationship = clean(item.relationship);
    const dateOfBirth = clean(item.dateOfBirth);
    const occupationId = clean(item.occupationId);
    if (!id || ids.has(id) || !name || name.length > 100 || !relationship || relationship.length > 80
      || (dateOfBirth && !isCalendarDate(dateOfBirth))) return null;
    ids.add(id);
    members.push({ id, name, relationship, dateOfBirth, ...(occupationId && { occupationId }) });
  }
  return members;
}

export function educationFields(value: unknown): EmployeeEducationRecord[] | null {
  if (!Array.isArray(value)) return null;
  const records: EmployeeEducationRecord[] = [];
  const ids = new Set<string>();
  for (const record of value) {
    const item = object(record);
    const id = clean(item.id);
    const institution = clean(item.institution);
    const qualification = clean(item.qualification);
    const degree = clean(item.degree);
    const fieldOfStudy = clean(item.fieldOfStudy);
    const location = clean(item.location);
    const country = clean(item.country);
    const graduationYear = clean(item.graduationYear);
    const fromDate = clean(item.fromDate);
    const toDate = clean(item.toDate);
    if (!id || ids.has(id) || !institution || institution.length > 150 || location.length > 150
      || [qualification, degree, fieldOfStudy, country].some(field => field.length > 120)
      || (graduationYear && !/^[1-9]\d{3}$/.test(graduationYear))
      || (fromDate && !isCalendarDate(fromDate)) || (toDate && !isCalendarDate(toDate))
      || (fromDate && toDate && fromDate > toDate)) return null;
    ids.add(id);
    records.push({ id, institution, qualification, fieldOfStudy, graduationYear,
      ...(degree && { degree }), ...(location && { location }), ...(country && { country }),
      ...(fromDate && { fromDate }), ...(toDate && { toDate }),
    });
  }
  return records;
}

export function taxStatusFields(value: unknown): EmployeeTaxStatus | null {
  const { enabled, father, mother, spouse, childCount, employeeLifeInsurance, spouseLifeInsurance } = object(value);
  function validAmount(amount: unknown): amount is number {
    return typeof amount === 'number' && amount >= 0 && amount <= 1_000_000_000 && /^\d+(?:\.\d{1,2})?$/.test(String(amount));
  }
  if (typeof enabled !== 'boolean' || typeof father !== 'boolean' || typeof mother !== 'boolean' || typeof spouse !== 'boolean'
    || typeof childCount !== 'number' || !Number.isSafeInteger(childCount) || childCount < 0
    || !validAmount(employeeLifeInsurance) || !validAmount(spouseLifeInsurance)) return null;
  return { enabled, father, mother, spouse, childCount, employeeLifeInsurance, spouseLifeInsurance };
}

function normalizeEmployeeProfileChange(employee: Employee, draft: EmployeeProfileChangeDraft): EmployeeProfileChange | string {
  if (draft.kind === 'contact') {
    const before = employeeContactInformation(employee);
    const after = contactFields(draft.values);
    if (!validContacts(after)) return 'Use up to 40 characters for phone numbers and up to 500 for the address.';
    return { kind: 'contact', before, after };
  }
  if (draft.kind === 'family') {
    const before = familyFields(employee.familyMembers ?? []);
    const after = familyFields(draft.values);
    if (!before || !after) return 'Each family member needs a name, relationship and a valid optional date of birth.';
    return { kind: 'family', before, after };
  }
  if (draft.kind === 'education') {
    const before = educationFields(employeeEducationRecords(employee));
    const after = educationFields(draft.values);
    if (!before || !after) return educationValidationError;
    return { kind: 'education', before, after };
  }
  const before = taxStatusFields(employee.taxStatus);
  const after = taxStatusFields(draft.values);
  if (!after) return taxStatusValidationError;
  return { kind: 'tax', before, after };
}

function unchangedProfileChange(change: EmployeeProfileChange) {
  return JSON.stringify(change.before) === JSON.stringify(change.after);
}

export function isUnchangedEmployeeProfileChange(employee: Employee, draft: EmployeeProfileChangeDraft) {
  const change = normalizeEmployeeProfileChange(employee, draft);
  return typeof change !== 'string' && unchangedProfileChange(change);
}

export function prepareEmployeeProfileChange(employee: Employee, draft: EmployeeProfileChangeDraft): EmployeeProfileChange | string {
  const change = normalizeEmployeeProfileChange(employee, draft);
  if (typeof change === 'string' || !unchangedProfileChange(change)) return change;
  return {
    contact: 'Change at least one contact field.',
    family: 'Change at least one family member.',
    education: 'Change at least one education record.',
    tax: 'Change at least one tax status field.',
  }[change.kind];
}

export function applyEmployeeProfileChange(employee: Employee, change: EmployeeProfileChange): Employee | string {
  if (change.kind === 'contact') {
    const latest = employeeContactInformation(employee);
    const { phone, address, emergencyPhone } = change.after;
    if (JSON.stringify(latest) !== JSON.stringify(change.before)) return 'The employee’s contact information changed. Ask them to resubmit.';
    return { ...employee, phone, staffInformation: { ...employee.staffInformation, address, emergencyPhone } };
  }
  if (change.kind === 'family') {
    const latest = familyFields(employee.familyMembers ?? []);
    if (JSON.stringify(latest) !== JSON.stringify(change.before)) return 'The employee’s family information changed. Ask them to resubmit.';
    return { ...employee, familyMembers: change.after };
  }
  if (change.kind === 'education') {
    const latest = educationFields(employeeEducationRecords(employee));
    if (JSON.stringify(latest) !== JSON.stringify(change.before)) return 'The employee’s education changed. Ask them to resubmit.';
    return { ...employee, education: undefined, educationRecords: change.after };
  }
  const latest = taxStatusFields(employee.taxStatus);
  if (JSON.stringify(latest) !== JSON.stringify(change.before)) return 'The employee’s tax status changed. Ask them to resubmit.';
  return { ...employee, taxStatus: change.after };
}

const validTime = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));

export function restoreEmployeeProfileChanges(value: unknown, employeeIds: ReadonlySet<string>): EmployeeProfileChangeRequest[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.flatMap((candidate): EmployeeProfileChangeRequest[] => {
    const item = object(candidate);
    const id = clean(item.id);
    const employeeId = clean(item.employeeId);
    if (!id || ids.has(id) || !employeeIds.has(employeeId) || !validTime(item.submittedAt)) return [];
    const rawChange = object(item.change);
    let change: EmployeeProfileChange;
    if (rawChange.kind === 'contact') {
      const before = contactFields(rawChange.before);
      const after = contactFields(rawChange.after);
      if (!validContacts(before) || !validContacts(after)) return [];
      change = { kind: 'contact', before, after };
    } else if (rawChange.kind === 'family') {
      const before = familyFields(rawChange.before);
      const after = familyFields(rawChange.after);
      if (!before || !after) return [];
      change = { kind: 'family', before, after };
    } else if (rawChange.kind === 'education') {
      const before = educationFields(rawChange.before);
      const after = educationFields(rawChange.after);
      if (!before || !after) return [];
      change = { kind: 'education', before, after };
    } else if (rawChange.kind === 'tax') {
      const before = taxStatusFields(rawChange.before);
      const after = taxStatusFields(rawChange.after);
      if ((rawChange.before !== null && !before) || !after) return [];
      change = { kind: 'tax', before, after };
    } else return [];
    const record = { id, employeeId, submittedAt: item.submittedAt, change };
    ids.add(id);
    if (item.status === 'Pending') return [{ ...record, status: item.status }];
    const reviewerId = clean(item.reviewerId);
    if ((item.status !== 'Approved' && item.status !== 'Rejected') || !validTime(item.reviewedAt) || !reviewerId) return [];
    return [{ ...record, status: item.status, reviewedAt: item.reviewedAt, reviewerId, note: clean(item.note).slice(0, profileChangeNoteLimit) }];
  });
}
