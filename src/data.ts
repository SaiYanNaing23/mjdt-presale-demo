import type { StaffInformationValues } from './staffInformation';
import type { ApplicationSetting } from './applicationSettings';
import type { EmployeeRecordDates } from './lib/employee-record-date';
import type { LeaveCertificate } from './leaveCertificate';
import type { LeaveEntitlement } from './attendanceSetup';
import type { PayrollTaxNoticeProjection, PayrollTaxSettlement, TaxRateBand } from './payrollTax';
import type { PayrollResignationNotice } from './staffMovement';
import type { PayrollInsuranceItem } from './payrollInsurance';

export const DEMO_DATE = '2026-11-18';
export const DEMO_ATTENDANCE_HISTORY_START = '2026-10-01';

export const initialApplicationSettings: ApplicationSetting[] = ([
  ...['Insurance', 'LeaveDeduction', 'LIPInterest', 'Loan', 'NetPay', 'Overtime', 'SavingEmployer', 'SavingStaff', 'SSB', 'SSBEmployer']
    .map((suffix, index) => ({
      keyName: `AdjustmentType${suffix}`,
      keyValue: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      encrypted: false,
      createdDate: '2017-10-19',
    })),
  { keyName: 'DateDisplayFormatForGrid', keyValue: 'dd-MM-yyyy', encrypted: false, createdDate: '2017-10-19' },
  { keyName: 'GridPageSize', keyValue: '10', encrypted: false, createdDate: '2010-01-06', updatedDate: '2018-02-24' },
  { keyName: 'GroupAdministratorID', keyValue: '00000000-0000-4000-8000-000000000011', encrypted: false, createdDate: '2009-12-30' },
  { keyName: 'GroupAnonymousID', keyValue: '00000000-0000-4000-8000-000000000012', encrypted: false, createdDate: '2009-12-30' },
  { keyName: 'Hr_Email', keyValue: 'hr@example.test', encrypted: false, createdDate: '2022-07-06', updatedDate: '2022-08-15' },
  { keyName: 'IsAccountLock', keyValue: 'True', encrypted: false, createdDate: '2009-12-30' },
  { keyName: 'IsAutoCreateUserRecord', keyValue: 'True', encrypted: false, createdDate: '2018-02-01', updatedDate: '2018-04-23' },
  { keyName: 'IsContractCompany', keyValue: 'False', encrypted: false, createdDate: '2017-07-05', updatedDate: '2017-07-07' },
  { keyName: 'IsDebug', keyValue: 'False', encrypted: false, createdDate: '2010-01-07', updatedDate: '2010-05-04' },
] satisfies ApplicationSetting[]).map(setting => ({ updatedDate: '2026-11-16', ...setting }));
export type OrganizationUnitPath = { department: string; team?: string; section?: string };
export type OrganizationUnitDraft = {
  name: string;
  description: string;
  descriptionMyanmar?: string;
  phone?: string;
  extension?: string;
  address?: string;
  ssbNumber?: string;
  serialNumber?: string;
  costCenter?: string;
};
export type OrganizationTeamRecord = OrganizationUnitDraft & { sections?: OrganizationUnitDraft[] };
export type Department = OrganizationUnitDraft & { teams?: OrganizationTeamRecord[]; isHrDepartment?: true; parentId?: string };
export const initialDepartments: Department[] = [
  { name: 'Admin Team', description: 'Office operations & administration' },
  { name: 'HR Team', description: 'People, policies & employee support', isHrDepartment: true },
  { name: 'Community Relation Dept', description: 'Community engagement & coordination' },
  { name: 'Locator Relation Team', description: 'Locator services & relationships' },
  { name: 'Finance & Account Dept', description: 'Financial operations & accounting' },
  { name: 'Environment Section', description: 'Environmental management & compliance' },
  { name: 'Power Section', description: 'Power supply & electrical operations' },
  { name: 'Water Section', description: 'Water supply & infrastructure' },
  { name: 'Zone Maintenance & Security Section', description: 'Site maintenance & security operations' },
];

// The workbook departments also seed the demo approver groups.
export const departments = initialDepartments.map(department => department.name);

export function normalizeDepartmentName(name: string) {
  return name.normalize('NFC').trim().replace(/\s+/gu, ' ');
}
export type Page = 'Overview' | 'Organization' | 'Employees' | 'Attendance' | 'Leave requests' | 'Overtime' | 'Payroll' | 'Reports' | 'Settings';
export type EmployeeEducation = {
  institution: string;
  qualification: string;
  degree?: string;
  fieldOfStudy: string;
  graduationYear: string;
  location?: string;
  country?: string;
  fromDate?: string;
  toDate?: string;
};
export type EmployeeEducationRecord = EmployeeEducation & { id: string };
export type EmployeeFamilyMember = { id: string; name: string; relationship: string; dateOfBirth: string; occupationId?: string };
export type EmployeeAsset = EmployeeRecordDates & { id: string; asset: string; assetTag: string; issued: string; returned?: string; propertyTypeId?: string };
export type EmployeeBankAccount = { bankName: string; accountReference: string; bankId?: string; accountTypeId?: string; branchId?: string };
export type EmployeeTaxDetails = { taxpayerId: string; spouseInsurance: 'employee-and-spouse' | 'employee-only' | '' };
export type EmployeeTaxStatus = {
  enabled: boolean;
  father: boolean;
  mother: boolean;
  spouse: boolean;
  childCount: number;
  employeeLifeInsurance: number;
  spouseLifeInsurance: number;
};
export type FinancialYear = { startDate: string; endDate: string };
export type AttendanceHoliday = { id: string; name: string; date: string; thingyan?: boolean; createdAt?: string; updatedAt?: string };
export const shiftWeekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export type ShiftWeekday = typeof shiftWeekdays[number];
export const defaultShiftWorkingDays: readonly ShiftWeekday[] = shiftWeekdays.slice(0, 5);
export type AttendanceShift = { id: string; name: string; startTime: string; endTime: string; workingDays: ShiftWeekday[]; fullDay?: boolean };
export type WeeklyShiftSchedule = Record<ShiftWeekday, string>;
export const approvalWorkflows = ['Leave', 'Overtime'] as const;
export type ApprovalWorkflow = typeof approvalWorkflows[number];
export type ApproverGroup = {
  id: string;
  code: string;
  name: string;
  workflow: ApprovalWorkflow;
  departments: string[];
  classType: string;
  approverIds: string[];
  sequential?: boolean;
  createdAt?: string;
};
export type ApproverGroupDraft = Omit<ApproverGroup, 'id' | 'createdAt'>;

