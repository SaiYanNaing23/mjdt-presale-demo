import { isCalendarDate, type Employee } from './data';
import { readEmployeeRecordDate } from './lib/employee-record-date';
import { staffMovementTypes } from './peopleManagement';

export type StaffMovementKind = typeof staffMovementTypes[number]['id'];
export type PayrollResignationNotice = { submittedOn: string; expectedEnd: string };

export function isPayrollResignationNotice(value: PayrollResignationNotice | undefined): value is PayrollResignationNotice {
  return Boolean(value && isCalendarDate(value.submittedOn) && isCalendarDate(value.expectedEnd) && value.submittedOn <= value.expectedEnd);
}
type StaffAssignment = Pick<Employee, 'department' | 'role' | 'salary'> & { grade?: string };

export type StaffMovement = {
  id: string;
  kind: StaffMovementKind;
  employeeId: string;
  staffNo?: string;
  employeeName?: string;
  date: string;
  order: string;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
  terminationType?: string;
  before: StaffAssignment;
  after: StaffAssignment;
};

export type StaffMovementDraft = {
  kind: StaffMovementKind;
  employeeId: string;
  date: string;
  order: string;
  notes: string;
  positionCodeId?: string;
  gradeCodeId?: string;
  department?: string;
  salary?: number;
  terminationTypeId?: string;
};

const dateInYangon = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Yangon', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function currentMovementDate() {
  const values = Object.fromEntries(dateInYangon.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function isStaffMovementKind(value: unknown): value is StaffMovementKind {
  return staffMovementTypes.some(type => type.id === value);
}

export function staffAssignment({ department, role, salary }: Employee, grade?: string): StaffAssignment {
  return { department, role, salary, grade };
}

export function restoreStaffMovements(value: unknown): StaffMovement[] {
  if (!Array.isArray(value)) return [];
  const isAssignment = (assignment: StaffAssignment | undefined) => assignment && typeof assignment.department === 'string'
    && typeof assignment.role === 'string' && Number.isFinite(assignment.salary)
    && (assignment.grade === undefined || typeof assignment.grade === 'string');
  return value.filter((record): record is StaffMovement => record && typeof record.id === 'string'
    && isStaffMovementKind(record.kind) && typeof record.employeeId === 'string' && isCalendarDate(record.date)
    && typeof record.order === 'string' && typeof record.notes === 'string'
    && (record.staffNo === undefined || typeof record.staffNo === 'string')
    && (record.employeeName === undefined || typeof record.employeeName === 'string')
    && (record.terminationType === undefined || typeof record.terminationType === 'string')
    && isAssignment(record.before) && isAssignment(record.after)).map(record => ({
    ...record, createdAt: readEmployeeRecordDate(record.createdAt), updatedAt: readEmployeeRecordDate(record.updatedAt),
  }));
}