export const initialApproverGroups: ApproverGroup[] = departments.map((department, index) => ({
  id: `AP-${index + 1}`,
  code: `AP-${index + 1}`,
  name: department,
  workflow: 'Leave',
  departments: [department],
  classType: index < 5 ? 'Class A' : 'Class B',
  approverIds: ['EMP-0102', 'EMP-0115'],
}));

export type EmployeeOption = EmployeeRecordDates & { id: string; name: string; code?: string };
export type EmployeeClassType = EmployeeOption & { overtimeRate: number | null };
export const payrollAllowancePayMethods = ['Fixed Amount', 'Multiply By Attendance Day'] as const;
export type PayrollAllowancePayMethod = typeof payrollAllowancePayMethods[number];
export type PayrollTypeOptions = {
  code?: string;
  allowanceAmount?: number;
  includeInPayroll?: boolean;
  payMethod?: PayrollAllowancePayMethod;
};
export type PayrollType = EmployeeRecordDates & PayrollTypeOptions & { id: string; name: string; builtIn?: boolean };
export type PayrollAllowanceType = PayrollType;
export type PayrollDeductionType = PayrollType;
export type PayrollInsuranceType = EmployeeRecordDates & { id: string; code: string; name: string };
export const payrollInsuranceTypeCodeLimit = 20;
export const payrollInsuranceTypeDescriptionLimit = 50;
export const initialPayrollInsuranceTypes: PayrollInsuranceType[] = [
  { id: 'life-insurance', code: 'Life Insurance', name: 'Life Insurance', createdAt: '2022-01-18T13:44:37+06:30' },
];
export type PayrollAdjustmentKind = 'allowance' | 'deduction';
export type EmployeePayrollAssignment = EmployeeRecordDates & {
  typeId: string;
  amount: number;
  startDate?: string;
  targetDate?: string;
  changedAmount?: number;
  percentageOfBasicPay?: number;
  multiplyBasicPayWith?: number;
  additionalAmount?: number;
  remark?: string;
};
export type EmployeeAllowanceAssignment = EmployeePayrollAssignment;
export type EmployeeDeductionAssignment = EmployeePayrollAssignment;
export type PayrollAdjustmentDraft = {
  kind: PayrollAdjustmentKind;
  employeeId: string;
  typeId: string;
  month: string;
  amount: number;
  additionalAmount: number;
};
export type PayrollAdjustment = PayrollAdjustmentDraft & EmployeeRecordDates & { id: string; upload?: { from: string; to: string } };
export type PayrollAdjustmentUploadDraft = Pick<PayrollAdjustmentDraft, 'kind' | 'typeId'> & {
  fixed?: boolean;
  department: string;
  from: string;
  to: string;
};
export type PayrollAdjustmentUploadRow = Pick<PayrollAdjustmentDraft, 'employeeId' | 'amount'>;
export const allPayrollAdjustmentDepartments = 'all-payroll-adjustment-departments';
export const payrollAdjustmentUploadLimit = 1000;
export type PayrollGroupDraft = { name: string; from: string; to: string; notes: string; departments: string[]; approverId: string };
export type PayrollDeductionRates = { latePerMinute: number | null; unpaidLeavePerDay: number | null };
export const initialPayrollDeductionRates: PayrollDeductionRates = { latePerMinute: null, unpaidLeavePerDay: null };
type PayrollPayItem = { name: string; amount: number };
export type PayrollGeneratedRow = {
  employeeId: string;
  staffNo?: string;
  name: string;
  department: string;
  role: string;
  grade?: string;
  salary: number;
  actualPay?: number;
  currency?: string;
  payType?: string;
  shiftCode?: string;
  workingDays?: number;
  offDays?: number;
  bonus?: number;
  loan?: number;
  insurance?: number;
  insuranceItems?: PayrollInsuranceItem[];
  insuranceRelief?: number;
  taxSettlement?: PayrollTaxSettlement | null;
  taxNoticeProjection?: PayrollTaxNoticeProjection | null;
  saving?: number;
  employerProvidentFund?: number;
  payrollAdjustment?: number;
  allowance: number;
  deduction: number;
  allowanceItems?: PayrollPayItem[];
  deductionItems?: PayrollPayItem[];
  oneTimeAllowance?: number;
  historyUpdatedAt?: string;
  taxAdjusted?: boolean;
  ssbEmployee?: number;
  ssbEmployer?: number;
  ssbNumber?: string;
  lateArrivals?: number | null;
  lateMinutes?: number | null;
  lateDeduction?: number | null;
  approvedLeaveDays?: number;
  unpaidLeaveDays?: number;
  unpaidLeaveWorkDays?: number;
  unpaidLeaveDeduction?: number | null;
  overtimeHours?: number;
  overtimePay?: number | null;
  grossPay: number | null;
  incomeTax: number | null;
  netPay: number | null;
};
export type PayrollHistoryRowPatch = Partial<Pick<PayrollGeneratedRow,
  'workingDays' | 'allowance' | 'bonus' | 'overtimePay' | 'deduction' | 'unpaidLeaveDeduction'
  | 'lateDeduction' | 'loan' | 'grossPay' | 'incomeTax' | 'saving'>>;
export type PayrollGroup = Pick<PayrollGroupDraft, 'name' | 'notes'> & Partial<Pick<PayrollGroupDraft, 'from' | 'to' | 'departments' | 'approverId'>> & {
  id: string;
  ownerId: string;
  period: string;
  employeeIds: string[];
  source?: 'payroll-process';
  payTypeId?: string;
  payType?: string;
} & ({ status: 'Draft' } | ({ generatedAt: string; rows: PayrollGeneratedRow[]; deductionRates?: PayrollDeductionRates; taxRateBands?: TaxRateBand[] }
  & ({ status: 'Generated' } | { status: 'Published'; publishedAt: string })));

export type EmployeePayslip = {
  groupId: string;
  groupName: string;
  period: string;
  from: string;
  to: string;
  publishedAt: string;
  row: PayrollGeneratedRow;
  taxRateBands?: readonly TaxRateBand[];
};

export function payrollGroupDateRange(group: Pick<PayrollGroup, 'period' | 'from' | 'to'>) {
  if (isCalendarDate(group.from) && isCalendarDate(group.to) && group.from <= group.to) return { from: group.from, to: group.to };
  const monthStart = `${group.period}-01`;
  const from = isCalendarDate(monthStart) ? monthStart : `${DEMO_DATE.slice(0, 7)}-01`;
  const lastDay = new Date(`${from}T00:00:00Z`);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  return { from, to: lastDay.toISOString().slice(0, 10) };
}

export function isPayrollGroupEmployeeEligible(
  employee: Pick<Employee, 'excludeFromPayroll' | 'joined' | 'department'>, endDate: string, departments?: readonly string[],
) {
  return !employee.excludeFromPayroll && (!employee.joined || employee.joined <= endDate)
    && (!departments || departments.includes(employee.department));
}

export function payrollAssignmentAmount(assignment: EmployeePayrollAssignment, basicPay: number, through: string): number | undefined {
  if (assignment.startDate && assignment.startDate > through) return undefined;
  const base = assignment.changedAmount !== undefined && (!assignment.targetDate || assignment.targetDate <= through)
    ? assignment.changedAmount
    : assignment.percentageOfBasicPay !== undefined ? Math.round(basicPay * assignment.percentageOfBasicPay / 100)
    : assignment.multiplyBasicPayWith !== undefined ? Math.round(basicPay * assignment.multiplyBasicPayWith)
    : assignment.amount;
  return base + (assignment.additionalAmount ?? 0);
}

export function employeePayrollBreakdown(
  employee: Pick<Employee, 'id' | 'salary' | 'allowance' | 'deduction' | 'allowanceAssignments' | 'deductionAssignments'>,
  allowanceTypes: readonly PayrollAllowanceType[], deductionTypes: readonly PayrollDeductionType[],
  payroll?: { period: string; from?: string; to: string; adjustments: readonly PayrollAdjustment[]; attendanceDays?: number; employmentFraction?: number },
) {
  const monthlyAdjustments = payroll?.adjustments.filter(entry => entry.employeeId === employee.id && entry.month === payroll.period
    && (!entry.upload || (entry.upload.from <= payroll.to && (!payroll.from || entry.upload.to >= payroll.from)))) ?? [];
  function items(kind: PayrollAdjustmentKind, monthly: PayrollPayItem, assignments: readonly EmployeePayrollAssignment[], types: readonly PayrollType[]) {
    const typeFor = (typeId: string) => types.find(type => type.id === typeId);
    const regular = assignments.flatMap(assignment => {
      const type = typeFor(assignment.typeId);
      if (kind === 'allowance' && type?.includeInPayroll === false) return [];
      const amount = payrollAssignmentAmount(assignment, employee.salary, payroll?.to ?? DEMO_DATE);
      if (amount === undefined) return [];
      const name = type?.name ?? assignment.typeId;
      const attendanceBased = kind === 'allowance' && type?.payMethod === 'Multiply By Attendance Day';
      const namedProration = kind === 'allowance' && /\b(travel|transportation|shift leader|team leader|maintenance|seniority|cost of living)\b/i.test(name);
      const units = attendanceBased ? (payroll?.attendanceDays ?? 0) : namedProration ? (payroll?.employmentFraction ?? 1) : 1;
      return [{ name, amount: Math.round(amount * units) }];
    });
    const month = monthlyAdjustments.flatMap(item => {
      const type = typeFor(item.typeId);
      if (item.kind !== kind || (kind === 'allowance' && type?.includeInPayroll === false)) return [];
      return [{ name: type?.name ?? item.typeId, amount: item.amount + item.additionalAmount }];
    });
    return { lines: [monthly, ...regular, ...month], oneTimeTotal: month.reduce((sum, item) => sum + item.amount, 0) };
  }
  const { lines: allowanceItems, oneTimeTotal: oneTimeAllowance } = items('allowance',
    { name: 'Monthly allowance', amount: employee.allowance }, employee.allowanceAssignments ?? [], allowanceTypes);
  const { lines: deductionItems } = items('deduction',
    { name: 'Monthly deduction', amount: employee.deduction }, employee.deductionAssignments ?? [], deductionTypes);
  return {
    allowanceItems,
    deductionItems,
    oneTimeAllowance,
    allowance: allowanceItems.reduce((sum, item) => sum + item.amount, 0),
    deduction: deductionItems.reduce((sum, item) => sum + item.amount, 0),
  };
}

export const initialPayrollAllowanceTypes: PayrollAllowanceType[] = [
  { id: 'travel-allowance', name: 'Travel Allowance' },
];

export const initialEmployeeClassTypes: EmployeeClassType[] = ['Class A', 'Class B'].map(name => ({
  id: name, name, overtimeRate: null,
}));

export const initialEmployeeRaces: EmployeeOption[] = [
  'Bamar', 'Chin', 'Kachin', 'Kayah', 'Kayin', 'Mon', 'Rakhine', 'Shan', 'Mixed', 'Other', 'Prefer not to say',
].map(name => ({ id: name, name }));

export const initialEmployeeReligions: EmployeeOption[] = [
  'Buddhism', 'Christianity', 'Hinduism', 'Islam', 'Traditional beliefs', 'None', 'Other', 'Prefer not to say',
].map(name => ({ id: name, name }));

export type Employee = {
  payTypeId?: string;
  id: string; name: string; role: string; department: string; email: string;
  staffNo?: string;
  organizationAssignment?: OrganizationUnitPath;
  positionCodeId?: string; gradeCodeId?: string; employmentEndedOn?: string;
  payrollResignationNotice?: PayrollResignationNotice;
  joined: string; shift: string; classType: string;
  salary: number; allowance: number; deduction: number; checkIn: string; checkOut: string;
  status: 'Present' | 'Late' | 'On leave' | 'Absent';
  photo?: string;
  phone?: string;
  dateOfBirth?: string;
  gender?: string;
  race?: string;
  religion?: string;
  nationalityId?: string;
  cardTypeId?: string;
  maritalStatus?: string;
  nrcNumber?: string;
  staffInformation?: StaffInformationValues;
  education?: EmployeeEducation;
  educationRecords?: EmployeeEducationRecord[];
  familyMembers?: EmployeeFamilyMember[];
  assets?: EmployeeAsset[];
  bankAccount?: EmployeeBankAccount | null;
  taxDetails?: EmployeeTaxDetails | null;
  taxStatus?: EmployeeTaxStatus;
  ssbStatus?: boolean;
  ssbNumber?: string;
  shiftSchedule?: WeeklyShiftSchedule;
  isHod?: boolean;
  noFingerprint?: boolean;
  fingerprintId?: string;
  fingerprintAssignedAt?: string;
  fingerprintUpdatedAt?: string;
  isOperator?: boolean;
  excludeFromPayroll?: boolean;
  overtimeInformation?: string;
  attendanceCardNumber?: string;
  employmentStatus?: EmploymentStatus;
  allowanceAssignments?: EmployeeAllowanceAssignment[];
  deductionAssignments?: EmployeeDeductionAssignment[];
};

export type EmployeeProfilePatch = Partial<Pick<Employee,
  'payTypeId' |
  'name' | 'email' | 'photo' | 'phone' | 'dateOfBirth' | 'gender' | 'race' | 'religion' | 'nationalityId' | 'cardTypeId' | 'maritalStatus' | 'nrcNumber' | 'staffInformation' |
  'role' | 'positionCodeId' | 'gradeCodeId' | 'department' | 'classType' | 'joined' | 'employmentStatus' |
  'salary' | 'allowance' | 'deduction' | 'shift' | 'educationRecords' | 'familyMembers' | 'assets' | 'bankAccount' | 'taxDetails' | 'taxStatus' | 'ssbStatus' | 'ssbNumber' |
  'isHod' | 'noFingerprint' | 'fingerprintId' | 'isOperator' | 'excludeFromPayroll' | 'overtimeInformation' | 'attendanceCardNumber' |
  'allowanceAssignments' | 'deductionAssignments'
>>;

export function isEmployeeOperator(employee: Employee) {
  return employee.isOperator ?? (employee.role.toLowerCase() === 'operator');
}

export function employeeOptionName(id: string, catalog: readonly EmployeeOption[]): string {
  return catalog.find(option => option.id === id)?.name ?? id;
}

export function findApproverGroup(
  groups: readonly ApproverGroup[], workflow: ApprovalWorkflow, employee: Pick<Employee, 'department' | 'classType'>,
) {
  const scoped = groups.filter(group => group.workflow === workflow && group.departments.includes(employee.department));
  return scoped.find(group => group.classType === employee.classType)
    ?? scoped.find(group => group.classType === '');
}

export function employeeOvertimeRate(employee: Employee | undefined, classes: readonly EmployeeClassType[]): number | null {
  return classes.find(classType => classType.id === employee?.classType)?.overtimeRate ?? null;
}

export function employeeOvertimeAmount(actualHours: number, rate: number | null): number | null {
  if (rate === null || !Number.isFinite(actualHours) || actualHours < 0 || !Number.isSafeInteger(rate) || rate < 0) return null;
  const amount = Math.round(actualHours * rate);
  return Number.isSafeInteger(amount) ? amount : null;
}

export const initialAttendanceShifts: AttendanceShift[] = [
  { id: 'Day', name: 'Day', startTime: '09:00', endTime: '18:00', workingDays: [...defaultShiftWorkingDays] },
  { id: 'Early', name: 'Early', startTime: '07:00', endTime: '16:00', workingDays: [...defaultShiftWorkingDays] },
  { id: 'Evening', name: 'Evening', startTime: '14:00', endTime: '22:00', workingDays: [...defaultShiftWorkingDays] },
];

type ShiftClock = Pick<AttendanceShift, 'startTime' | 'endTime' | 'fullDay'>;
const minutesPerDay = 24 * 60;

export function shiftClockMinutes(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

export function shiftEndsNextDay(shift: ShiftClock) {
  return shift.fullDay === true || shift.endTime < shift.startTime;
}

export function scheduledShiftMinutes(shift: ShiftClock) {
  return shiftClockMinutes(shift.endTime) - shiftClockMinutes(shift.startTime) + (shiftEndsNextDay(shift) ? minutesPerDay : 0);
}

export function attendancePunchWindow(checkIn: string, checkOut: string, shift?: ShiftClock) {
  const clockTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (!clockTime.test(checkIn) || !clockTime.test(checkOut)) return null;
  const start = shiftClockMinutes(checkIn);
  const end = shiftClockMinutes(checkOut);
  if (end < start && shift && !shiftEndsNextDay(shift)) return null;
  const nextDay = end < start || (end === start && shift?.fullDay === true);
  return { start, end: end + (nextDay ? minutesPerDay : 0) };
}

export function formatShiftHours(shift: AttendanceShift) {
  const suffix = shift.fullDay ? ' (24 hours, next day)' : shiftEndsNextDay(shift) ? ' (next day)' : '';
  return `${shift.startTime} – ${shift.endTime}${suffix}`;
}

export function formatShiftWorkingDays({ workingDays }: AttendanceShift) {
  return workingDays.map(day => day.slice(0, 3)).join(', ');
}

export function isWeeklyShiftSchedule(value: unknown): value is WeeklyShiftSchedule {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== shiftWeekdays.length) return false;
  const schedule = value as Record<string, unknown>;
  return shiftWeekdays.every(day => Object.hasOwn(schedule, day) && typeof schedule[day] === 'string');
}

export function employeeShiftWeek(
  { shift, shiftSchedule }: Pick<Employee, 'shift' | 'shiftSchedule'>, shifts: readonly AttendanceShift[],
): WeeklyShiftSchedule {
  if (shiftSchedule) return shiftSchedule;
  const workingDays = shifts.find(item => item.id === shift)?.workingDays ?? defaultShiftWorkingDays;
  return Object.fromEntries(shiftWeekdays.map(day => [day, workingDays.includes(day) ? shift : ''])) as WeeklyShiftSchedule;
}

export function employeeShiftForDate(employee: Pick<Employee, 'shift' | 'shiftSchedule'>, date: string, shifts: readonly AttendanceShift[]): string {
  if (!isCalendarDate(date)) return '';
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return employeeShiftWeek(employee, shifts)[shiftWeekdays[(day + 6) % 7]];
}

export function attendanceHolidayKey({ name, date }: Omit<AttendanceHoliday, 'id'>) {
  return `${date}:${name.normalize('NFC').trim().toLowerCase()}`;
}

const demoProgramStaffIds = ['EMP-0248', 'EMP-0102', 'EMP-0115', 'EMP-0206', 'EMP-0221', 'EMP-0256', 'EMP-0268', 'EMP-0279'];
const demoAssetTypes = ['Laptop', 'Access card', 'Mobile phone', 'Safety equipment'];

export function demoEmployeeProgramRoster(employees: readonly Employee[]) {
  return demoProgramStaffIds.flatMap(id => employees.filter(employee => employee.id === id));
}

export const medicalCheckupStatuses = ['Scheduled', 'Completed'] as const;
export type MedicalCheckupStatus = typeof medicalCheckupStatuses[number];
export type MedicalCheckup = EmployeeRecordDates & {
  id: string;
  employeeId: string;
  checkup: string;
  appointment: string;
  status: MedicalCheckupStatus;
  remark?: string;
};

export function demoMedicalCheckups(employees: readonly Employee[]): MedicalCheckup[] {
  return demoEmployeeProgramRoster(employees).map((employee, index) => ({
    id: `demo-medical-checkup-${employee.id}`,
    employeeId: employee.id,
    checkup: 'Annual screening',
    appointment: index < 4 ? '2026-11-12' : '2026-11-24',
    status: index < 4 ? 'Completed' : 'Scheduled',
    remark: index < 4 ? 'Routine screening completed.' : 'Appointment confirmed with the clinic.',
  }));
}

export const trainingStatuses = ['Enrolled', 'In Progress', 'Completed'] as const;
export type TrainingStatus = typeof trainingStatuses[number];
export type TrainingRecord = EmployeeRecordDates & {
  id: string;
  employeeId: string;
  course: string;
  courseId?: string;
  trainingType: string;
  status: TrainingStatus;
  date?: string;
  hours?: number;
};

const demoTrainingCourses = ['Workplace induction', 'Equipment safety', 'First aid', 'Payroll fundamentals'];

export function demoTrainingRecords(employees: readonly Employee[]): TrainingRecord[] {
  return demoEmployeeProgramRoster(employees).map((employee, index) => ({
    id: `demo-training-${employee.id}`,
    employeeId: employee.id,
    course: demoTrainingCourses[index % demoTrainingCourses.length],
    trainingType: index % demoTrainingCourses.length < 2 ? 'Internal' : 'External',
    status: index < 3 ? 'Enrolled' : 'Completed',
    hours: [3, 2.5, 4, 6][index % 4],
  }));
}

export const contractAlertStatuses = ['Due for review', 'Accepted', 'Extended'] as const;
export type ContractAlertStatus = typeof contractAlertStatuses[number];
export type ContractAlert = { id: string; employeeId: string; starts?: string; expires: string; status: ContractAlertStatus };

const demoContractDates = ['2026-11-25', '2026-11-30', '2026-12-02', '2026-12-05', '2026-12-10', '2026-12-11', '2026-12-14', '2026-12-18'];

export function demoContractAlerts(employees: readonly Employee[]): ContractAlert[] {
  return demoEmployeeProgramRoster(employees).map((employee, index) => ({
    id: `demo-contract-${employee.id}`,
    employeeId: employee.id,
    starts: `2025-${demoContractDates[index].slice(5)}`,
    expires: demoContractDates[index],
    status: 'Due for review',
  }));
}

export function employeeEducationRecords(employee: Employee): EmployeeEducationRecord[] {
  if (employee.educationRecords) return employee.educationRecords;
  return employee.education ? [{ ...employee.education, id: `legacy-education-${employee.id}` }] : [];
}

export function employeeAssets(employee: Employee): EmployeeAsset[] {
  if (employee.assets) return employee.assets;
  const index = demoProgramStaffIds.indexOf(employee.id);
  if (index < 0) return [];
  return [{
    id: `demo-asset-${employee.id}`,
    asset: demoAssetTypes[index % demoAssetTypes.length],
    assetTag: `MJTD-${501 + index}`,
    issued: initialEmployees.find(person => person.id === employee.id)?.joined ?? employee.joined,
  }];
}

export function employeeBankAccount(employee: Employee): EmployeeBankAccount | null {
  if (employee.bankAccount !== undefined) return employee.bankAccount;
  return { bankName: 'Demo Bank', accountReference: `DEMO-${employee.id.slice(-4)}` };
}

function demoInsuranceDetails(index: number): EmployeeTaxDetails | null {
  if (index < 0) return null;
  return { taxpayerId: '', spouseInsurance: index % 3 === 0 ? 'employee-and-spouse' : 'employee-only' };
}

export function employeeTaxDetails(employee: Employee): EmployeeTaxDetails | null {
  if (employee.taxDetails !== undefined) return employee.taxDetails;
  const index = demoProgramStaffIds.indexOf(employee.id);
  return demoInsuranceDetails(index);
}

export const employmentStatuses = ['Internship', 'Probation', 'Permanent'] as const;
export type EmploymentStatus = (typeof employmentStatuses)[number];
export const DEFAULT_CARRYOVER_EXPIRY = '12-31';

export type LeaveTypeSetup = {
  code: string;
  description: string;
  maxDays: number | null;
  entitled: boolean;
  entitlementMonths: number | null;
  entitlementDays: number | null;
  deductDays: number | null;
  allowsHalfDay: boolean;
  gender: 'Both' | 'M' | 'F';
  monthlyLimit: number;
  carryToNextYear: boolean;
  validYear: number | null;
  paid: boolean;
};

export type LeaveTypePolicy = {
  id: string;
  name: string;
  annualDays: Record<EmploymentStatus, number | null>;
  carryoverDays: number;
  carryoverExpiresOn?: string;
  setup?: LeaveTypeSetup;
  createdAt?: string;
  updatedAt?: string;
};

export type LeaveRules = {
  morningCutoff: string;
  enforceMorningCutoff: boolean;
  requireAfternoonFingerprint: boolean;
  earlyDepartureCutoff: string;
  requireFullDayForEarlyDeparture: boolean;
};

function demoLeaveType(id: string, name: string, code: string, description: string, maxDays: number | null,
  options: Partial<LeaveTypeSetup>, audit: { createdAt?: string; updatedAt?: string }, allowance = maxDays): LeaveTypePolicy {
  return {
    id, name, annualDays: { Internship: allowance, Probation: allowance, Permanent: allowance }, carryoverDays: 0,
    setup: {
      code, description, maxDays, entitled: true, entitlementMonths: 0, entitlementDays: null, deductDays: null,
      allowsHalfDay: true, gender: 'Both', monthlyLimit: 0, carryToNextYear: false, validYear: null, paid: false, ...options,
    },
    ...audit,
  };
}

export const initialLeaveTypes: LeaveTypePolicy[] = [
  demoLeaveType('casual-leave', 'Casual Leave', 'Casual Leave', 'Casual Leave', 6,
    { entitlementMonths: 6, entitlementDays: 6, monthlyLimit: 6, paid: true },
    { createdAt: '2012-09-26T14:19:28+06:30', updatedAt: '2022-04-01T09:48:46+06:30' }),
  demoLeaveType('annual-leave', 'Annual leave', 'Annual Leave', 'Annual Leave', 10,
    { entitlementDays: 10, carryToNextYear: true, paid: true },
    { createdAt: '2012-09-26T14:26:42+06:30', updatedAt: '2022-04-01T09:49:01+06:30' }, 12),
  demoLeaveType('sick-leave', 'Sick leave', 'Medical / Sick Leave', 'Medical / Sick Leave', 30,
    { entitlementMonths: 6, entitlementDays: 10, monthlyLimit: 30, paid: true },
    { createdAt: '2017-11-21T11:12:55+06:30', updatedAt: '2019-01-25T16:59:28+06:30' }, null),
  demoLeaveType('maternity-leave', 'Maternity Leave', 'Maternity Leave', 'Maternity Leave', 98,
    { entitlementMonths: 12, allowsHalfDay: false, gender: 'F', monthlyLimit: 98, paid: true },
    { createdAt: '2017-11-23T13:52:46+06:30', updatedAt: '2018-06-15T14:24:07+06:30' }),
  demoLeaveType('compensation-leave', 'Compensatory (Matrix) Leave', 'Compensation', 'Compensatory (Matrix) Leave', 10,
    { allowsHalfDay: false, monthlyLimit: 10 },
    { createdAt: '2018-04-25T16:28:54+06:30', updatedAt: '2018-06-15T17:20:31+06:30' }),
  demoLeaveType('paternity-leave', 'Paternity Leave', 'Paternity Leave', 'Paternity Leave', 15,
    { entitlementMonths: 6, entitlementDays: 15, allowsHalfDay: false, gender: 'M', monthlyLimit: 15 },
    { createdAt: '2018-04-29T21:21:12+06:30', updatedAt: '2019-06-19T11:17:22+06:30' }),
  demoLeaveType('unpaid-leave', 'Unpaid leave', 'Leave Without Pay', 'Leave Without Pay', 30,
    { entitled: false, entitlementDays: 0, deductDays: 1 },
    { createdAt: '2018-12-06T16:49:07+06:30', updatedAt: '2022-03-25T09:47:23+06:30' }, null),
  demoLeaveType('marriage-leave', 'Marriage Leave', 'Marriage Leave', 'Marriage Leave', 5,
    { entitlementMonths: 3 }, { createdAt: '2018-12-07T10:00:08+06:30' }),
  demoLeaveType('funeral-leave', 'Funeral Leave', 'Funeral Leave', 'Funeral Leave', 5,
    { entitlementMonths: 1, allowsHalfDay: false, monthlyLimit: 5 },
    { createdAt: '2019-06-11T13:01:16+06:30', updatedAt: '2019-06-11T13:17:07+06:30' }),
  demoLeaveType('absent', 'Absent', 'Absent', 'Absent', 3, { monthlyLimit: 3 }, {}),
  { id: 'personal-leave', name: 'Personal leave', annualDays: { Internship: null, Probation: null, Permanent: null }, carryoverDays: 0 },
];

export const initialLeaveRules: LeaveRules = {
  morningCutoff: '09:00',
  enforceMorningCutoff: true,
  requireAfternoonFingerprint: true,
  earlyDepartureCutoff: '10:00',
  requireFullDayForEarlyDeparture: true,
};

export type LeaveRequest = {
  id: string; employeeId: string; type: string; from: string; to: string; days: number; period: string;
  handover: string; reason: string; status: 'Pending' | 'Approved' | 'Rejected'; note?: string;
  leaveTypeId?: string; handoverId?: string; handoverRemark?: string;
  shift?: string; certificate?: LeaveCertificate; createdAt?: string; updatedAt?: string;
};
type OvertimeStatus = 'Pending' | 'Approved' | 'Rejected' | 'Returned';
type OvertimeTypeSnapshot = { overtimeTypeId?: string; overtimeTypeName?: string };
export type OvertimeApproval = {
  approverIds: string[];
  completed: { approverId: string; reviewedBy: string; reviewedAt: string; note?: string }[];
};
export type OvertimePlanDraft = {
  employeeId: string;
  date: string;
  start: string;
  end: string;
  reason: string;
  approverId: string;
  overtimeTypeId: string;
};
export type OvertimePlanSource = 'manual' | 'excel' | 'emergency';
export type OvertimePlan = Omit<OvertimePlanDraft, 'overtimeTypeId'> & OvertimeTypeSnapshot & {
  id: string;
  hours: number;
  status: OvertimeStatus;
  note?: string;
  emergency?: boolean;
  source?: OvertimePlanSource;
  batchId?: string;
  approval?: OvertimeApproval;
};
export type OvertimeRequestDraft = {
  employeeId: string; date: string; actual: number; reason: string;
  source?: 'manual' | 'attendance'; emergencyTypeId?: string;
};
export type OvertimeRequest = Omit<OvertimeRequestDraft, 'emergencyTypeId'> & OvertimeTypeSnapshot & {
  id: string;
  planId?: string;
  planned: number;
  status: OvertimeStatus;
  note?: string;
  start?: string;
  end?: string;
  originalActual?: number;
  approval?: OvertimeApproval;
};
export type OvertimeSetupRule = EmployeeRecordDates & {
  id: string; name: string; code: string; value: string; start?: string; end?: string; enabled: boolean;
  periodStart?: string; periodEnd?: string; periodMonth?: string; weekNumber?: number;
  periodMonthStart?: string; periodMonthEnd?: string;
  classType?: string; workDays?: number; fixed?: boolean;
};
export type OvertimeRuleTab = 'types' | 'periods' | 'rates' | 'subtract';
export type OvertimeSetup = Record<OvertimeRuleTab, OvertimeSetupRule[]>;

export function findOvertimePlan(plans: readonly OvertimePlan[], employeeId: string, date: string) {
  return plans.find(plan => plan.employeeId === employeeId && plan.date === date
    && (plan.status === 'Pending' || plan.status === 'Approved'));
}
export type Announcement = { id: string; title: string; body: string; category: string; date: string };

export const initialEmployees: Employee[] = [
  { id: 'EMP-0301', name: 'Liam Brooks', role: 'Operator', department: 'Water Section', email: 'liam.brooks@studio.demo', joined: '2024-08-12', shift: 'Early', classType: 'Class B', salary: 680000, allowance: 50000, deduction: 15000, checkIn: '06:53', checkOut: '16:04', status: 'Present' },
  { id: 'EMP-0302', name: 'Mia Parker', role: 'Housekeeper', department: 'Admin Team', email: 'mia.parker@studio.demo', joined: '2025-06-16', shift: 'Day', classType: 'Class B', salary: 560000, allowance: 45000, deduction: 12000, checkIn: '08:49', checkOut: '—', status: 'Present' },
  { id: 'EMP-0248', name: 'Alex Morgan', role: 'HR Executive', department: 'HR Team', email: 'alex.morgan@studio.demo', joined: '2024-03-12', shift: 'Day', classType: 'Class A', salary: 850000, allowance: 80000, deduction: 25000, checkIn: '08:52', checkOut: '—', status: 'Present' },
  { id: 'EMP-0102', name: 'Sarah Chen', role: 'HR Manager', department: 'HR Team', email: 'sarah.chen@studio.demo', joined: '2022-08-01', shift: 'Day', classType: 'Class A', salary: 1800000, allowance: 150000, deduction: 55000, checkIn: '08:45', checkOut: '—', status: 'Present' },
  { id: 'EMP-0115', name: 'Daniel Lee', role: 'Finance Manager', department: 'Finance & Account Dept', email: 'daniel.lee@studio.demo', joined: '2023-01-16', shift: 'Day', classType: 'Class A', salary: 1600000, allowance: 120000, deduction: 45000, checkIn: '08:58', checkOut: '—', status: 'Present' },
  { id: 'EMP-0183', name: 'Maya Wilson', role: 'Operations Lead', department: 'Admin Team', email: 'maya.wilson@studio.demo', joined: '2023-06-19', shift: 'Day', classType: 'Class A', salary: 1400000, allowance: 100000, deduction: 40000, checkIn: '09:12', checkOut: '—', status: 'Late' },
  { id: 'EMP-0206', name: 'Chloe Bennett', role: 'Community Officer', department: 'Community Relation Dept', email: 'chloe.bennett@studio.demo', joined: '2024-02-05', shift: 'Day', classType: 'Class A', salary: 780000, allowance: 65000, deduction: 20000, checkIn: '08:56', checkOut: '—', status: 'Present' },
  { id: 'EMP-0221', name: 'James Park', role: 'Relations Executive', department: 'Locator Relation Team', email: 'james.park@studio.demo', joined: '2024-05-13', shift: 'Day', classType: 'Class A', salary: 750000, allowance: 60000, deduction: 20000, checkIn: '—', checkOut: '—', status: 'On leave' },
  { id: 'EMP-0234', name: 'Sophie Carter', role: 'Environment Officer', department: 'Environment Section', email: 'sophie.carter@studio.demo', joined: '2024-07-01', shift: 'Early', classType: 'Class B', salary: 700000, allowance: 75000, deduction: 18000, checkIn: '06:55', checkOut: '15:58', status: 'Present' },
  { id: 'EMP-0256', name: 'Ethan Hayes', role: 'Electrical Engineer', department: 'Power Section', email: 'ethan.hayes@studio.demo', joined: '2024-09-09', shift: 'Day', classType: 'Class B', salary: 950000, allowance: 85000, deduction: 28000, checkIn: '08:49', checkOut: '—', status: 'Present' },
  { id: 'EMP-0268', name: 'Emily Davis', role: 'Water Engineer', department: 'Water Section', email: 'emily.davis@studio.demo', joined: '2025-01-06', shift: 'Day', classType: 'Class B', salary: 900000, allowance: 80000, deduction: 26000, checkIn: '—', checkOut: '—', status: 'Absent' },
  { id: 'EMP-0279', name: 'Owen Mitchell', role: 'Security Supervisor', department: 'Zone Maintenance & Security Section', email: 'owen.mitchell@studio.demo', joined: '2025-03-17', shift: 'Evening', classType: 'Class B', salary: 650000, allowance: 70000, deduction: 15000, checkIn: '13:52', checkOut: '—', status: 'Present' },
  { id: 'EMP-0285', name: 'Olivia Tan', role: 'Admin Assistant', department: 'Admin Team', email: 'olivia.tan@studio.demo', joined: '2026-09-07', shift: 'Day', classType: 'Class A', salary: 600000, allowance: 50000, deduction: 15000, checkIn: '09:08', checkOut: '—', status: 'Late' },
  { id: 'EMP-0291', name: 'Nathan Reed', role: 'Accountant', department: 'Finance & Account Dept', email: 'nathan.reed@studio.demo', joined: '2026-11-02', shift: 'Day', classType: 'Class A', salary: 800000, allowance: 60000, deduction: 22000, checkIn: '08:51', checkOut: '—', status: 'Present' },
];

// These sample staff belong to the Work Experience register only.
export const workExperienceSampleStaff = [
  ['74', 'Emma Collins', 'Construction Team', 'Associate Engineer', '2021-06-15T11:30:45'],
  ['130', 'Ava Bennett', 'Admin Team', 'Jr. Associate', '2021-06-15T11:21:43'],
  ['134', 'Lily Cooper', 'HR Team', 'Jr. Associate', '2021-06-15T11:09:40'],
  ['126', 'Ella Murphy', 'Power Section', 'Sr.Associate Engineer', '2021-06-15T10:58:18'],
  ['125', 'Hannah Scott', 'Construction Team', 'Sr.Associate Engineer', '2021-06-15T10:49:17'],
  ['100', 'Zoe Martin', 'Admin Team', 'Section Leader', '2021-06-15T10:42:08'],
  ['121', 'Benjamin Clark', 'Construction Team', 'Associate Engineer', '2021-06-15T10:36:34'],
  ['124', 'Lucas Hill', 'Power Section', 'Sr.Associate Engineer', '2021-06-15T09:37:10'],
  ['117', 'Ruby Adams', 'Admin Team', 'Associate', '2021-05-28T12:50:18'],
  ['64', 'Alice Green', 'Locator Relation Team', 'Assistant Manager', '2021-05-28T12:22:07'],
].map(([staffNo, name, department, role, createdAt]) => ({
  id: `work-experience-staff:${staffNo}`, staffNo, name, department, role,
  createdAt: `${createdAt}+06:30`,
}));

export const initialLeaveEntitlements: LeaveEntitlement[] = [
  { id: 'LE-1001', employeeId: 'EMP-0115', leaveTypeId: 'annual-leave', entitlementDays: 12, startDate: '2026-04-01', endDate: '2027-03-31', createdAt: '2026-03-31T09:14:00Z' },
  { id: 'LE-1002', employeeId: 'EMP-0256', leaveTypeId: 'sick-leave', entitlementDays: 30, startDate: '2026-04-01', endDate: '2027-03-31', createdAt: '2026-03-31T09:12:00Z' },
  { id: 'LE-1003', employeeId: 'EMP-0268', leaveTypeId: 'annual-leave', entitlementDays: 12, startDate: '2026-04-01', endDate: '2027-03-31', createdAt: '2026-03-31T09:10:00Z' },
];

export const initialLeaves: LeaveRequest[] = [
  { id: 'LR-0101', employeeId: 'EMP-0248', type: 'Annual leave', from: '2026-11-23', to: '2026-11-24', days: 2, period: 'Full day', handover: 'Sarah Chen', reason: 'Family trip. All current handover notes are ready.', status: 'Pending' },
  { id: 'LR-0102', employeeId: 'EMP-0206', type: 'Personal leave', from: '2026-11-20', to: '2026-11-20', days: 0.5, period: 'Morning', handover: 'James Park', reason: 'Personal appointment in the morning.', status: 'Pending' },
  { id: 'LR-0103', employeeId: 'EMP-0256', type: 'Annual leave', from: '2026-11-25', to: '2026-11-27', days: 3, period: 'Full day', handover: 'Sophie Carter', reason: 'Planned annual break.', status: 'Pending' },
  { id: 'LR-0104', employeeId: 'EMP-0285', type: 'Sick leave', from: '2026-11-19', to: '2026-11-19', days: 1, period: 'Full day', handover: 'Maya Wilson', reason: 'Medical appointment and rest.', status: 'Pending' },
  { id: 'LR-0105', employeeId: 'EMP-0221', type: 'Annual leave', from: '2026-11-18', to: '2026-11-19', days: 2, period: 'Full day', handover: 'Chloe Bennett', reason: 'Family commitments.', status: 'Approved' },
  { id: 'LR-0106', employeeId: 'EMP-0279', type: 'Personal leave', from: '2026-11-26', to: '2026-11-26', days: 1, period: 'Full day', handover: 'Ethan Hayes', reason: 'Personal errands.', status: 'Pending' },
  { id: 'LR-0107', employeeId: 'EMP-0301', type: 'Annual leave', from: '2026-12-03', to: '2026-12-04', days: 2, period: 'Full day', handover: 'Emily Davis', reason: 'Family visit.', status: 'Pending' },
  { id: 'LR-0108', employeeId: 'EMP-0302', type: 'Personal leave', from: '2026-11-24', to: '2026-11-24', days: 1, period: 'Full day', handover: 'Olivia Tan', reason: 'Personal appointment.', status: 'Approved' },
];
export const initialOvertime: OvertimeRequest[] = [
  { id: 'OT-0031', employeeId: 'EMP-0256', date: '2026-11-17', planned: 2, actual: 2.5, reason: 'Scheduled power maintenance.', status: 'Pending' },
  { id: 'OT-0032', employeeId: 'EMP-0279', date: '2026-11-17', planned: 3, actual: 3, reason: 'Evening security coverage.', status: 'Pending' },
  { id: 'OT-0033', employeeId: 'EMP-0115', date: '2026-11-16', planned: 2, actual: 1.5, reason: 'Month-end reconciliation.', status: 'Approved' },
];
export const initialOvertimeSetup: OvertimeSetup = {
  types: [
    { id: 'T1', name: 'Regular overtime', code: 'REG', value: 'Weekday work', enabled: true },
    { id: 'T2', name: 'Rest-day overtime', code: 'REST', value: 'Rest-day work', enabled: true },
    { id: 'T3', name: 'Holiday overtime', code: 'HOL', value: 'Public holiday work', enabled: true },
  ],
  periods: [
    { id: 'P-NOV-W3', name: 'November week 3', code: 'REG', value: '', periodStart: '2026-11-16', periodEnd: '2026-11-22', enabled: true,
      periodMonth: '2026-11', weekNumber: 3, createdAt: '2026-10-01T09:20:00+06:30', updatedAt: '2026-11-02T10:20:00+06:30' },
    { id: 'P1', name: 'Weekday evening', code: 'REG', value: '', start: '18:00', end: '21:00', enabled: true },
    { id: 'P2', name: 'Early morning', code: 'REG', value: '', start: '05:00', end: '07:00', enabled: true },
    { id: 'P3', name: 'Rest-day period', code: 'REST', value: '', start: '09:00', end: '18:00', enabled: true },
  ],
  rates: [
    { id: 'R1', name: 'Regular rate', code: 'REG', value: '1.5', enabled: true },
    { id: 'R2', name: 'Rest-day rate', code: 'REST', value: '2', enabled: true },
    { id: 'R3', name: 'Holiday rate', code: 'HOL', value: '2', enabled: true },
    { id: 'R-A-WEEK', name: 'Class A standard week', code: 'REG', value: '2640', classType: 'Class A', workDays: 5, enabled: true,
      createdAt: '2026-10-01T09:00:00+06:30', updatedAt: '2026-11-02T10:00:00+06:30' },
    { id: 'R-B-WEEK', name: 'Class B standard week', code: 'REG', value: '2880', classType: 'Class B', workDays: 6, enabled: true,
      createdAt: '2026-10-01T09:10:00+06:30', updatedAt: '2026-11-02T10:10:00+06:30' },
  ],
  subtract: [
    { id: 'S1', name: 'Day', code: 'Day', value: '1', enabled: true },
    { id: 'S2', name: 'Early', code: 'Early', value: '1', enabled: true },
    { id: 'S3', name: 'Evening', code: 'Evening', value: '1', enabled: true },
  ],
};
const regularOvertime = initialOvertimeSetup.types[0];
export const initialOvertimePlans: OvertimePlan[] = initialEmployees.slice(0, 8).map((employee, index) => ({
  id: `OTP-${String(41 + index).padStart(4, '0')}`,
  employeeId: employee.id,
  date: `2026-11-${19 + index % 3}`,
  start: '18:00',
  end: index % 2 ? '21:00' : '20:00',
  hours: index % 2 ? 3 : 2,
  reason: ['Monthly reporting preparation', 'Scheduled equipment maintenance', 'Community event coordination'][index % 3],
  approverId: 'EMP-0102',
  source: index % 2 ? 'excel' : 'manual',
  batchId: index % 2 ? 'OTB-DEMO-NOV' : undefined,
  status: index < 5 ? 'Pending' : index < 7 ? 'Approved' : 'Returned',
  note: index === 7 ? 'Confirm the maintenance work order before resubmitting.' : undefined,
  overtimeTypeId: regularOvertime.id,
  overtimeTypeName: regularOvertime.name,
}));
export const initialAnnouncements: Announcement[] = [
  { id: 'AN-1', title: 'A little time to recharge', body: 'Plan your time off early and coordinate handovers with your team before submitting leave requests.', category: 'People & culture', date: '2026-11-18' },
  { id: 'AN-2', title: 'November payroll reminder', body: 'Please check your bank information and submit any allowance updates to the HR team by 25 November.', category: 'Payroll', date: '2026-11-17' },
  { id: 'AN-3', title: 'Let’s keep your details up to date', body: 'Review your emergency contact and personal information. Changes are reviewed by HR before taking effect.', category: 'HR update', date: '2026-11-16' },
];

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const formatDate = (value: string, options?: Intl.DateTimeFormatOptions) => new Date(value + 'T12:00:00').toLocaleDateString('en-GB', options ?? { day: 'numeric', month: 'short' });
export const money = (value: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
export const statusTone = (status: string): 'green' | 'orange' | 'purple' | 'gray' | 'red' => ['Approved', 'Present', 'Active', 'Ready'].includes(status) ? 'green' : ['Pending', 'Late', 'Returned'].includes(status) ? 'orange' : status === 'On leave' ? 'purple' : ['Rejected', 'Absent'].includes(status) ? 'red' : 'gray';
