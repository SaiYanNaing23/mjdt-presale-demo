import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  DEMO_DATE, initialApplicationSettings, initialDepartments, normalizeDepartmentName, initialEmployees, initialLeaveEntitlements, initialLeaves, initialOvertime,
  findApproverGroup, findOvertimePlan, initialOvertimePlans, initialOvertimeSetup,
  employeeAssets, employeeOvertimeAmount, employeeOvertimeRate, employeePayrollBreakdown, payrollAllowancePayMethods,
  allPayrollAdjustmentDepartments, payrollAdjustmentUploadLimit,
  initialPayrollDeductionRates, initialPayrollInsuranceTypes, payrollGroupDateRange, payrollInsuranceTypeCodeLimit, payrollInsuranceTypeDescriptionLimit,
  DEFAULT_CARRYOVER_EXPIRY, employmentStatuses, initialLeaveRules, initialLeaveTypes,
  initialAnnouncements, initialPayrollAllowanceTypes, initialEmployeeClassTypes, initialEmployeeRaces, initialEmployeeReligions, isPayrollGroupEmployeeEligible,
  initialAttendanceShifts, attendanceHolidayKey, employeeShiftForDate, isCalendarDate, initialApproverGroups, approvalWorkflows,
  defaultShiftWorkingDays, isWeeklyShiftSchedule, shiftWeekdays,
  demoMedicalCheckups, medicalCheckupStatuses,
  demoTrainingRecords, demoContractAlerts, contractAlertStatuses,
  type Department, type Employee, type EmployeeClassType, type EmployeeOption, type EmployeeProfilePatch,
  type OrganizationUnitDraft, type OrganizationUnitPath,
  type LeaveRequest, type OvertimeRequest, type Announcement, type PayrollAllowanceType, type PayrollDeductionType, type PayrollInsuranceType, type MedicalCheckup,
  type TrainingRecord, type ContractAlert, type FinancialYear, type AttendanceHoliday, type AttendanceShift,
  type ApproverGroup, type ApproverGroupDraft, type WeeklyShiftSchedule,
  type LeaveRules, type LeaveTypePolicy,
  type OvertimeApproval, type OvertimePlan, type OvertimePlanDraft, type OvertimePlanSource,
  type OvertimeRequestDraft, type OvertimeRuleTab, type OvertimeSetup, type OvertimeSetupRule,
  type EmployeePayslip, type PayrollGroup, type PayrollGroupDraft, type PayrollGeneratedRow, type PayrollDeductionRates, type PayrollHistoryRowPatch,
  type EmployeePayrollAssignment, type PayrollAdjustment, type PayrollAdjustmentDraft, type PayrollAdjustmentKind, type PayrollTypeOptions,
  type PayrollAdjustmentUploadDraft, type PayrollAdjustmentUploadRow,
} from './data';
import { ATTENDANCE_REVIEWER_ID, initialAttendanceRequests, type AttendanceRequest, type AttendanceRequestDraft } from './attendanceRequests';
import { prepareApplicationSetting, restoreApplicationSettings, type ApplicationSetting, type ApplicationSettingDraft } from './applicationSettings';
import { defaultCompanyLogo, defaultCompanyName, restoreCompanyProfile, type CompanyProfile } from './companyProfile';
import { getAttendanceRecords } from './attendanceRecords';
import { overtimeHoursFromAttendance, overtimeRuleWindow, overtimeWindowDuration, pendingOvertimeApprover, prepareOvertimePlanBatch,
  recordOvertimeDecision, restoreOvertimeApproval, restoreOvertimePlanSource, startOvertimeApproval } from './overtimeWorkflow';
import { restoreLeaveCertificate } from './leaveCertificate';
import {
  applyRecruitmentAction, completeRecruitmentHire, emptyRecruitmentData, initialRecruitmentData, recruitmentHireChoices,
  restoreRecruitmentData, scopeRecruitmentData, withRecruitmentDemoSamples, withRecruitmentPresentationSamples, type RecruitmentAction, type RecruitmentActor,
  type RecruitmentData, type RecruitmentDirectoryEntry,
} from './recruitment';
import {
  applyPerformanceAction, emptyPerformanceData, initialPerformanceData, restorePerformanceData, scopePerformanceData,
  type PerformanceAction, type PerformanceActor, type PerformanceData,
} from './performance';
import {
  attendanceDayKey, attendanceMonthWindows, driverAttendanceRowKey, driverAttendanceRowLimit, driverAttendanceShift, emptyAttendanceSetup, isDriver, restoreAttendanceSetup,
  validAttendanceRule, validAttendanceWindow, validDriverAttendanceRow, validLeaveEntitlementDays,
  type AttendanceDateWindow, type AttendanceRuleDraft, type AttendanceSetup, type DriverAttendanceRow, type LeaveEntitlementDraft,
} from './attendanceSetup';
import {
  allAttendanceDepartments, prepareAttendanceDayEnd, publishAttendanceDayEndRecords, restoreAttendanceDayEndRecords, reviewAttendanceDayEndRecord,
  type AttendanceDayEndRecord, type AttendanceDayEndReview,
} from './attendanceDayEnd';
import {
  demoAttendanceDayEndRecords, initialDemoAttendanceHolidays, withDemoAttendanceSetup, withDemoAttendanceStaff,
  withAttendanceTableSamples, withDemoLeaveDetails, withDemoOvertimeDetails,
} from './attendanceDemoSamples';
import {
  ADMINISTRATOR_ROLE_ID, EMPLOYEE_ROLE_ID, WORKSPACE_ADMIN_ID, additionalUserDetailLimits, canAccessModule, canCreateLinkedUser,
  canViewModule, createPasswordCredential, effectiveUserRole, initialAccessRoles, isEmployeeInScope, isPayrollPositionRestricted,
  isStoredUserAvailable, normalizeDataAccessScope, normalizeProgramPermissions, normalizeRoleModules, normalizeUserDataAccessPolicy,
  payrollRestrictionPositionOptions, resolveUserAccounts, restoreAccessRoles, restoreUserAccountOverrides, sectionAccessKey,
  teamAccessKey, verifyUserPassword,
  type AccessRole, type DataAccessScope, type ModulePermission, type UserAccount, type UserAccountDraft, type UserAccountOverride,
  type UserDataAccessPolicy, type UserDetailsDraft,
} from './accessControl';
import { buildOrganizationChart, employeeOrganizationPath, organizationPlacement, unassignedSection, unassignedTeam } from './organizationChart';
import { companyForDepartment, groupIdsForDepartment, migratePrimaryCompanyBrand, prepareOrganizationGroup, primaryCompanyId, restoreOrganizationGroups, type OrganizationGroup, type OrganizationGroupDraft } from './organizationGroups';
import {
  containsOrganizationPath, organizationUnitAt, renameOrganizationPath, replaceOrganizationUnit,
  restoreOrganizationAssignment, restoreOrganizationUnits, saveOrganizationUnitRecord, type OrganizationUnitTarget,
} from './organizationUnits';
import {
  initialSystemAdminLocale, isBuiltInCulture, isSystemAdminResourceKey, normalizeSystemAdminResource, prepareSystemAdminCulture,
  restoreSystemAdminLocale, systemAdminResources, systemAdminText,
  type SystemAdminCultureDraft, type SystemAdminLocale, type SystemAdminResourceKey,
} from './systemAdminLocale';
import {
  initialOrganizationCurrencies, prepareCurrency, prepareExchangeRate, restoreOrganizationCurrencies,
  restoreOrganizationExchangeRates, restoreOrganizationYearEndReviews, sameExchangeRateKey, sameFinancialYear, workspaceCurrencyId,
  type CurrencyDraft, type ExchangeRateYearDraft, type OrganizationCurrency, type OrganizationExchangeRate, type OrganizationYearEndReview,
} from './organizationManagement';
import {
  calculateMyanmarFinalPayTax, calculateMyanmarNoticePayTax, defaultTaxRateBands, estimateMyanmarMonthlyIncomeTax, initialTaxRates, myanmarPayrollTaxPolicy,
  payrollTaxSettlement, prepareTaxRateDraft, restoreTaxRates,
  type PayrollTaxNoticeProjection, type TaxRate, type TaxRateDraft,
} from './payrollTax';
import { payrollAbsenceDeduction, payrollAttendanceDays, payrollAttendanceForPeriod } from './payrollAttendance';
import {
  applyPayrollHistoryPatch, defaultPayrollPayType, demoPayrollWindow, isPayrollProcessEmployeeEligible, payrollPeriods,
  payrollEmploymentFraction, payrollWorkingDays, restorePayrollPayTypes, type PayrollPayType, type PayrollProcessDraft,
} from './payrollProcess';
import { defaultPayrollFormula, restorePayrollFormulas, type PayrollFormula } from './payrollFormula';
import { calculatePayrollSsb, prepareSsbRateDraft, restoreSsbRates, type SsbRate, type SsbRateDraft } from './payrollSsb';
import { buildPayrollBonusRecords, isBonusMonth, payrollProcessBonuses, restorePayrollBonuses, restorePayrollBonusSetup,
  type PayrollBonusRecord, type PayrollBonusSetup } from './payrollBonus';
import { calculatePayrollInsurance, insuranceAmount, isPayrollInsuranceDeduction, restorePayrollInsuranceDeductions, type PayrollInsuranceDeduction,
  type PayrollInsuranceDeductionDraft } from './payrollInsurance';
import {
  isPayrollTaxAdjustmentAmount, payrollTaxAdjustmentForPeriod, payrollTaxAdjustmentRemarkLimit, restorePayrollTaxAdjustments,
  type PayrollTaxAdjustment, type PayrollTaxAdjustmentChange,
} from './payrollTaxAdjustments';
import { withSaiPayrollDemo } from './payrollDemo';
import { withPayrollDemoSamples } from './payrollDemoSamples';
import { isPayrollReportPath } from './payrollReports';
import { withEmployeePresentationSamples, withEmployeeProfileChangeSamples, withPeopleDemoSamples } from './peopleDemoSamples';
import {
  applyEmployeeProfileChange, educationFields, educationValidationError, employeeContactInformation, prepareEmployeeProfileChange,
  profileChangeNoteLimit, restoreEmployeeProfileChanges, taxStatusFields, taxStatusValidationError,
  type EmployeeProfileChangeDraft, type EmployeeProfileChangeRequest,
} from './employeeProfileChanges';
import { employeeProfileChangesPath } from './peopleManagement';
import { payrollDepartmentName, payrollDepartmentOrder } from './payrollDepartmentOrder';
import { trainingImportLimit, trainingRecordKey, validateTrainingRecord, type TrainingDraft } from './trainingRecords';
import { medicalReviewCandidates } from './medicalReview';
import { staffInformationPresets, type StaffInformationPreset, type StaffInformationValues } from './staffInformation';
import { demoSystemAdminEvents, restoreSystemAdminEvents, systemAdminEventLimit, type SystemAdminEvent, type SystemAdminEventKind } from './systemAdmin';
import {
  currentMovementDate, isPayrollResignationNotice, isStaffMovementKind, restoreStaffMovements, staffAssignment,
  type PayrollResignationNotice, type StaffMovement, type StaffMovementDraft,
} from './staffMovement';
import { readEmployeeRecordDate, stampEmployeeRecordDates, type EmployeeRecordDates } from './lib/employee-record-date';
import { calculateWeeklyOvertime, classScheduleRates, editableOvertimeWeeks, overtimeMonthSchedules, restoreWeeklyOvertimeRuns,
  validateOvertimeMonthWeeks, weeklyOvertimeMonth, weeklyOvertimePeriods, type OvertimeRateDay, type OvertimeWeekDraft,
  type WeeklyOvertimeRun } from './overtimeWeekly';
import {
  addEmployeeOptionSamples, employeeCodeKey, fillDemoEmployeeCodeDetails, isNameOnlyEmployeeCatalog, prepareEmployeeCode, restoreEmployeeCodeRecords,
  type EmployeeCodeRecords, type ManagedEmployeeCodeCatalog,
} from './employeeCodeSetup';
import { employeeCodeSampleVersion, fillDemoOptionDetails } from './employeeCodeSamples';
import { withEnglishDemoEmployeeNames } from './demoEmployeeNames';
import {
  initialWorkExperienceRecords, isWorkExperienceSampleStaff, prepareStaffOperation, restoreStaffOperations, staffOperationsUseCode,
  type StaffOperationRecord, type StaffOperationRegister,
} from './employeeStaffOperations';
import {
  getLeaveRequestDays, getLeaveTypeSetup, leavePeriods, leaveRequestMatchesType, prepareLeaveTypeSetup, restoreLeaveRules, restoreLeaveTypes,
  validateHalfDayLeave, validateLeaveAllowance, validateLeaveRules, validateLeaveTypeEligibility, validateLeaveTypeLimits,
  type LeaveHandoverAssignment, type LeaveRequestDraft,
} from './leavePolicy';
import { canAccessWorkspacePath, canViewEmployeeWorkExperience, destinations, siteMenuModules } from './navigation';
import {
  emptySystemAdminSite, listSystemApplications, listSystemMenuGroups, listSystemMenuRoots, listSystemMenuTargets, moveSystemMenu,
  prepareSystemApplication, prepareSystemMenu, prepareSystemMenuGroup, prepareSystemMenuOverride, prepareSystemMenuRootOverride,
  removeSystemApplications, removeSystemMenuRecord, restoreSystemAdminSite, setSystemMenuGroupApplications,
  type SystemAdminSite, type SystemApplicationDraft, type SystemMenuDraft, type SystemMenuGroupDraft, type SystemMenuOverride,
  type SystemMenuRootOverride,
} from './systemAdminSite';

type Settings = { company: string; office: string; adminName: string; adminEmail: string; companyProfile: CompanyProfile };
const initialSettings: Settings = {
  company: defaultCompanyName, office: 'Yangon, Myanmar', adminName: 'Sarah Chen', adminEmail: 'sarah.chen@studio.demo',
  companyProfile: restoreCompanyProfile({ logo: defaultCompanyLogo, contactAddress: 'ACE Demo Campus, Yangon, Myanmar',
    email: 'office@ace.example.test', phone: '01-000-1000' }, 'Yangon, Myanmar'),
};
type AttendanceHolidayDraft = Pick<AttendanceHoliday, 'name' | 'date' | 'thingyan'>;
type Data = {
  organization: Department[];
  organizationGroups: OrganizationGroup[];
  organizationCatalogVersion?: 1;
  payrollDepartmentOrderVersion?: 1;
  aceDemoBrandApplied: true;
  recruitment: RecruitmentData;
  performance: PerformanceData;
  organizationCurrencies: OrganizationCurrency[];
  organizationExchangeRates: OrganizationExchangeRate[];
  organizationYearEndReviews: OrganizationYearEndReview[];
  employees: Employee[];
  employeeProfileChanges: EmployeeProfileChangeRequest[];
  medicalCheckups: MedicalCheckup[];
  trainingRecords: TrainingRecord[];
  contractAlerts: ContractAlert[];
  leaves: LeaveRequest[];
  leaveTypes: LeaveTypePolicy[];
  leaveRules: LeaveRules;
  overtime: OvertimeRequest[];
  overtimePlans: OvertimePlan[];
  overtimeSetup: OvertimeSetup;
  overtimeWeekRuns: WeeklyOvertimeRun[];
  attendanceRequests: AttendanceRequest[];
  financialYear: FinancialYear | null;
  attendanceHolidays: AttendanceHoliday[];
  attendanceShifts: AttendanceShift[];
  attendanceSetup: AttendanceSetup;
  attendanceDayEndRecords: AttendanceDayEndRecord[];
  approverGroups: ApproverGroup[];
  announcements: Announcement[];
  settings: Settings;
  applicationSettings: ApplicationSetting[];
  systemAdminLocale: SystemAdminLocale;
  systemAdminSite: SystemAdminSite;
  payrollAllowanceTypes: PayrollAllowanceType[];
  payrollDeductionTypes: PayrollDeductionType[];
  payrollInsuranceTypes: PayrollInsuranceType[];
  payrollInsuranceDeductions: PayrollInsuranceDeduction[];
  payrollAdjustments: PayrollAdjustment[];
  payrollDeductionRates: PayrollDeductionRates;
  payrollGroups: PayrollGroup[];
  payrollPeriodWindow: FinancialYear | null;
  payrollPayTypes: PayrollPayType[];
  payrollFormulas: Record<string, PayrollFormula>;
  ssbRates: SsbRate[];
  taxRates: TaxRate[];
  payrollBonuses: PayrollBonusRecord[];
  payrollBonusSetup: PayrollBonusSetup;
  payrollTaxAdjustments: PayrollTaxAdjustment[];
  saiPayrollDemoSeeded?: boolean;
  payrollDemoSamplesVersion?: 1;
  payrollDemoDetailsVersion?: 1;
  payrollComparisonSampleVersion?: 1;
  payrollInsuranceReportSampleVersion?: 1;
  presaleSamplesVersion?: 1;
  demoEmployeeNamesVersion?: 1;
  attendanceTableSamplesVersion?: 1;
  employeePresentationVersion?: 1;
  employeeProfileChangeSamplesVersion?: 1;
  workspacePresentationVersion?: 1;
  employeeClassTypes: EmployeeClassType[];
  employeeRaces: EmployeeOption[];
  employeeReligions: EmployeeOption[];
  employeeCodeRecords: EmployeeCodeRecords;
  employeeCodeSampleVersion: number;
  employeeCodeDetailsVersion?: 3;
  staffMovements: StaffMovement[];
  staffOperations: StaffOperationRecord[];
  workExperienceSamplesAdded: true;
  staffInformationPreset: StaffInformationPreset | null;
  accessRoles: AccessRole[];
  userAccountOverrides: Record<string, UserAccountOverride>;
  systemAdminEvents: SystemAdminEvent[];
};
const defaults: Data = {
  organization: restoreOrganization(initialDepartments, initialEmployees),
  organizationGroups: restoreOrganizationGroups(undefined, initialSettings.company, initialSettings.companyProfile),
  organizationCatalogVersion: 1,
  aceDemoBrandApplied: true,
  recruitment: initialRecruitmentData,
  performance: initialPerformanceData,
  organizationCurrencies: initialOrganizationCurrencies,
  organizationExchangeRates: [],
  organizationYearEndReviews: [],
  employees: initialEmployees,
  employeeProfileChanges: [],
  medicalCheckups: demoMedicalCheckups(initialEmployees),
  trainingRecords: demoTrainingRecords(initialEmployees),
  contractAlerts: demoContractAlerts(initialEmployees),
  leaves: initialLeaves,
  leaveTypes: initialLeaveTypes,
  leaveRules: initialLeaveRules,
  overtime: initialOvertime,
  overtimePlans: initialOvertimePlans,
  overtimeSetup: initialOvertimeSetup,
  overtimeWeekRuns: [],
  attendanceRequests: initialAttendanceRequests,
  financialYear: null,
  attendanceHolidays: [],
  attendanceShifts: initialAttendanceShifts,
  attendanceSetup: { ...emptyAttendanceSetup, leaveEntitlements: initialLeaveEntitlements },
  attendanceDayEndRecords: [],
  approverGroups: initialApproverGroups,
  announcements: initialAnnouncements,
  settings: initialSettings,
  applicationSettings: initialApplicationSettings,
  systemAdminLocale: initialSystemAdminLocale,
  systemAdminSite: emptySystemAdminSite,
  payrollAllowanceTypes: initialPayrollAllowanceTypes,
  payrollDeductionTypes: [],
  payrollInsuranceTypes: initialPayrollInsuranceTypes,
  payrollInsuranceDeductions: [],
  payrollAdjustments: [],
  payrollDeductionRates: initialPayrollDeductionRates,
  payrollGroups: [],
  payrollPeriodWindow: null,
  payrollPayTypes: [defaultPayrollPayType],
  payrollFormulas: {},
  ssbRates: [],
  taxRates: initialTaxRates,
  payrollBonuses: [],
  payrollBonusSetup: {},
  payrollTaxAdjustments: [],
  employeeClassTypes: initialEmployeeClassTypes,
  employeeRaces: addEmployeeOptionSamples('race', initialEmployeeRaces),
  employeeReligions: addEmployeeOptionSamples('religion', initialEmployeeReligions),
  employeeCodeRecords: restoreEmployeeCodeRecords(undefined, initialEmployees, true),
  employeeCodeSampleVersion,
  staffMovements: [],
  staffOperations: initialWorkExperienceRecords,
  workExperienceSamplesAdded: true,
  staffInformationPreset: null,
  accessRoles: initialAccessRoles,
  userAccountOverrides: {},
  systemAdminEvents: [],
};
const KEY = 'people-hr-dashboard-v1';
const LEGACY_CONTRACT_KEY = 'people-hr-demo-contract-decisions';
const LEGACY_APPROVERS_KEY = 'people-program-approvers';
const LEGACY_OVERTIME_PLANS_KEY = 'people-program-ot-plans';
const LEGACY_OVERTIME_SETUP_KEY = 'people-program-ot-setup';
const SESSION_KEY = 'people-hr-demo-session';
const accountPermissionError = 'You do not have permission to edit this account.';
const workspacePermissionError = 'Only the workspace administrator can change this setting.';
const staffPermissionError = 'You do not have permission to change this employee’s records.';

const payrollCatalogs = {
  payrollAllowanceTypes: { title: 'Allowance', article: 'An', assignmentField: 'allowanceAssignments' },
  payrollDeductionTypes: { title: 'Deduction', article: 'A', assignmentField: 'deductionAssignments' },
} as const;
type PayrollCatalog = keyof typeof payrollCatalogs;
type PayrollAssignmentFields = Pick<Employee, (typeof payrollCatalogs)[PayrollCatalog]['assignmentField']>;

const employeeCatalogs = {
  employeeClassTypes: { title: 'Class type', field: 'classType', selectionError: 'Select an employee class.' },
  employeeRaces: { title: 'Race', field: 'race', selectionError: 'Select an existing race.' },
  employeeReligions: { title: 'Religion', field: 'religion', selectionError: 'Select an existing religion.' },
} as const;
type EmployeeCatalog = keyof typeof employeeCatalogs;
type EmployeeOptionField = (typeof employeeCatalogs)[EmployeeCatalog]['field'];

function isPayAmount(amount: number) {
  return Number.isSafeInteger(amount) && amount >= 0 && amount <= 1_000_000_000;
}

function restorePayrollDeductionRates(saved: unknown): PayrollDeductionRates {
  const rates = saved && typeof saved === 'object' ? saved as Partial<PayrollDeductionRates> : initialPayrollDeductionRates;
  const restoreRate = (amount: unknown) => typeof amount === 'number' && isPayAmount(amount) ? amount : null;
  return { latePerMinute: restoreRate(rates.latePerMinute), unpaidLeavePerDay: restoreRate(rates.unpaidLeavePerDay) };
}

function isShiftTime(value: unknown): value is string {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function normalizeShiftWorkingDays(value: unknown) {
  if (!Array.isArray(value) || !value.length) return null;
  const workingDays = shiftWeekdays.filter(day => value.includes(day));
  return workingDays.length === value.length ? workingDays : null;
}

function validateFinancialYear({ startDate, endDate }: FinancialYear) {
  if (!isCalendarDate(startDate) || !isCalendarDate(endDate)) return 'Enter valid financial year dates.';
  if (endDate <= startDate) return 'The financial year end date must be after its start date.';
  return null;
}

function prepareAttendanceHoliday({ name, date, thingyan }: AttendanceHolidayDraft) {
  const cleaned = typeof name === 'string' ? name.normalize('NFC').trim() : '';
  if (!cleaned) return 'Enter a holiday name.';
  if (cleaned.length > 100) return 'Use 100 characters or fewer for the holiday name.';
  if (!isCalendarDate(date)) return 'Enter a valid holiday date.';
  return { name: cleaned, date, thingyan: thingyan === true };
}

function prepareCatalogType(types: readonly EmployeeOption[], name: string, title: string, article: 'A' | 'An', id?: string) {
  const cleaned = name.normalize('NFC').trim();
  if (!cleaned) return `Enter ${article.toLowerCase()} ${title.toLowerCase()} name.`;
  if (id !== undefined && !types.some(type => type.id === id)) return `${title} could not be found.`;
  if (types.some(type => type.id !== id && type.name.normalize('NFC').trim().toLowerCase() === cleaned.toLowerCase())) {
    return `${article} ${title.toLowerCase()} with this name already exists.`;
  }
  return { id: id ?? crypto.randomUUID(), name: cleaned };
}

function upsertCatalogType<T extends { id: string }>(types: T[], item: T, id?: string) {
  return id === undefined ? [...types, item] : types.map(existing => existing.id === id ? item : existing);
}

function preparePayrollInsuranceType(code: string, name: string) {
  const type = { code: code.normalize('NFC').trim(), name: name.normalize('NFC').trim() };
  if (!type.code || type.code.length > payrollInsuranceTypeCodeLimit) {
    return `Enter an insurance type code up to ${payrollInsuranceTypeCodeLimit} characters.`;
  }
  if (!type.name || type.name.length > payrollInsuranceTypeDescriptionLimit) {
    return `Enter an insurance type description up to ${payrollInsuranceTypeDescriptionLimit} characters.`;
  }
  return type;
}

function restorePayrollInsuranceTypes(value: unknown): PayrollInsuranceType[] {
  if (!Array.isArray(value)) return initialPayrollInsuranceTypes;
  const types: PayrollInsuranceType[] = [];
  for (const entry of value) {
    if (!entry || typeof entry.id !== 'string' || !entry.id || typeof entry.code !== 'string' || typeof entry.name !== 'string') continue;
    const type = preparePayrollInsuranceType(entry.code, entry.name);
    if (typeof type === 'string' || types.some(item => item.id === entry.id || item.code.toLowerCase() === type.code.toLowerCase())) continue;
    types.push({ ...type, id: entry.id, createdAt: readEmployeeRecordDate(entry.createdAt), updatedAt: readEmployeeRecordDate(entry.updatedAt) });
  }
  return types;
}

function validateJobCodes(employee: Pick<Employee, 'role' | 'positionCodeId' | 'gradeCodeId'>, codes: EmployeeCodeRecords) {
  if (employee.positionCodeId && !codes.position.some(item => item.id === employee.positionCodeId && item.name === employee.role)) {
    return 'Select the position code that matches the employee’s position.';
  }
  if (employee.gradeCodeId && !codes.grade.some(item => item.id === employee.gradeCodeId)) {
    return 'Select an available grade.';
  }
  return null;
}

function movementRecord(before: Employee, after: Employee, codes: EmployeeCodeRecords,
  details: Pick<StaffMovement, 'kind' | 'date' | 'order' | 'notes' | 'terminationType'>): StaffMovement {
  const assignment = (employee: Employee) =>
    staffAssignment(employee, codes.grade.find(grade => grade.id === employee.gradeCodeId)?.name);
  return { id: crypto.randomUUID(), employeeId: before.id, ...stampEmployeeRecordDates(),
    before: assignment(before), after: assignment(after), ...details };
}

function employeeProfileMovements(before: Employee, after: Employee, codes: EmployeeCodeRecords) {
  const details = { date: currentMovementDate(), order: '', notes: '' };
  return [
    ...(after.department !== before.department ? [movementRecord(before, after, codes, { ...details, kind: 'transfer' })] : []),
    ...(after.role !== before.role || (after.gradeCodeId ?? '') !== (before.gradeCodeId ?? '')
      ? [movementRecord(before, after, codes, { ...details, kind: 'designation-change' })] : []),
    ...(after.salary !== before.salary ? [movementRecord(before, after, codes, { ...details, kind: 'salary-change' })] : []),
  ];
}

function firstWorkingShift(schedule: WeeklyShiftSchedule) {
  const day = shiftWeekdays.find(item => schedule[item] !== '');
  return day === undefined ? '' : schedule[day];
}

function validateEmployeeOptions(
  changes: Partial<Pick<Employee, EmployeeOptionField | 'shift' | 'employmentStatus'>>, data: Pick<Data, EmployeeCatalog | 'attendanceShifts'>,
) {
  for (const catalog of ['employeeClassTypes', 'employeeRaces', 'employeeReligions'] as const) {
    const { field, selectionError } = employeeCatalogs[catalog];
    const choice = changes[field];
    if (choice === undefined || (choice === '' && field !== 'classType')) continue;
    if (!data[catalog].some(option => option.id === choice)) return selectionError;
  }
  const { shift } = changes;
  if (shift !== undefined && shift !== '' && !data.attendanceShifts.some(option => option.id === shift)) {
    return 'Select an available shift.';
  }
  if (changes.employmentStatus !== undefined && !employmentStatuses.includes(changes.employmentStatus)) return 'Select a valid employment status.';
  return null;
}

function prepareFingerprintId(value: string | undefined, employees: readonly Employee[], employeeId?: string) {
  const fingerprintId = value?.normalize('NFC').trim();
  if (!fingerprintId) return { fingerprintId: undefined };
  if (fingerprintId.length > 60) return 'Use 60 characters or fewer for the fingerprint ID.';
  const key = fingerprintId.toLowerCase();
  if (employees.some(person => person.id !== employeeId && person.fingerprintId?.normalize('NFC').trim().toLowerCase() === key)) {
    return 'This fingerprint ID is already assigned to an employee.';
  }
  return { fingerprintId };
}

function validatePayrollAssignments(changes: PayrollAssignmentFields, data: Pick<Data, PayrollCatalog>) {
  for (const catalog of ['payrollAllowanceTypes', 'payrollDeductionTypes'] as const) {
    const { title, article, assignmentField } = payrollCatalogs[catalog];
    const assignments = changes[assignmentField];
    if (!assignments?.length) continue;
    const kind = title.toLowerCase();
    const availableTypes = new Set(data[catalog].map(type => type.id));
    const assignedTypes = new Set<string>();
    for (const { typeId, amount, changedAmount, additionalAmount, startDate, targetDate, percentageOfBasicPay, multiplyBasicPayWith, remark } of assignments) {
      if (!availableTypes.has(typeId)) return `Select an existing ${kind} type.`;
      if (assignedTypes.has(typeId)) return `${article} ${kind} type can be assigned only once per employee.`;
      if (!isPayAmount(amount) || [changedAmount, additionalAmount].some(value => value !== undefined && !isPayAmount(value))) {
        return `Enter ${article.toLowerCase()} ${kind} amount from 0 to 1,000,000,000 MMK in whole numbers.`;
      }
      if ((startDate !== undefined && !isCalendarDate(startDate)) || (targetDate !== undefined && !isCalendarDate(targetDate))
        || (startDate && targetDate && startDate > targetDate)) return 'Choose a target date on or after the start date.';
      if (targetDate !== undefined && changedAmount === undefined) return 'Enter the new amount for the target date.';
      if ([percentageOfBasicPay, multiplyBasicPayWith].some(value => value !== undefined && (!Number.isFinite(value) || value < 0))
        || (percentageOfBasicPay !== undefined && multiplyBasicPayWith !== undefined)) return 'Choose one valid basic pay calculation.';
      if (remark && remark.length > 500) return 'Use 500 characters or fewer for the remark.';
      assignedTypes.add(typeId);
    }
  }
  return null;
}

function validPayrollAdjustment(entry: Partial<PayrollAdjustmentDraft>) {
  return (entry.kind === 'allowance' || entry.kind === 'deduction') && typeof entry.employeeId === 'string' && !!entry.employeeId
    && typeof entry.typeId === 'string' && !!entry.typeId && typeof entry.month === 'string' && /^\d{4}-\d{2}$/.test(entry.month)
    && isCalendarDate(`${entry.month}-01`) && entry.amount !== undefined && isPayAmount(entry.amount)
    && entry.additionalAmount !== undefined && isPayAmount(entry.additionalAmount)
    && isPayAmount(entry.amount + entry.additionalAmount);
}

function restorePayrollAdjustments(saved: unknown): PayrollAdjustment[] {
  if (!Array.isArray(saved)) return [];
  return saved.filter((entry): entry is PayrollAdjustment => !!entry && typeof entry.id === 'string'
    && !!entry.id && validPayrollAdjustment(entry)
    && (entry.upload === undefined || (entry.upload && isCalendarDate(entry.upload.from) && isCalendarDate(entry.upload.to)
      && entry.upload.from <= entry.upload.to && entry.upload.to.slice(0, 7) === entry.month)));
}

function restoreOrganization(saved: unknown, employees: Employee[], version?: unknown): Department[] {
  const current = version === 1 && Array.isArray(saved);
  const byName = new Map((current ? [] : initialDepartments).map(department => [department.name, department]));
  for (const entry of restoreOrganizationUnits(saved)) byName.set(entry.name, { ...byName.get(entry.name), ...entry });
  // Older workspaces stored the department only on each employee.
  for (const employee of employees) {
    const name = employee.department;
    if (name && !byName.has(name)) byName.set(name, { name, description: '' });
  }
  const seededHr = byName.get('HR Team');
  if (seededHr && ![...byName.values()].some(department => department.isHrDepartment)) {
    byName.set(seededHr.name, { ...seededHr, isHrDepartment: true });
  }
  if (current) return [...byName.values()];
  const branches = new Map(buildOrganizationChart([...byName.keys()], initialEmployees).map(branch => [branch.name, branch]));
  return [...byName.values()].map(department => ({
    ...department,
    teams: department.teams?.length ? department.teams : (branches.get(department.name)?.teams ?? [])
      .filter(team => team.name !== unassignedTeam).map(team => ({
        name: team.name, description: '', sections: team.sections.filter(section => section.name !== unassignedSection)
          .map(section => ({ name: section.name, description: '' })),
      })),
  }));
}

function restoreEmployeeOptions<T extends EmployeeOption>(
  saved: unknown, initial: T[], employees: Employee[], field: EmployeeOptionField, fromLegacy: (id: string) => T,
) {
  const options: T[] = Array.isArray(saved)
    ? saved.filter(item => item && typeof item.id === 'string' && item.id && typeof item.name === 'string')
    : initial;
  const byId = new Map(options.map(option => [option.id, option]));
  for (const employee of employees) {
    const value = employee[field];
    if (typeof value === 'string' && value && !byId.has(value)) byId.set(value, fromLegacy(value));
  }
  return [...byId.values()];
}

function restoreAttendanceShifts(saved: unknown, employees: Employee[]): AttendanceShift[] {
  if (!Array.isArray(saved)) return initialAttendanceShifts;
  const shifts: AttendanceShift[] = saved.filter(shift => shift && typeof shift.id === 'string' && shift.id
    && typeof shift.name === 'string' && isShiftTime(shift.startTime) && isShiftTime(shift.endTime)
    && (shift.startTime === shift.endTime) === (shift.fullDay === true)).map(shift => ({
    ...shift,
    fullDay: shift.fullDay === true || undefined,
    workingDays: normalizeShiftWorkingDays(shift.workingDays) ?? [...defaultShiftWorkingDays],
  }));
  const byId = new Map(shifts.map(shift => [shift.id, shift]));
  const assigned = new Set(employees.flatMap(employee => [employee.shift, ...Object.values(employee.shiftSchedule ?? {})]));
  for (const shift of initialAttendanceShifts) {
    if (!byId.has(shift.id) && assigned.has(shift.id)) byId.set(shift.id, shift);
  }
  return [...byId.values()];
}

function restoreEmployeeShiftSchedule({ shiftSchedule, payrollResignationNotice, ...employee }: Employee): Employee {
  const restored = isPayrollResignationNotice(payrollResignationNotice) ? { ...employee, payrollResignationNotice } : employee;
  if (!isWeeklyShiftSchedule(shiftSchedule)) return restored;
  const shift = firstWorkingShift(shiftSchedule);
  return shift ? { ...restored, shift, shiftSchedule } : restored;
}

function restoreContractAlerts(records: ContractAlert[]): ContractAlert[] {
  try {
    const raw = localStorage.getItem(LEGACY_CONTRACT_KEY);
    if (raw) {
      const decisions: Record<string, { status?: unknown; expires?: unknown } | undefined> | null = JSON.parse(raw);
      return records.map(record => {
        const decision = decisions?.[record.employeeId];
        if ((decision?.status === 'Accepted' || decision?.status === 'Extended') &&
          typeof decision.expires === 'string' && isCalendarDate(decision.expires)) {
          return { ...record, status: decision.status, expires: decision.expires };
        }
        return record;
      });
    }
  } catch { /* Leave the demo contracts in place when the old decisions cannot be read. */ }
  return records;
}

function restoreApproverGroups(saved: unknown, assignments?: unknown): ApproverGroup[] {
  const isIdentifier = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
  if (Array.isArray(saved)) {
    return saved.flatMap(record => {
      if (!record) return [];
      const { id, code, name, workflow, departments, classType, approverIds, sequential, createdAt } = record;
      if (!isIdentifier(id) || !isIdentifier(code) || !isIdentifier(name) || !approvalWorkflows.includes(workflow)
        || typeof classType !== 'string' || !Array.isArray(departments) || !departments.length || !departments.every(isIdentifier)
        || !Array.isArray(approverIds) || !approverIds.length || !approverIds.every(isIdentifier)) return [];
      return [{
        id, code, name, workflow, classType,
        departments: [...new Set(departments)], approverIds: [...new Set(approverIds)],
        ...(workflow === 'Overtime' && sequential === true ? { sequential: true } : {}),
        ...(typeof createdAt === 'string' && Number.isFinite(Date.parse(createdAt)) ? { createdAt } : {}),
      }];
    });
  }

  const separateLegacyKey = !Array.isArray(assignments);
  let records = assignments;
  if (separateLegacyKey) {
    try { records = JSON.parse(localStorage.getItem(LEGACY_APPROVERS_KEY) ?? 'null'); }
    catch { return initialApproverGroups; }
  }
  if (!Array.isArray(records)) return initialApproverGroups;

  return records.flatMap(record => {
    if (!record) return [];
    const { id, department, classType, approverId, backupId } = record;
    const workflow = separateLegacyKey ? 'Leave' : record.workflow;
    if (!isIdentifier(id) || !isIdentifier(department) || typeof classType !== 'string'
      || !isIdentifier(approverId) || !approvalWorkflows.includes(workflow)) return [];

    const approverIds = [approverId];
    if (isIdentifier(backupId) && backupId !== approverId) approverIds.push(backupId);
    return [{ id, code: id, name: department, workflow, departments: [department], classType, approverIds }];
  });
}

function restoreStaffInformation(value: unknown): StaffInformationValues | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const entries = Object.entries(value).filter(([, item]) => typeof item === 'string'
    || (Array.isArray(item) && item.every(row => row && typeof row === 'object' && !Array.isArray(row)
      && Object.values(row).every(cell => typeof cell === 'string'))));
  return Object.fromEntries(entries);
}

function readLegacyOvertime(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  } catch { return undefined; }
}

function restoreOvertimePlans(saved: unknown): OvertimePlan[] {
  const records = Array.isArray(saved) ? saved : readLegacyOvertime(LEGACY_OVERTIME_PLANS_KEY);
  return Array.isArray(records) ? records.filter(plan => plan && typeof plan.id === 'string' && typeof plan.employeeId === 'string'
    && isCalendarDate(plan.date) && isShiftTime(plan.start) && isShiftTime(plan.end) && Number.isFinite(plan.hours))
    .map(plan => {
      const sample = initialOvertimePlans.find(item => item.id === plan.id && item.employeeId === plan.employeeId
        && item.date === plan.date && item.reason === plan.reason);
      return { ...plan, approval: restoreOvertimeApproval(plan.approval), source: restoreOvertimePlanSource(plan.source) ?? sample?.source,
        batchId: typeof plan.batchId === 'string' && plan.batchId.length <= 64 ? plan.batchId : sample?.batchId };
    }) : initialOvertimePlans;
}

function restoreOvertimeSetup(saved: unknown, hasWeeklyProcess = false): OvertimeSetup {
  const records = (saved ?? readLegacyOvertime(LEGACY_OVERTIME_SETUP_KEY)) as Partial<OvertimeSetup> | undefined;
  const setup: OvertimeSetup = {
    types: Array.isArray(records?.types) ? records.types : initialOvertimeSetup.types,
    periods: Array.isArray(records?.periods) ? records.periods.filter(Boolean).map(rule => {
      const sample = initialOvertimeSetup.periods.find(item => item.id === rule.id && item.name === rule.name
        && item.periodStart === rule.periodStart && item.periodEnd === rule.periodEnd);
      return sample?.createdAt ? { ...sample, ...rule } : rule;
    }) : initialOvertimeSetup.periods,
    rates: Array.isArray(records?.rates) ? records.rates.map(rule => {
      const sample = initialOvertimeSetup.rates.find(item => item.id === rule.id && item.classType === rule.classType
        && item.workDays === rule.workDays && item.value === rule.value);
      return sample?.createdAt ? { ...sample, ...rule } : rule;
    }) : initialOvertimeSetup.rates,
    subtract: Array.isArray(records?.subtract) ? records.subtract : initialOvertimeSetup.subtract,
  };
  // Workspaces saved before weekly processing could contain only daily request windows.
  if (!hasWeeklyProcess && !weeklyOvertimePeriods(setup, true).length) {
    const savedIds = new Set(setup.periods.map(rule => rule.id));
    setup.periods = [...setup.periods, ...weeklyOvertimePeriods(initialOvertimeSetup).filter(rule => !savedIds.has(rule.id))];
  }
  return setup;
}

function serializeWorkspace(data: Data) {
  // The workspace company's files are already persisted in settings for older workspaces and reports.
  return JSON.stringify({ ...data, organizationGroups: data.organizationGroups.map(group => {
    if (group.kind !== 'company' || group.id !== primaryCompanyId) return group;
    const { profile: _profile, ...entry } = group;
    return entry;
  }) });
}

function withInitialPresaleSamples(data: Data): Data {
  if (data.presaleSamplesVersion === 1) return data;
  const employees = withDemoAttendanceStaff(data.employees);
  const adminEventSamples = demoSystemAdminEvents.filter(sample => !data.systemAdminEvents.some(event =>
    event.kind === sample.kind && event.channel === sample.channel));
  return withPeopleDemoSamples({
    ...data,
    presaleSamplesVersion: 1,
    employees,
    leaves: withDemoLeaveDetails(data.leaves, employees),
    overtime: withDemoOvertimeDetails(data.overtime),
    recruitment: data.organization.some(department => department.name === 'Admin Team')
      ? withRecruitmentDemoSamples(data.recruitment) : data.recruitment,
    attendanceHolidays: data.attendanceHolidays.length ? data.attendanceHolidays : initialDemoAttendanceHolidays,
    attendanceSetup: withDemoAttendanceSetup(data.attendanceSetup, employees, data.attendanceShifts),
    attendanceDayEndRecords: data.attendanceDayEndRecords.length ? data.attendanceDayEndRecords : demoAttendanceDayEndRecords(employees, data.attendanceShifts),
    systemAdminEvents: [...data.systemAdminEvents, ...adminEventSamples].slice(0, systemAdminEventLimit),
  });
}

function withWorkspacePresentationSamples(data: Data): Data {
  if (data.workspacePresentationVersion === 1) return data;
  const applications = new Map(initialApplicationSettings.map(setting => [setting.keyName, setting]));
  const organizationGroups = data.organizationGroups.map(group => {
    if (group.kind !== 'company' || group.id !== primaryCompanyId || group.description !== defaultCompanyName) return group;
    const sample = initialSettings.companyProfile;
    const address = group.address && group.address !== initialSettings.office ? group.address : sample.contactAddress;
    const phone = group.phone || sample.phone;
    return { ...group, address, phone, extension: group.extension || '100', profile: { ...group.profile,
      contactAddress: address, phone, email: group.profile.email || sample.email } };
  });
  const primary = organizationGroups.find(group => group.kind === 'company' && group.id === primaryCompanyId);
  return {
    ...data,
    workspacePresentationVersion: 1,
    organizationGroups,
    recruitment: withRecruitmentPresentationSamples(data.recruitment),
    settings: primary?.kind === 'company' ? { ...data.settings, companyProfile: primary.profile } : data.settings,
    applicationSettings: data.applicationSettings.map(setting => {
      const sample = applications.get(setting.keyName);
      return sample && setting.createdDate === sample.createdDate && setting.keyValue === sample.keyValue && !setting.updatedDate
        ? { ...setting, updatedDate: sample.updatedDate } : setting;
    }),
  };
}

function withPresaleDemoSamples(workspace: Data): Data {
  const sampled = withInitialPresaleSamples(withSaiPayrollDemo(withEnglishDemoEmployeeNames(workspace)));
  const presented = withWorkspacePresentationSamples(withEmployeePresentationSamples(withAttendanceTableSamples(sampled)));
  const data = withEmployeeProfileChangeSamples(presented);
  const detailed = data.employeeCodeDetailsVersion === 3 ? data : {
    ...data,
    employeeCodeDetailsVersion: 3 as const,
    employeeCodeRecords: fillDemoEmployeeCodeDetails(data.employeeCodeRecords),
    employeeRaces: fillDemoOptionDetails('race', data.employeeRaces),
    employeeReligions: fillDemoOptionDetails('religion', data.employeeReligions),
  };
  if (detailed.payrollDepartmentOrderVersion === 1) return withPayrollDemoSamples(detailed);
  const departmentNames = new Set(detailed.organization.map(department => payrollDepartmentName(department.name)));
  return withPayrollDemoSamples({
    ...detailed, payrollDepartmentOrderVersion: 1,
    organization: [...detailed.organization, ...payrollDepartmentOrder.filter(name => !departmentNames.has(name))
      .map(name => ({ name, description: name, parentId: primaryCompanyId }))],
  });
}

function readData(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.employees) && Array.isArray(parsed.leaves) && Array.isArray(parsed.overtime) && Array.isArray(parsed.announcements) && parsed.settings && typeof parsed.settings.adminName === 'string') {
        const staffIds = new Set(parsed.employees.map((employee: Employee) => employee.id));
        const requestIds = new Set(parsed.leaves.map((leave: LeaveRequest) => leave.id));
        const roster: Employee[] = [...parsed.employees, ...initialEmployees.filter(employee => ['EMP-0301', 'EMP-0302'].includes(employee.id) && !staffIds.has(employee.id))];
        const settings: Settings = { ...defaults.settings, ...parsed.settings };
        const company = typeof settings.company === 'string' && settings.company.trim() ? settings.company : defaults.settings.company;
        const companyProfile = restoreCompanyProfile(parsed.settings.companyProfile,
          typeof settings.office === 'string' ? settings.office : defaults.settings.office);
        const storedGroups = restoreOrganizationGroups(parsed.organizationGroups, company, companyProfile);
        const organizationGroups = parsed.aceDemoBrandApplied === true ? storedGroups : migratePrimaryCompanyBrand(storedGroups);
        const primary = organizationGroups.find(group => group.kind === 'company' && group.id === primaryCompanyId);
        const groupIds = new Set(organizationGroups.map(group => group.id));
        const organization = restoreOrganization(parsed.organization, roster, parsed.organizationCatalogVersion).map(department => ({
          ...department, parentId: department.parentId && groupIds.has(department.parentId) ? department.parentId : primaryCompanyId,
        }));
        const employees = roster
          .map(restoreEmployeeShiftSchedule)
          .map(employee => ({ ...restoreOrganizationAssignment(employee, organization), staffInformation: restoreStaffInformation(employee.staffInformation) }));
        const savedEmployeeCodeSampleVersion = parsed.employeeCodeSampleVersion;
        const includeEmployeeCodeSamples = typeof savedEmployeeCodeSampleVersion !== 'number'
          || !Number.isSafeInteger(savedEmployeeCodeSampleVersion) || savedEmployeeCodeSampleVersion < employeeCodeSampleVersion;
        const employeeRaces = restoreEmployeeOptions(parsed.employeeRaces, initialEmployeeRaces, employees, 'race', id => ({ id, name: id }));
        const employeeReligions = restoreEmployeeOptions(parsed.employeeReligions, initialEmployeeReligions, employees, 'religion', id => ({ id, name: id }));
        const staffOperations = restoreStaffOperations(parsed.staffOperations, new Set(employees.map(employee => employee.id)));
        if (parsed.workExperienceSamplesAdded !== true) {
          const recordIds = new Set(staffOperations.map(record => record.id));
          staffOperations.push(...initialWorkExperienceRecords.filter(record => !recordIds.has(record.id)));
        }
        const attendanceHolidays: unknown = parsed.attendanceHolidays;
        const currencies = restoreOrganizationCurrencies(parsed.organizationCurrencies);
        const currencyIds = new Set(currencies.map(currency => currency.id));
        const { approverAssignments, ...workspace } = parsed;
        return withPresaleDemoSamples({
          ...workspace,
          presaleSamplesVersion: parsed.presaleSamplesVersion === 1 ? 1 : undefined,
          attendanceTableSamplesVersion: parsed.attendanceTableSamplesVersion === 1 ? 1 : undefined,
          employeePresentationVersion: parsed.employeePresentationVersion === 1 ? 1 : undefined,
          employeeProfileChangeSamplesVersion: parsed.employeeProfileChangeSamplesVersion === 1 ? 1 : undefined,
          workspacePresentationVersion: parsed.workspacePresentationVersion === 1 ? 1 : undefined,
          payrollDemoSamplesVersion: parsed.payrollDemoSamplesVersion === 1 ? 1 : undefined,
          payrollDemoDetailsVersion: parsed.payrollDemoDetailsVersion === 1 ? 1 : undefined,
          payrollComparisonSampleVersion: parsed.payrollComparisonSampleVersion === 1 ? 1 : undefined,
          payrollInsuranceReportSampleVersion: parsed.payrollInsuranceReportSampleVersion === 1 ? 1 : undefined,
          employeeCodeDetailsVersion: parsed.employeeCodeDetailsVersion === 3 ? 3 : undefined,
          settings: { ...settings, company: primary?.description ?? company, companyProfile: primary?.kind === 'company' ? primary.profile : companyProfile },
          organization,
          organizationGroups,
          organizationCatalogVersion: 1,
          payrollDepartmentOrderVersion: parsed.payrollDepartmentOrderVersion === 1 ? 1 : undefined,
          aceDemoBrandApplied: true,
          recruitment: restoreRecruitmentData(parsed.recruitment),
          performance: restorePerformanceData(parsed.performance),
          organizationCurrencies: currencies,
          organizationExchangeRates: restoreOrganizationExchangeRates(parsed.organizationExchangeRates, currencies),
          organizationYearEndReviews: restoreOrganizationYearEndReviews(parsed.organizationYearEndReviews),
          applicationSettings: restoreApplicationSettings(parsed.applicationSettings, initialApplicationSettings),
          systemAdminLocale: restoreSystemAdminLocale(parsed.systemAdminLocale),
          employees,
          employeeProfileChanges: restoreEmployeeProfileChanges(parsed.employeeProfileChanges, new Set(employees.map(employee => employee.id))),
          medicalCheckups: Array.isArray(parsed.medicalCheckups) ? parsed.medicalCheckups : demoMedicalCheckups(employees),
          trainingRecords: Array.isArray(parsed.trainingRecords) ? parsed.trainingRecords : demoTrainingRecords(employees),
          contractAlerts: Array.isArray(parsed.contractAlerts) ? parsed.contractAlerts : restoreContractAlerts(demoContractAlerts(employees)),
          leaves: [...parsed.leaves.map((leave: LeaveRequest) => leave.certificate
            ? { ...leave, certificate: restoreLeaveCertificate(leave.certificate) } : leave),
            ...initialLeaves.filter(leave => ['LR-0107', 'LR-0108'].includes(leave.id) && !requestIds.has(leave.id))],
          leaveTypes: restoreLeaveTypes(parsed.leaveTypes),
          leaveRules: restoreLeaveRules(parsed.leaveRules),
          overtime: parsed.overtime.map((request: OvertimeRequest) => ({ ...request, approval: restoreOvertimeApproval(request.approval) })),
          overtimePlans: restoreOvertimePlans(parsed.overtimePlans),
          overtimeSetup: restoreOvertimeSetup(parsed.overtimeSetup, Array.isArray(parsed.overtimeWeekRuns)),
          overtimeWeekRuns: restoreWeeklyOvertimeRuns(parsed.overtimeWeekRuns),
          attendanceRequests: Array.isArray(parsed.attendanceRequests) ? parsed.attendanceRequests : initialAttendanceRequests,
          financialYear: parsed.financialYear && !validateFinancialYear(parsed.financialYear) ? parsed.financialYear : null,
          attendanceHolidays: Array.isArray(attendanceHolidays)
            ? attendanceHolidays.filter(holiday => holiday && typeof holiday.id === 'string' && holiday.id
              && typeof holiday.name === 'string' && isCalendarDate(holiday.date))
            : defaults.attendanceHolidays,
          attendanceShifts: restoreAttendanceShifts(parsed.attendanceShifts, employees),
          attendanceSetup: restoreAttendanceSetup(parsed.attendanceSetup),
          attendanceDayEndRecords: restoreAttendanceDayEndRecords(parsed.attendanceDayEndRecords),
          systemAdminSite: restoreSystemAdminSite(parsed.systemAdminSite, siteMenuModules, destinations),
          approverGroups: restoreApproverGroups(parsed.approverGroups, approverAssignments),
          payrollAllowanceTypes: Array.isArray(parsed.payrollAllowanceTypes) ? parsed.payrollAllowanceTypes : initialPayrollAllowanceTypes,
          payrollDeductionTypes: Array.isArray(parsed.payrollDeductionTypes) ? parsed.payrollDeductionTypes : defaults.payrollDeductionTypes,
          payrollInsuranceTypes: restorePayrollInsuranceTypes(parsed.payrollInsuranceTypes),
          payrollInsuranceDeductions: restorePayrollInsuranceDeductions(parsed.payrollInsuranceDeductions),
          payrollAdjustments: restorePayrollAdjustments(parsed.payrollAdjustments),
          payrollDeductionRates: restorePayrollDeductionRates(parsed.payrollDeductionRates),
          payrollGroups: Array.isArray(parsed.payrollGroups) ? parsed.payrollGroups : defaults.payrollGroups,
          payrollPeriodWindow: parsed.payrollPeriodWindow && !validateFinancialYear(parsed.payrollPeriodWindow) ? parsed.payrollPeriodWindow : null,
          payrollPayTypes: restorePayrollPayTypes(parsed.payrollPayTypes),
          payrollFormulas: restorePayrollFormulas(parsed.payrollFormulas),
          ssbRates: restoreSsbRates(parsed.ssbRates, currencyIds),
          taxRates: restoreTaxRates(parsed.taxRates, currencyIds),
          payrollBonuses: restorePayrollBonuses(parsed.payrollBonuses),
          payrollBonusSetup: restorePayrollBonusSetup(parsed.payrollBonusSetup),
          payrollTaxAdjustments: restorePayrollTaxAdjustments(parsed.payrollTaxAdjustments),
          employeeClassTypes: restoreEmployeeOptions(parsed.employeeClassTypes, initialEmployeeClassTypes, employees, 'classType', id => ({ id, name: id, overtimeRate: null }))
            .map(type => ({ ...type, overtimeRate: typeof type.overtimeRate === 'number' && isPayAmount(type.overtimeRate) ? type.overtimeRate : null })),
          employeeRaces: includeEmployeeCodeSamples ? addEmployeeOptionSamples('race', employeeRaces) : employeeRaces,
          employeeReligions: includeEmployeeCodeSamples ? addEmployeeOptionSamples('religion', employeeReligions) : employeeReligions,
          employeeCodeRecords: restoreEmployeeCodeRecords(parsed.employeeCodeRecords, employees, includeEmployeeCodeSamples),
          employeeCodeSampleVersion: includeEmployeeCodeSamples ? employeeCodeSampleVersion : savedEmployeeCodeSampleVersion,
          staffMovements: restoreStaffMovements(parsed.staffMovements),
          staffOperations,
          workExperienceSamplesAdded: true,
          staffInformationPreset: staffInformationPresets.find(preset => preset === parsed.staffInformationPreset) ?? null,
          accessRoles: restoreAccessRoles(parsed.accessRoles),
          userAccountOverrides: restoreUserAccountOverrides(parsed.userAccountOverrides, employees),
          systemAdminEvents: restoreSystemAdminEvents(parsed.systemAdminEvents),
        });
      }
    }
  } catch { /* Fall back to the demo if storage is unavailable. */ }
  return withPresaleDemoSamples({
    ...defaults,
    contractAlerts: restoreContractAlerts(defaults.contractAlerts),
    approverGroups: restoreApproverGroups(undefined),
    overtimePlans: restoreOvertimePlans(undefined),
    overtimeSetup: restoreOvertimeSetup(undefined),
  });
}

function readSession(data: Data) {
  const initial = data.userAccountOverrides[WORKSPACE_ADMIN_ID]?.credential ? null : WORKSPACE_ADMIN_ID;
  try {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (saved === null) return initial;
    if (saved === WORKSPACE_ADMIN_ID) return saved;
    return data.userAccountOverrides[saved]?.credential && isStoredUserAvailable(saved, data.employees, data.userAccountOverrides) ? saved : null;
  } catch { return initial; }
}

function sessionAccess(data: Data, sessionId: string | null) {
  const accounts = resolveUserAccounts(data.employees, data.settings, data.userAccountOverrides, data.accessRoles);
  const user = accounts.find(account => account.id === sessionId) ?? null;
  const role = user ? effectiveUserRole(user, data.accessRoles) : null;
  return { user, role, accounts, isRoot: user?.id === WORKSPACE_ADMIN_ID };
}

function canRunPerformanceCycle({ user, role, isRoot }: ReturnType<typeof sessionAccess>) {
  return isRoot || Boolean(role?.administrator && canAccessModule(role, 'performance')
    && canAccessWorkspacePath('performance/groups', role, isRoot, user?.employeeId));
}

function employeeInWorkspaceScope(data: Data, user: UserAccount | null, role: AccessRole | null, employee: Employee) {
  const department = data.organization.find(unit => unit.name === employee.department);
  return isEmployeeInScope(user, role, employee, department ? groupIdsForDepartment(data.organizationGroups, department) : []);
}

function overtimePlanningEmployees(data: Data, access: ReturnType<typeof sessionAccess>, staff: readonly Employee[]) {
  const { user, role, isRoot } = access;
  if (isRoot) return staff;
  if (!role || !canAccessWorkspacePath('overtime/plans', role, false, user?.employeeId)) return [];
  const authorRoles = (role.members ?? [role]).filter(member => {
    const explicit = member.programPermissions?.['overtime/plans'];
    return explicit ? explicit.view && explicit.add : member.modules.includes('overtime');
  });
  if (authorRoles.some(member => member.administrator)) return staff;
  if (!authorRoles.length) return [];
  const head = data.employees.find(employee => employee.id === user?.employeeId && employee.isHod && !employee.employmentEndedOn);
  return head ? staff.filter(employee => employee.department === head.department) : [];
}

function workspaceStaffScope(data: Data, { user, role, isRoot }: ReturnType<typeof sessionAccess>) {
  const scopedEmployees = isRoot ? data.employees : data.employees.filter(employee => employeeInWorkspaceScope(data, user, role, employee));
  const scopedDepartments = new Set(scopedEmployees.map(employee => employee.department));
  const fullDepartments: string[] = [];
  if (isRoot || (role && user?.scope.mode === 'all')) return { scopedEmployees, scopedDepartments, fullDepartments, organization: data.organization };
  const scope = role && user?.scope.mode === 'selected' ? user.scope : undefined;
  const placements = scopedEmployees.map(employeeOrganizationPath);
  const organization = data.organization.flatMap(department => {
    const name = department.name;
    if (scope?.departments.includes(name) || groupIdsForDepartment(data.organizationGroups, department).some(id => scope?.groups?.includes(id))) {
      scopedDepartments.add(name);
      fullDepartments.push(name);
      return [department];
    }
    const teams = department.teams?.flatMap(team => {
      if (scope?.teams.includes(teamAccessKey(name, team.name))) return [team];
      const teamPlacements = placements.filter(path => path.department === name && path.team === team.name);
      const sections = team.sections?.filter(section => scope?.sections?.includes(sectionAccessKey(name, team.name, section.name))
        || teamPlacements.some(path => path.section === section.name));
      return sections?.length || teamPlacements.length ? [{ ...team, sections }] : [];
    });
    if (!teams?.length && !scopedDepartments.has(name)) return [];
    scopedDepartments.add(name);
    return [{ ...department, teams }];
  });
  return { scopedEmployees, scopedDepartments, fullDepartments, organization };
}

function workflowActor(access: ReturnType<typeof sessionAccess>, staff: ReturnType<typeof workspaceStaffScope>): (PerformanceActor & RecruitmentActor) | null {
  if (!access.user) return null;
  const departments = staff.organization.map(department => department.name);
  const scope = access.user.scope;
  const managedDepartments = access.isRoot || (access.role?.administrator && scope.mode === 'all') ? departments
    : access.role?.administrator && scope.mode === 'selected' ? staff.fullDepartments : [];
  return {
    userId: access.user.id,
    employeeId: access.user.employeeId,
    displayName: access.user.name,
    isWorkspaceAdmin: access.isRoot,
    isAdministrator: Boolean(access.role?.administrator),
    employees: staff.scopedEmployees,
    departments,
    managedDepartments,
  };
}

function recruitmentDirectoryFor(data: Data, actor: RecruitmentActor): RecruitmentDirectoryEntry[] {
  const available = new Set(actor.departments);
  const today = currentMovementDate();
  const hrDepartment = data.organization.find(unit => unit.isHrDepartment)?.name;
  return data.employees
    .filter(employee => (actor.isWorkspaceAdmin || employee.department === hrDepartment || available.has(employee.department))
      && (!employee.employmentEndedOn || employee.employmentEndedOn >= today))
    .map(({ id, name, department, role, isHod }) => ({ id, name, department, role, isHod, isHrDepartment: department === hrDepartment }));
}

function canEditOtherAccount(data: Data, access: ReturnType<typeof sessionAccess>, accountId: string) {
  if (!access.role?.administrator || accountId === WORKSPACE_ADMIN_ID || accountId === access.user?.id) return false;
  const account = access.accounts.find(candidate => candidate.id === accountId);
  if (!account) return false;
  if (access.isRoot) return true;
  const canUpdateUsers = (access.role.members ?? [access.role]).some(member => member.administrator
    && member.programPermissions?.['settings/system-admin/users']?.view !== false
    && member.programPermissions?.['settings/system-admin/users']?.update !== false);
  const employee = data.employees.find(person => person.id === account.employeeId);
  return Boolean(canUpdateUsers && employee && employeeInWorkspaceScope(data, access.user, access.role, employee)
    && !effectiveUserRole(account, data.accessRoles)?.administrator);
}

function validateUserDetails(draft: UserDetailsDraft, account: Pick<UserAccount, 'id' | 'employeeId'>, accounts: readonly UserAccount[]) {
  const username = draft.username.normalize('NFC').trim().toLowerCase();
  const name = draft.name.trim();
  const email = draft.email.trim().toLowerCase();
  const phone = draft.phone.trim();
  if (!/^[\p{L}\p{N}][\p{L}\p{N}._-]{2,59}$/u.test(username)) {
    return 'Use 3 to 60 letters, numbers, periods, underscores or hyphens for the username.';
  }
  if (/^emp-\d+$/.test(username) && username !== account.employeeId?.toLowerCase()) {
    return 'That username is reserved for its employee ID.';
  }
  if (accounts.some(other => other.id !== account.id && other.username.toLowerCase() === username)) {
    return 'This username is already in use.';
  }
  if (!name || name.length > 100) return 'Enter a name with up to 100 characters.';
  if (email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address.';
  if (phone.length > 40) return 'Use 40 characters or fewer for the phone number.';
  const details: UserDetailsDraft = { username, name, email, phone };
  for (const field of Object.keys(additionalUserDetailLimits) as (keyof typeof additionalUserDetailLimits)[]) {
    const value = draft[field]?.trim();
    if (value === undefined) continue;
    if (value.length > additionalUserDetailLimits[field]) return 'Check the length of the account details.';
    details[field] = value;
  }
  return details;
}

function prepareUserScope(data: Data, scope: DataAccessScope) {
  const prepared = normalizeDataAccessScope(scope);
  if (!prepared) return 'Select a valid staff access level.';
  if (prepared.mode !== 'selected') return prepared;
  const departments = new Set(data.organization.map(department => department.name));
  const teams = new Set<string>();
  const sections = new Set<string>();
  const positions = new Set<string>();
  const ids = new Set<string>();
  for (const branch of buildOrganizationChart(data.organization, data.employees)) for (const team of branch.teams) {
    teams.add(teamAccessKey(branch.name, team.name));
    for (const section of team.sections) sections.add(sectionAccessKey(branch.name, team.name, section.name));
  }
  for (const employee of data.employees) {
    const { position } = organizationPlacement(employee);
    positions.add(position);
    ids.add(employee.id);
  }
  if (!prepared.groups?.length && !prepared.departments.length && !prepared.teams.length && !prepared.sections?.length
    && !prepared.positions.length && !prepared.employeeIds.length) {
    return 'Choose an organization unit, position or employee for selected access.';
  }
  if (prepared.departments.some(value => !departments.has(value)) || prepared.teams.some(value => !teams.has(value))
    || prepared.sections?.some(value => !sections.has(value))
    || prepared.groups?.some(id => !data.organizationGroups.some(group => group.id === id))
    || prepared.positions.some(value => !positions.has(value)) || prepared.employeeIds.some(value => !ids.has(value))) {
    return 'Choose staff access from the current organization.';
  }
  return prepared;
}

function organizationPathFromGrant(key: string): OrganizationUnitPath | undefined {
  try {
    const value: unknown = JSON.parse(key);
    if (Array.isArray(value) && (value.length === 2 || value.length === 3) && value.every(item => typeof item === 'string')) {
      const [department, team, section] = value;
      return { department, team, section };
    }
  } catch { /* Older malformed grants are discarded by scope validation. */ }
  return undefined;
}

function renameOrganizationReferences(data: Data, path: OrganizationUnitPath, name: string): Data {
  const originalName = path.section ?? path.team ?? path.department;
  if (originalName === name) return data;
  const renameDepartment = (department: string) => !path.team && department === path.department ? name : department;
  const renameGrant = (key: string) => {
    const original = organizationPathFromGrant(key);
    if (!original?.team) return key;
    const next = renameOrganizationPath(original, path, name);
    const team = next.team ?? original.team;
    return next.section ? sectionAccessKey(next.department, team, next.section) : teamAccessKey(next.department, team);
  };
  return {
    ...data,
    employees: data.employees.map(employee => {
      const oldPath = employeeOrganizationPath(employee);
      if (!containsOrganizationPath(path, oldPath)) return employee;
      const next = renameOrganizationPath(oldPath, path, name);
      return { ...employee, department: next.department, organizationAssignment: next };
    }),
    userAccountOverrides: Object.fromEntries(Object.entries(data.userAccountOverrides).map(([id, override]) => {
      if (!override.scope || override.scope.mode !== 'selected') return [id, override];
      const { scope } = override;
      return [id, { ...override, scope: { ...scope, departments: scope.departments.map(renameDepartment),
        teams: scope.teams.map(renameGrant), sections: scope.sections?.map(renameGrant) } }];
    })),
    approverGroups: data.approverGroups.map(group => ({ ...group, departments: group.departments.map(renameDepartment) })),
    recruitment: { ...data.recruitment, requisitions: data.recruitment.requisitions.map(record => ({ ...record,
      department: renameDepartment(record.department),
      team: path.team && !path.section && record.department === path.department && record.team === path.team ? name : record.team,
    })) },
    performance: { ...data.performance, appraisals: data.performance.appraisals.map(record => ({ ...record, department: renameDepartment(record.department) })) },
    payrollGroups: data.payrollGroups.map(group => group.status !== 'Draft' || !group.departments ? group
      : { ...group, departments: group.departments.map(renameDepartment) }),
    staffMovements: data.staffMovements.map(record => ({ ...record,
      before: { ...record.before, department: renameDepartment(record.before.department) },
      after: { ...record.after, department: renameDepartment(record.after.department) },
    })),
  };
}

type EmployeeProfileChanges = EmployeeProfilePatch | ((employee: Employee) => EmployeeProfilePatch);

export type EmployeeProfileDraftStep = {
  id: string;
  action:
    | ['updateEmployeeProfile', changes: EmployeeProfileChanges]
    | ['requestEmployeeProfileChange', change: EmployeeProfileChangeDraft]
    | ['saveStaffOperation', values: Record<string, string>, recordId?: string]
    | ['removeStaffOperation', recordId: string]
    | ['saveEmployeePayrollAssignment', kind: PayrollAdjustmentKind, assignment: EmployeePayrollAssignment, previousTypeId?: string]
    | ['removeEmployeePayrollAssignment', kind: PayrollAdjustmentKind, typeId: string]
    | ['savePayrollInsuranceDeduction', draft: PayrollInsuranceDeductionDraft, recordId?: string]
    | ['removePayrollInsuranceDeduction', recordId: string];
};

export type EmployeeProfileDraftPreview = {
  employee: Employee;
  workExperience: StaffOperationRecord[];
  insuranceDeductions: PayrollInsuranceDeduction[];
};

function previewProfileRecordDates<T extends EmployeeRecordDates>(record: T, original?: T): T {
  return record === original ? record : { ...record, createdAt: original?.createdAt, updatedAt: original?.updatedAt };
}

function finalizeProfileRecordDates<T extends EmployeeRecordDates & { id: string }>(original: T[], staged: T[]): T[] {
  if (original === staged) return staged;
  const savedIds = new Set(original.map(record => record.id));
  return staged.map(record => record.updatedAt && !savedIds.has(record.id) ? { ...record, updatedAt: undefined } : record);
}

type Store = Omit<Data, 'userAccountOverrides'> & {
  recruitmentDirectory: readonly RecruitmentDirectoryEntry[];
  recruitmentManagedDepartments: readonly string[];
  dispatchRecruitment: (action: RecruitmentAction) => string | null;
  dispatchPerformance: (action: PerformanceAction) => string | null;
  canRunPerformanceCycle: boolean;
  employeePayslips: EmployeePayslip[];
  readPayrollReportGroups: (path: string) => readonly PayrollGroup[];
  currentUser: UserAccount | null;
  currentRole: AccessRole | null;
  isWorkspaceAdmin: boolean;
  canManageUsers: boolean;
  canViewStaffSalary: boolean;
  canApproveRequests: boolean;
  leaveHandoverDirectory: (Pick<Employee, 'id' | 'staffNo' | 'name' | 'email'> & { isActive: boolean })[];
  leaveHandoverAssignments: LeaveHandoverAssignment[];
  payrollRestrictedPositions: readonly string[];
  isPayrollEmployeeRestricted: (employee: Employee) => boolean;
  userAccounts: UserAccount[];
  canEditUserAccount: (id: string) => boolean;
  creatableUserEmployees: Employee[];
  createUserAccount: (draft: UserAccountDraft) => Promise<string | null>;
  canRemoveUserAccount: (id: string) => boolean;
  removeUserAccounts: (ids: readonly string[]) => string | null;
  signIn: (username: string, password: string) => Promise<string | null>;
  signOut: () => void;
  saveAccessRole: (draft: Omit<AccessRole, 'id'>, id?: string) => string | null;
  removeAccessRole: (id: string) => string | null;
  saveUserAccess: (accountId: string, roleId: string, scope: DataAccessScope) => string | null;
  saveUserRoles: (accountId: string, roleIds: readonly string[]) => string | null;
  saveUserScope: (accountId: string, scope: DataAccessScope, policy?: UserDataAccessPolicy) => string | null;
  saveUserDetails: (accountId: string, draft: UserDetailsDraft) => string | null;
  changeUserPassword: (accountId: string, newPassword: string, currentPassword?: string) => Promise<string | null>;
  departments: string[];
  departmentDescriptions: Record<string, string>;
  saveOrganizationUnit: (draft: OrganizationUnitDraft, target: OrganizationUnitTarget) => string | null;
  saveOrganizationGroup: (draft: OrganizationGroupDraft, id?: string) => { id: string } | { error: string };
  removeOrganizationGroup: (id: string) => string | null;
  removeOrganizationUnit: (path: OrganizationUnitPath) => string | null;
  assignOrganizationEmployee: (employeeId: string, path: OrganizationUnitPath) => string | null;
  saveOrganizationCurrency: (draft: CurrencyDraft, id?: string) => string | null;
  removeOrganizationCurrencies: (ids: readonly string[]) => string | null;
  saveOrganizationExchangeRates: (draft: ExchangeRateYearDraft) => string | null;
  processOrganizationYearEnd: (period: FinancialYear) => string | null;
  undoOrganizationYearEnd: (period: FinancialYear) => string | null;
  moveEmployee: (employeeId: string, department: string) => string | null;
  applyStaffMovement: (draft: StaffMovementDraft) => string | null;
  savePayrollResignationNotice: (employeeId: string, notice?: PayrollResignationNotice) => string | null;
  addEmployee: (employee: Omit<Employee, 'id' | 'shiftSchedule'>, candidateId?: string) => string | null;
  updateEmployeeProfile: (employeeId: string, changes: EmployeeProfileChanges) => string | null;
  requestEmployeeProfileChange: (employeeId: string, draft: EmployeeProfileChangeDraft) => string | null;
  previewEmployeeProfileDraft: (employeeId: string, draft: readonly EmployeeProfileDraftStep[]) => EmployeeProfileDraftPreview | string;
  saveEmployeeProfileDraft: (employeeId: string, draft: readonly EmployeeProfileDraftStep[]) => string | null;
  reviewEmployeeProfileChange: (id: string, decision: 'Approved' | 'Rejected', note: string) => string | null;
  assignStaffNumbersAsFingerprints: () => { assigned: number; skipped: number; error?: string };
  setStaffInformationPreset: (preset: StaffInformationPreset | null) => void;
  saveMedicalCheckup: (draft: Omit<MedicalCheckup, 'id' | keyof EmployeeRecordDates>, id?: string) => string | null;
  scheduleMedicalReview: (cutoff: string, employees: readonly string[]) => string | null;
  removeMedicalCheckup: (id: string) => string | null;
  saveTrainingRecord: (draft: Omit<TrainingRecord, 'id' | keyof EmployeeRecordDates>, id?: string) => string | null;
  importTrainingRecords: (rows: readonly TrainingDraft[]) => { added: number; skipped: number; error?: string };
  removeTrainingRecord: (id: string) => string | null;
  saveContractAlert: (draft: Omit<ContractAlert, 'id'>, id?: string) => string | null;
  removeContractAlert: (id: string) => string | null;
  saveFinancialYear: (draft: FinancialYear) => string | null;
  saveAttendanceHoliday: (draft: AttendanceHolidayDraft, id?: string) => string | null;
  importAttendanceHolidays: (rows: readonly AttendanceHolidayDraft[]) => { added: number; skipped: number; error?: string };
  removeAttendanceHoliday: (id: string) => string | null;
  saveAttendanceShift: (draft: Omit<AttendanceShift, 'id'>, id?: string) => string | null;
  removeAttendanceShift: (id: string) => string | null;
  saveAttendancePeriod: (draft: AttendanceDateWindow) => string | null;
  saveAttendanceRule: (draft: AttendanceRuleDraft, id?: string) => string | null;
  removeAttendanceRule: (id: string) => string | null;
  saveLeaveEntitlement: (draft: LeaveEntitlementDraft, id?: string) => string | null;
  removeLeaveEntitlements: (ids: readonly string[]) => string | null;
  saveDriverAttendanceImport: (filename: string, rows: readonly DriverAttendanceRow[]) => string | null;
  processAttendanceDayEnd: (window: AttendanceDateWindow, department: string, companyId: string) => number | string;
  saveAttendanceDayEndReview: (id: string, review: AttendanceDayEndReview) => string | null;
  saveApproverGroup: (draft: ApproverGroupDraft, id?: string) => string | null;
  removeApproverGroup: (id: string) => string | null;
  savePayrollAllowanceType: (name: string, id?: string, options?: PayrollTypeOptions) => string | null;
  removePayrollAllowanceType: (id: string) => string | null;
  savePayrollDeductionType: (name: string, id?: string, options?: PayrollTypeOptions) => string | null;
  removePayrollDeductionType: (id: string) => string | null;
  savePayrollInsuranceType: (code: string, name: string, id?: string) => string | null;
  savePayrollInsuranceDeduction: (draft: PayrollInsuranceDeductionDraft, id?: string) => string | null;
  removePayrollInsuranceDeduction: (id: string) => string | null;
  removePayrollInsuranceTypes: (ids: readonly string[]) => string | null;
  savePayrollDeductionRates: (rates: PayrollDeductionRates) => string | null;
  saveEmployeePayrollAssignment: (employeeId: string, kind: PayrollAdjustmentKind, assignment: EmployeePayrollAssignment, previousTypeId?: string) => string | null;
  removeEmployeePayrollAssignment: (employeeId: string, kind: PayrollAdjustmentKind, typeId: string) => string | null;
  savePayrollAdjustment: (draft: PayrollAdjustmentDraft, id?: string) => string | null;
  removePayrollAdjustment: (id: string) => string | null;
  savePayrollAdjustmentUpload: (draft: PayrollAdjustmentUploadDraft, rows: readonly PayrollAdjustmentUploadRow[]) => string | null;
  createPayrollGroup: (draft: PayrollGroupDraft) => { id: string } | { error: string };
  deletePayrollGroup: (id: string, confirmation: string) => string | null;
  setPayrollGroupEmployees: (id: string, employeeIds: string[]) => string | null;
  generatePayrollGroup: (id: string) => string | null;
  publishPayrollGroup: (id: string) => string | null;
  processPayroll: (draft: PayrollProcessDraft) => { id: string } | { error: string };
  updatePayrollHistory: (rows: readonly { groupId: string; employeeId: string; patch: PayrollHistoryRowPatch }[]) => string | null;
  savePayrollPeriodWindow: (window: FinancialYear) => string | null;
  savePayrollPayType: (draft: Pick<PayrollPayType, 'code' | 'name'>, id?: string) => string | null;
  removePayrollPayType: (id: string) => string | null;
  savePayrollFormula: (payTypeId: string, formula: PayrollFormula) => string | null;
  saveSsbRate: (draft: SsbRateDraft, id?: string) => string | null;
  removeSsbRates: (ids: readonly string[]) => string | null;
  saveTaxRate: (draft: TaxRateDraft, id?: string) => string | null;
  removeTaxRates: (ids: readonly string[]) => string | null;
  processNewYearBonus: (serviceMonth: string, departments: readonly string[]) => string | null;
  savePayrollBonusSetup: (month: string, enabled: boolean) => string | null;
  savePayrollTaxAdjustments: (from: string, to: string, changes: readonly PayrollTaxAdjustmentChange[]) => string | null;
  saveEmployeeClassType: (name: string, overtimeRate: number | null, id?: string) => string | null;
  removeEmployeeClassType: (id: string) => string | null;
  saveEmployeeCode: (catalog: ManagedEmployeeCodeCatalog, values: Record<string, string>, id?: string) => string | null;
  removeEmployeeCode: (catalog: ManagedEmployeeCodeCatalog, id: string) => string | null;
  saveStaffOperation: (register: StaffOperationRegister, employeeId: string, values: Record<string, string>, id?: string) => string | null;
  removeStaffOperation: (register: StaffOperationRegister, id: string) => string | null;
  saveEmployeeRace: (name: string, id?: string, code?: string) => string | null;
  removeEmployeeRace: (id: string) => string | null;
  saveEmployeeReligion: (name: string, id?: string, code?: string) => string | null;
  removeEmployeeReligion: (id: string) => string | null;
  saveLeaveType: (draft: Omit<LeaveTypePolicy, 'id'>, id?: string) => string | null;
  removeLeaveType: (id: string) => string | null;
  saveLeaveRules: (rules: LeaveRules) => string | null;
  saveLeaveRequest: (draft: LeaveRequestDraft, id?: string) => { request: LeaveRequest } | { error: string };
  setLeaveHandoverRemark: (id: string, remark: string) => string | null;
  decideLeave: (id: string, status: 'Approved' | 'Rejected', note?: string) => string | null;
  saveOvertimeRule: (tab: OvertimeRuleTab, draft: Omit<OvertimeSetupRule, 'id'>, id?: string) => string | null;
  saveOvertimeClassRate: (classType: string, days: readonly OvertimeRateDay[] | null) => string | null;
  saveOvertimeMonthSchedule: (month: string, weeks: readonly OvertimeWeekDraft[] | null, adding?: boolean) => string | null;
  processOvertimeWeek: (companyId: string, department: string, periodId: string) => { saved: number } | { error: string };
  removeOvertimeRule: (tab: OvertimeRuleTab, id: string) => string | null;
  addOvertimePlan: (draft: OvertimePlanDraft) => string | null;
  addOvertimePlanBatch: (drafts: readonly OvertimePlanDraft[], source?: Exclude<OvertimePlanSource, 'emergency'>) => string | null;
  overtimePlanningEmployeeIds: readonly string[];
  canReviewOvertimeEntry: (employeeId: string, approverId?: string, approval?: OvertimeApproval) => boolean;
  canReviewOvertimeRequest: (request: OvertimeRequest) => boolean;
  getOvertimeApproval: (employeeId: string) => OvertimeApproval | undefined;
  getOvertimeReviewContact: (entryId: string, kind: 'plan' | 'request') => Pick<Employee, 'name' | 'email'> | undefined;
  canAdjustOvertime: boolean;
  getOvertimeAttendanceHours: (employeeId: string, date: string, start: string, end: string) => number | null;
  decideOvertimePlan: (id: string, status: 'Approved' | 'Rejected' | 'Returned', note?: string) => string | null;
  addOvertime: (request: OvertimeRequestDraft) => string | null;
  decideOvertime: (id: string, status: 'Approved' | 'Rejected' | 'Returned', note?: string, adjustedActual?: number) => string | null;
  addAttendanceRequest: (draft: AttendanceRequestDraft) => string | null;
  decideAttendanceRequest: (id: string, decision: 'Approved' | 'Rejected', note?: string) => string | null;
  addAnnouncement: (announcement: Omit<Announcement, 'id'>) => void;
  saveApplicationSetting: (draft: ApplicationSettingDraft, existingKey?: string) => string | null;
  saveSystemAdminCulture: (draft: SystemAdminCultureDraft, id?: string) => string | null;
  removeSystemAdminCulture: (id: string) => string | null;
  saveSystemAdminLanguage: (cultureId: string) => string | null;
  saveSystemAdminResource: (cultureId: string, key: SystemAdminResourceKey, value: string | null) => string | null;
  systemAdminStorageIssue: boolean;
  prepareWorkspaceBackup: () => { json: string; date: string } | null;
  saveSystemApplication: (draft: SystemApplicationDraft, id?: string) => string | null;
  removeSystemApplications: (ids: readonly string[]) => string | null;
  saveSystemMenu: (draft: SystemMenuDraft, id?: string) => string | null;
  removeSystemMenu: (id: string) => string | null;
  moveSystemMenu: (id: string, direction: 'up' | 'down') => string | null;
  saveSystemMenuRootOverride: (id: string, draft: SystemMenuRootOverride) => string | null;
  saveSystemMenuOverride: (key: string, draft: SystemMenuOverride) => string | null;
  saveSystemMenuGroup: (draft: SystemMenuGroupDraft, id?: string) => string | null;
  removeSystemMenuGroup: (id: string) => string | null;
  saveSystemMenuGroupApplications: (id: string, applicationIds: readonly string[]) => string | null;
  toast: (message: string) => void;
};
const Context = createContext<Store | null>(null);

type EmployeeProfileDraftStoreOverrides = Partial<Pick<Store,
  'employees' | 'staffOperations' | 'payrollInsuranceDeductions' | 'updateEmployeeProfile' | 'requestEmployeeProfileChange' |
  'saveStaffOperation' | 'removeStaffOperation' | 'saveEmployeePayrollAssignment' | 'removeEmployeePayrollAssignment' |
  'savePayrollInsuranceDeduction' | 'removePayrollInsuranceDeduction' | 'toast'
>>;

export function EmployeeProfileDraftStoreProvider({ value, children }: { value: EmployeeProfileDraftStoreOverrides; children: ReactNode }) {
  const store = useStore();
  return <Context.Provider value={{ ...store, ...value }}>{children}</Context.Provider>;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState(readData);
  const [sessionId, setSessionId] = useState(() => readSession(data));
  const latest = useRef(data);
  const storedData = useRef<Data | null>(null);
  const latestSession = useRef(sessionId);
  const [message, setMessage] = useState('');
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  let profileDraftStepId: string | undefined;
  useEffect(() => {
    if (data === storedData.current) return;
    try {
      localStorage.setItem(KEY, serializeWorkspace(data));
      storedData.current = data;
    } catch { setStorageUnavailable(true); }
  }, [data]);
  useEffect(() => {
    function synchronize(event: StorageEvent) {
      if (event.storageArea !== localStorage || event.key !== KEY || !event.newValue || event.newValue !== localStorage.getItem(KEY)) return;
      const next = readData();
      storedData.current = next;
      latest.current = next;
      setData(next);
      if (latestSession.current && !isStoredUserAvailable(latestSession.current, next.employees, next.userAccountOverrides)) switchSession(null);
    }
    window.addEventListener('storage', synchronize);
    return () => window.removeEventListener('storage', synchronize);
  }, []);
  useEffect(() => {
    try { sessionStorage.setItem(SESSION_KEY, sessionId ?? ''); } catch { setStorageUnavailable(true); }
  }, [sessionId]);
  function update(fn: (value: Data) => Data) {
    const next = fn(latest.current);
    latest.current = next;
    if (profileDraftStepId === undefined) setData(next);
  }
  function commitWorkspaceChange(next: Data, errorMessage: string) {
    try {
      localStorage.setItem(KEY, serializeWorkspace(next));
      storedData.current = next;
    } catch { return errorMessage; }
    update(() => next);
    return null;
  }
  function commitOrganizationChange(next: Data) {
    return commitWorkspaceChange(next, 'The organization change could not be saved. Check available browser storage.');
  }

  function replayEmployeeProfileDraftStep(employeeId: string, action: EmployeeProfileDraftStep['action'], access: ReturnType<typeof sessionAccess>) {
    switch (action[0]) {
      case 'updateEmployeeProfile':
        return store.updateEmployeeProfile(employeeId, action[1]);
      case 'requestEmployeeProfileChange':
        return store.requestEmployeeProfileChange(employeeId, action[1]);
      case 'saveStaffOperation':
      case 'removeStaffOperation': {
        if (!canViewEmployeeWorkExperience(access.role, access.isRoot)) return staffPermissionError;
        const recordId = action[0] === 'saveStaffOperation' ? action[2] : action[1];
        if (recordId !== undefined && !latest.current.staffOperations.some(record => record.id === recordId
          && record.register === 'work-experience' && record.employeeId === employeeId)) return 'This work experience record could not be found.';
        return action[0] === 'saveStaffOperation' ? store.saveStaffOperation('work-experience', employeeId, action[1], recordId)
          : store.removeStaffOperation('work-experience', action[1]);
      }
      case 'saveEmployeePayrollAssignment':
        return store.saveEmployeePayrollAssignment(employeeId, action[1], action[2], action[3]);
      case 'removeEmployeePayrollAssignment':
        return store.removeEmployeePayrollAssignment(employeeId, action[1], action[2]);
      case 'savePayrollInsuranceDeduction':
        if (action[1].employeeId !== employeeId) return staffPermissionError;
        return store.savePayrollInsuranceDeduction(action[1], action[2]);
      case 'removePayrollInsuranceDeduction':
        if (!latest.current.payrollInsuranceDeductions.some(record => record.id === action[1] && record.employeeId === employeeId)) {
          return 'This insurance deduction could not be found.';
        }
        return store.removePayrollInsuranceDeduction(action[1]);
    }
  }

  function replayEmployeeProfileDraft(employeeId: string, draft: readonly EmployeeProfileDraftStep[]) {
    const original = latest.current;
    const before = original.employees.find(employee => employee.id === employeeId);
    if (!before) return 'Employee could not be found.';
    const access = sessionAccess(original, latestSession.current);
    if (!canAccessWorkspacePath('employees', access.role, access.isRoot, access.user?.employeeId)
      || !employeeInWorkspaceScope(original, access.user, access.role, before)) return staffPermissionError;
    if (profileDraftStepId !== undefined) return 'The profile draft is already being processed.';

    const stepIds = new Set<string>();
    // Existing mutations validate against latest. During replay, update writes only the staged snapshot.
    try {
      for (const { id, action } of draft) {
        if (!id || stepIds.has(id)) return 'This profile draft contains a duplicate change.';
        stepIds.add(id);
        profileDraftStepId = id;
        const error = replayEmployeeProfileDraftStep(employeeId, action, access);
        if (error) return error;
      }
      const staged = latest.current;
      const after = staged.employees.find(item => item.id === employeeId) ?? before;
      const employee = after.department === before.department && after.organizationAssignment !== before.organizationAssignment
        ? { ...after, organizationAssignment: before.organizationAssignment } : after;
      const workspace = employee === after ? staged : {
        ...staged, employees: staged.employees.map(item => item.id === employeeId ? employee : item),
      };
      return { access, original, staged: workspace, before, employee };
    } finally {
      profileDraftStepId = undefined;
      latest.current = original;
    }
  }
  function withAdminEvent(current: Data, kind: SystemAdminEventKind,
    details: Pick<SystemAdminEvent, 'actorId' | 'targetId' | 'channel'> = {}) {
    const event: SystemAdminEvent = {
      id: crypto.getRandomValues(new Uint32Array(4)).join('-'),
      time: new Date().toISOString(), kind, actorId: latestSession.current ?? undefined, ...details,
    };
    return { ...current, systemAdminEvents: [event, ...current.systemAdminEvents].slice(0, systemAdminEventLimit) };
  }
  function updateWithAdminEvent(kind: SystemAdminEventKind, change: (value: Data) => Data = value => value,
    details: Pick<SystemAdminEvent, 'actorId' | 'targetId' | 'channel'> = {}) {
    update(current => withAdminEvent(change(current), kind, details));
  }
  function commitSystemAdminSite(next: SystemAdminSite | string) {
    if (typeof next === 'string') return next;
    updateWithAdminEvent('site-settings-saved', current => ({ ...current, systemAdminSite: next }));
    return null;
  }
  function toast(text: string) { setMessage(text); }
  function switchSession(id: string | null) {
    latestSession.current = id;
    setSessionId(id);
    setMessage('');
    try { sessionStorage.setItem(SESSION_KEY, id ?? ''); } catch { setStorageUnavailable(true); }
  }
  function canManageWorkspace() { return latestSession.current === WORKSPACE_ADMIN_ID; }
  function canChangeEmployee(employeeId: string, module: ModulePermission, kind: 'administrator' | 'request' = 'administrator') {
    const access = sessionAccess(latest.current, latestSession.current);
    if (access.isRoot) return true;
    if (!canAccessModule(access.role, module)) return false;
    if (kind === 'request' && access.user?.employeeId === employeeId) return true;
    const employee = latest.current.employees.find(person => person.id === employeeId);
    return Boolean(access.role?.administrator && employee && employeeInWorkspaceScope(latest.current, access.user, access.role, employee));
  }
  function canReviewEmployeeRequest(employeeId: string, module: ModulePermission) {
    if ((module === 'leave' || module === 'overtime') && currentDataAccessPolicy()?.authorizedApprove === false) return false;
    return latestSession.current !== employeeId && canChangeEmployee(employeeId, module);
  }
  function canReviewOvertimeEntry(employeeId: string, approverId?: string, approval?: OvertimeApproval) {
    if (!canReviewEmployeeRequest(employeeId, 'overtime')) return false;
    const next = pendingOvertimeApprover(approval);
    if (approval && !next) return false;
    const access = sessionAccess(latest.current, latestSession.current);
    if (access.isRoot) return true;
    const reviewer = access.user?.employeeId;
    if (approval) return reviewer === next;
    const employee = latest.current.employees.find(person => person.id === employeeId);
    const group = employee && findApproverGroup(latest.current.approverGroups, 'Overtime', employee);
    return Boolean(reviewer && (reviewer === approverId || group?.approverIds.includes(reviewer) || (!approverId && !group)));
  }

  function canReviewOvertimeRequest(request: OvertimeRequest) {
    const plan = latest.current.overtimePlans.find(item => item.id === request.planId);
    return request.status === 'Pending' && canReviewOvertimeEntry(request.employeeId, plan?.approverId, request.approval);
  }

  function getOvertimeApproval(employeeId: string) {
    const { approverGroups, employees } = latest.current;
    const staff = employees.find(employee => employee.id === employeeId);
    if (!staff || (!canChangeEmployee(employeeId, 'overtime', 'request') && !canPlanOvertimeFor(staff))) return undefined;
    return startOvertimeApproval(approverGroups, staff, employees);
  }

  function canPlanOvertimeFor(employee: Employee) {
    const current = latest.current;
    const access = sessionAccess(current, latestSession.current);
    return employeeInWorkspaceScope(current, access.user, access.role, employee)
      && overtimePlanningEmployees(current, access, [employee]).length > 0;
  }

  function getOvertimeReviewContact(entryId: string, kind: 'plan' | 'request') {
    const { overtime, overtimePlans, employees, approverGroups } = latest.current;
    const request = kind === 'request' ? overtime.find(item => item.id === entryId) : undefined;
    const plan = overtimePlans.find(item => item.id === (kind === 'plan' ? entryId : request?.planId));
    const record = request ?? plan;
    if (!record || record.status !== 'Pending') return undefined;
    const staff = employees.find(person => person.id === record.employeeId);
    if (!canChangeEmployee(record.employeeId, 'overtime', 'request') && !(kind === 'plan' && staff && canPlanOvertimeFor(staff))) return undefined;
    const id = pendingOvertimeApprover(record.approval) ?? plan?.approverId
      ?? (staff && findApproverGroup(approverGroups, 'Overtime', staff)?.approverIds.find(id => id !== staff.id));
    const reviewer = employees.find(employee => employee.id === id && !employee.employmentEndedOn);
    return reviewer?.email ? { name: reviewer.name, email: reviewer.email } : undefined;
  }

  function getOvertimeAttendanceHours(employeeId: string, date: string, start: string, end: string) {
    if (!canChangeEmployee(employeeId, 'overtime', 'request') || !isCalendarDate(date)) return null;
    const { employees, attendanceShifts, attendanceRequests, attendanceDayEndRecords, attendanceSetup, leaves } = latest.current;
    const employee = employees.find(person => person.id === employeeId);
    if (!employee) return null;
    const existing = attendanceDayEndRecords.filter(record => record.employeeId === employeeId && record.date === date && record.status === 'Approved');
    const records = existing.length ? existing : prepareAttendanceDayEnd({ startDate: date, endDate: date }, allAttendanceDepartments, {
      employees: [employee], shifts: attendanceShifts, attendance: getAttendanceRecords([employee], attendanceShifts, attendanceRequests),
      corrections: attendanceRequests, imports: attendanceSetup.driverImports, leaves,
    });
    return overtimeHoursFromAttendance(records, { employeeId, date, start, end }, employee, attendanceShifts);
  }

  function submitOvertimePlans(drafts: readonly OvertimePlanDraft[], source: Exclude<OvertimePlanSource, 'emergency'>) {
    const current = latest.current;
    const access = sessionAccess(current, latestSession.current);
    const { scopedEmployees } = workspaceStaffScope(current, access);
    const plannable = new Map(overtimePlanningEmployees(current, access, scopedEmployees).map(employee => [employee.id, employee]));
    const visible = new Set(scopedEmployees.map(employee => employee.id));
    if (drafts.some(draft => !plannable.has(draft.employeeId))) return staffPermissionError;

    const { employees, overtimePlans, overtimeSetup, attendanceShifts, approverGroups } = current;
    const staged = drafts.map(draft => ({ draft, approval: startOvertimeApproval(approverGroups, plannable.get(draft.employeeId)!, employees) }));
    if (staged.some(({ draft, approval }) => !approval && !visible.has(draft.approverId))) return staffPermissionError;
    if (staged.some(({ approval }) => approval && !approval.approverIds.length)) return 'Assign an active overtime reviewer other than this employee.';
    const plans = prepareOvertimePlanBatch(staged.map(({ draft, approval }) => ({ ...draft, approverId: approval?.approverIds[0] ?? draft.approverId })),
      employees, overtimePlans, overtimeSetup, attendanceShifts);
    if (typeof plans === 'string') return plans;
    const batchId = source === 'excel' || plans.length > 1 ? `OTB-${crypto.randomUUID().slice(0, 8)}` : undefined;
    update(data => ({ ...data, overtimePlans: [...plans.map((plan, index) => ({ ...plan, approval: staged[index].approval, source, batchId })), ...data.overtimePlans] }));
    toast(plans.length === 1 ? 'Overtime plan submitted.' : `${plans.length} overtime plans submitted.`);
    return null;
  }
  function currentDataAccessPolicy() {
    const id = latestSession.current;
    return id && id !== WORKSPACE_ADMIN_ID ? latest.current.userAccountOverrides[id]?.dataAccessPolicy : undefined;
  }
  function isPayrollEmployeeRestrictedForSave(employee: Employee) {
    return isPayrollPositionRestricted(employee, latest.current.employeeCodeRecords.position, currentDataAccessPolicy()?.restrictedPayrollPositions ?? []);
  }
  function canManagePayroll() {
    const { isRoot, role } = sessionAccess(latest.current, latestSession.current);
    return isRoot || Boolean(role?.administrator && canAccessModule(role, 'payroll'));
  }
  function getPayrollGroup(id: string) {
    const group = latest.current.payrollGroups.find(item => item.id === id);
    if (!group || !canManagePayroll() || (!canManageWorkspace() && group.ownerId !== latestSession.current)) {
      return 'You do not have access to this payroll group.';
    }
    return group;
  }
  function getDraftPayrollGroup(id: string) {
    const group = getPayrollGroup(id);
    if (typeof group === 'string') return group;
    return group.status === 'Draft' ? group : 'This payroll group has already been generated.';
  }
  function calculatePayrollSnapshot(group: Extract<PayrollGroup, { status: 'Draft' }>): Extract<PayrollGroup, { status: 'Generated' }> | string {
    if (!group.employeeIds.length) return 'Add at least one employee before generating payroll.';
    const data = latest.current;
    const formula = group.payTypeId ? data.payrollFormulas[group.payTypeId] ?? defaultPayrollFormula : defaultPayrollFormula;
    const employeeIds = group.employeeIds.filter(id => {
      const employee = data.employees.find(item => item.id === id);
      return !employee || !isPayrollEmployeeRestrictedForSave(employee);
    });
    if (!employeeIds.length) return 'Add an employee in an allowed position before generating payroll.';
    const { from, to } = payrollGroupDateRange(group);
    const policy = myanmarPayrollTaxPolicy(group.period);
    const noticePeriods = policy ? payrollPeriods(group.source === 'payroll-process'
      ? data.payrollPeriodWindow ?? data.financialYear ?? demoPayrollWindow
      : { startDate: `${policy.firstPeriod}-01`, endDate: payrollGroupDateRange({ period: policy.lastPeriod }).to }) : [];
    const attendance = getAttendanceRecords(data.employees, data.attendanceShifts, data.attendanceRequests, data.attendanceDayEndRecords)
      .filter(record => record.date >= from && record.date <= to);
    const approvedLeave = data.leaves.filter(leave => leave.status === 'Approved' && leave.to >= from && leave.from <= to);
    const approvedOvertime = formula.overtime
      ? data.overtime.filter(request => request.status === 'Approved' && request.date >= from && request.date <= to) : [];
    const holidays = new Set(data.attendanceHolidays.map(holiday => holiday.date));
    const deductionRates = data.payrollDeductionRates;
    const ssbRate = data.ssbRates.find(rate => rate.currencyId === workspaceCurrencyId);
    const configuredTaxBands = data.taxRates.find(rate => rate.currencyId === workspaceCurrencyId)?.bands;
    const taxRateBands = formula.tax && configuredTaxBands && JSON.stringify(configuredTaxBands) !== JSON.stringify(defaultTaxRateBands)
      ? configuredTaxBands.map(band => ({ ...band })) : undefined;
    const bonuses = new Map(formula.bonus ? payrollProcessBonuses(
      data.employees.filter(employee => employeeIds.includes(employee.id)), group.period, data.payrollBonusSetup, data.payrollBonuses,
    ).map(record => [record.employeeId, record.amount]) : []);
    const rows: PayrollGeneratedRow[] = [];
    for (const employeeId of employeeIds) {
      if (!canChangeEmployee(employeeId, 'payroll')) return staffPermissionError;
      const employee = data.employees.find(item => item.id === employeeId);
      if (!employee || !isPayrollGroupEmployeeEligible(employee, to, group.departments)) {
        return 'Remove employees who are no longer eligible for this payroll group.';
      }
      const { name, department, role, salary, joined, staffNo } = employee;
      const grade = data.employeeCodeRecords.grade.find(item => item.id === employee.gradeCodeId)?.name;
      const includesSsb = group.payTypeId ? formula.ssb
        : (data.payrollFormulas[employee.payTypeId ?? defaultPayrollPayType.id] ?? defaultPayrollFormula).ssb;
      const ssb = includesSsb && employee.ssbStatus === true ? calculatePayrollSsb(ssbRate, salary) : undefined;
      const employeeSsb = ssb?.ssbEmployee ?? 0;
      const insuranceForMonth = (month: string) => calculatePayrollInsurance(formula.insurance ? data.payrollInsuranceDeductions
        .filter(entry => entry.employeeId === employeeId && entry.month === month) : [], data.payrollInsuranceTypes, salary);
      const { insurance, insuranceItems, insuranceRelief } = insuranceForMonth(group.period);
      const through = employee.employmentEndedOn && employee.employmentEndedOn < to ? employee.employmentEndedOn : to;
      const employmentFraction = payrollEmploymentFraction(employee, data.attendanceShifts, holidays, from, to);
      const staffAttendance = attendance.filter(record => record.employeeId === employeeId && (!joined || record.date >= joined) && record.date <= through);
      const pay = employeePayrollBreakdown(employee, data.payrollAllowanceTypes, data.payrollDeductionTypes, {
        period: group.period, from, to, adjustments: data.payrollAdjustments, attendanceDays: payrollAttendanceDays(staffAttendance), employmentFraction,
      });
      const allowanceItems = formula.allowance ? pay.allowanceItems : [];
      const deductionItems = formula.deduction ? pay.deductionItems : [];
      if (![salary, ...allowanceItems.map(item => item.amount), ...deductionItems.map(item => item.amount)].every(isPayAmount)) {
        return `Review the pay settings for ${name} before generating payroll.`;
      }
      const activity = payrollAttendanceForPeriod({
        employee, attendance: staffAttendance,
        leave: approvedLeave.filter(record => record.employeeId === employeeId), shifts: data.attendanceShifts, holidays, from, to: through,
      });
      const lateDeduction = formula.attendanceDeduction ? payrollAbsenceDeduction(activity.lateMinutes, deductionRates.latePerMinute) : undefined;
      const unpaidLeaveDeduction = formula.leaveDeduction ? payrollAbsenceDeduction(activity.unpaidLeaveWorkDays, deductionRates.unpaidLeavePerDay) : undefined;
      const deduction = (formula.deduction ? pay.deduction : 0) + (lateDeduction ?? 0) + (unpaidLeaveDeduction ?? 0);
      const overtime = approvedOvertime.filter(request => request.employeeId === employeeId && (!joined || request.date >= joined) && request.date <= through);
      const overtimeHours = overtime.reduce((sum, request) => sum + request.actual, 0);
      const rate = employeeOvertimeRate(employee, data.employeeClassTypes);
      const overtimePay = overtime.reduce<number | null>((total, request) => {
        const amount = request.actual === 0 ? 0 : employeeOvertimeAmount(request.actual, rate);
        return total === null || amount === null ? null : total + amount;
      }, 0);
      const allowance = formula.allowance ? pay.allowance : 0;
      const oneTimeAllowance = formula.allowance ? pay.oneTimeAllowance : 0;
      const bonus = bonuses.get(employeeId) ?? 0;
      const actualPay = Math.round(salary * employmentFraction);
      const recurringPay = salary + allowance - oneTimeAllowance;
      const grossPay = overtimePay === null ? null : actualPay + allowance + overtimePay + bonus;
      const taxAdjustment = formula.tax ? payrollTaxAdjustmentForPeriod(data.payrollTaxAdjustments, employeeId, from, to) : undefined;
      const isFinalPay = Boolean(employee.employmentEndedOn && employee.employmentEndedOn >= from && employee.employmentEndedOn <= to);
      const notice = employee.payrollResignationNotice;
      const noticeApplies = isPayrollResignationNotice(notice) && notice.submittedOn <= to;
      const noticeEnd = noticeApplies ? employee.employmentEndedOn ?? notice.expectedEnd : undefined;
      const shouldSettleTax = formula.tax && !taxAdjustment && (isFinalPay || noticeApplies);
      const taxSettlement = shouldSettleTax
        ? payrollTaxSettlement(data.payrollGroups, employeeId, group.period, from, joined) : undefined;
      let taxNoticeProjection: PayrollTaxNoticeProjection | null | undefined;
      if (shouldSettleTax && noticeEnd && !isFinalPay) {
        taxNoticeProjection = null;
        const remaining = noticePeriods.filter(period => period.period > group.period && period.from > to
          && period.from <= noticeEnd && policy && period.period <= policy.lastPeriod);
        if (to < noticeEnd && remaining.length && remaining[remaining.length - 1].to >= noticeEnd) {
          const plannedEmployee = { ...employee, employmentEndedOn: noticeEnd };
          taxNoticeProjection = { employmentEnd: noticeEnd, remainingPeriods: remaining.length + 1,
            futureEarnings: 0, futureSsb: 0, futureInsuranceRelief: 0 };
          for (const range of remaining) {
            const fraction = payrollEmploymentFraction(plannedEmployee, data.attendanceShifts, holidays, range.from, range.to);
            const futurePay = formula.allowance ? employeePayrollBreakdown(plannedEmployee, data.payrollAllowanceTypes, [], {
              ...range, adjustments: data.payrollAdjustments, employmentFraction: fraction,
              attendanceDays: payrollWorkingDays(plannedEmployee, data.attendanceShifts, holidays, range.from, range.to),
            }).allowance : 0;
            const futureBonus = formula.bonus ? payrollProcessBonuses([plannedEmployee], range.period, data.payrollBonusSetup,
              data.payrollBonuses).find(record => record.employeeId === employeeId)?.amount ?? 0 : 0;
            taxNoticeProjection.futureEarnings += Math.round(salary * fraction) + futurePay + futureBonus;
            taxNoticeProjection.futureSsb += employeeSsb;
            taxNoticeProjection.futureInsuranceRelief += insuranceForMonth(range.period).insuranceRelief;
          }
        }
      }
      const incomeTax = !formula.tax ? 0 : taxAdjustment ? taxAdjustment.amount
        : shouldSettleTax ? grossPay !== null && taxSettlement && taxNoticeProjection !== null
          ? (taxNoticeProjection
            ? calculateMyanmarNoticePayTax(grossPay, taxSettlement, taxNoticeProjection, employeeSsb, insuranceRelief, taxRateBands)
            : calculateMyanmarFinalPayTax(grossPay, taxSettlement, employeeSsb, insuranceRelief, taxRateBands)).monthlyTax : null
        : overtimePay !== null && policy && isCalendarDate(joined) && joined <= `${policy.firstPeriod}-01`
        ? estimateMyanmarMonthlyIncomeTax(recurringPay, group.period, overtimePay + oneTimeAllowance + bonus, employeeSsb, taxRateBands, insuranceRelief) : null;
      const netPay = grossPay === null || incomeTax === null ? null : grossPay - deduction - insurance - incomeTax - employeeSsb;
      rows.push({
        employeeId, staffNo: staffNo || employeeId, name, department, role, grade, salary, actualPay, currency: 'MMK', payType: group.payType, ...ssb,
        ssbNumber: typeof employee.ssbNumber === 'string' ? employee.ssbNumber.trim() || undefined : undefined,
        ...(group.source === 'payroll-process' ? { workingDays: payrollWorkingDays(employee, data.attendanceShifts, holidays, from, to) } : {}),
        allowance, allowanceItems, oneTimeAllowance, bonus, deductionItems, ...activity, deduction, lateDeduction, unpaidLeaveDeduction,
        overtimeHours, overtimePay, grossPay, incomeTax, netPay, taxAdjusted: Boolean(taxAdjustment), insurance, insuranceItems, insuranceRelief,
        taxSettlement, taxNoticeProjection,
      });
    }
    return { ...group, employeeIds, status: 'Generated', generatedAt: new Date().toISOString(), rows, deductionRates, taxRateBands };
  }
  function updateUserOverride(id: string, patch: UserAccountOverride, event: SystemAdminEventKind) {
    const now = new Date().toISOString();
    updateWithAdminEvent(event, current => {
      const existing = current.userAccountOverrides[id];
      const dates = id === WORKSPACE_ADMIN_ID ? {} : {
        updatedAt: now, ...(patch.credential && !existing?.createdAt ? { createdAt: now } : {}),
      };
      return {
        ...current,
        userAccountOverrides: {
          ...current.userAccountOverrides,
          [id]: { ...existing, ...patch, ...dates },
        },
      };
    }, { targetId: id });
  }
  function savePayrollType(catalog: PayrollCatalog, name: string, id?: string, options?: PayrollTypeOptions) {
    if (!canManageWorkspace()) return workspacePermissionError;
    const { title, article } = payrollCatalogs[catalog];
    const types = latest.current[catalog];
    const type = prepareCatalogType(types, name, `${title} type`, article, id);
    if (typeof type === 'string') return type;
    const previous = types.find(item => item.id === id);
    if (previous?.builtIn) return `A built-in ${title.toLowerCase()} type cannot be changed.`;
    const code = options?.code?.normalize('NFC').trim() || previous?.code || type.name.replace(/\s+/g, '-').toUpperCase().slice(0, 40);
    if (code.length > 40) return 'Use 40 characters or fewer for the type code.';
    if (types.some(item => item.id !== id && (item.code ?? item.id).normalize('NFC').trim().toLowerCase() === code.toLowerCase())) {
      return 'This type code is already in use.';
    }
    const allowanceAmount = options?.allowanceAmount ?? previous?.allowanceAmount;
    const payMethod = options?.payMethod ?? previous?.payMethod ?? 'Fixed Amount';
    if (catalog === 'payrollAllowanceTypes' && ((allowanceAmount !== undefined && !isPayAmount(allowanceAmount))
      || !payrollAllowancePayMethods.includes(payMethod))) return 'Enter a valid allowance amount and pay method.';
    const saved = { ...previous, ...type, code, ...(catalog === 'payrollAllowanceTypes' ? {
      allowanceAmount, payMethod, includeInPayroll: options?.includeInPayroll ?? previous?.includeInPayroll ?? true,
    } : {}), ...stampEmployeeRecordDates(previous) };
    update(current => ({ ...current, [catalog]: upsertCatalogType(current[catalog], saved, id) }));
    return null;
  }
  function removePayrollType(catalog: PayrollCatalog, id: string) {
    if (!canManageWorkspace()) return workspacePermissionError;
    const { title, assignmentField } = payrollCatalogs[catalog];
    const type = latest.current[catalog].find(item => item.id === id);
    if (!type) return `${title} type could not be found.`;
    if (type.builtIn) return `A built-in ${title.toLowerCase()} type cannot be removed.`;
    if (latest.current.employees.some(employee => employee[assignmentField]?.some(assignment => assignment.typeId === id))) {
      return `Remove this ${title.toLowerCase()} from employee profiles before deleting its type.`;
    }
    if (latest.current.payrollAdjustments.some(entry => entry.typeId === id && entry.kind === title.toLowerCase())) {
      return `Remove its payroll entries before deleting this ${title.toLowerCase()} type.`;
    }
    if (catalog === 'payrollAllowanceTypes' && staffOperationsUseCode(latest.current.staffOperations, 'payroll-allowance', id)) {
      return 'Remove this allowance type from staff welfare records before deleting it.';
    }
    update(current => ({ ...current, [catalog]: current[catalog].filter(type => type.id !== id) }));
    return null;
  }
  function changeEmployeePayrollAssignment(employeeId: string, kind: PayrollAdjustmentKind, draft: EmployeePayrollAssignment | null, previousTypeId?: string) {
    const data = latest.current;
    const employee = data.employees.find(item => item.id === employeeId);
    if (!employee) return 'Employee could not be found.';
    if ((!canChangeEmployee(employeeId, 'employees') && !canChangeEmployee(employeeId, 'payroll'))
      || currentDataAccessPolicy()?.showSalary === false || isPayrollEmployeeRestrictedForSave(employee)) return staffPermissionError;
    const field = kind === 'allowance' ? 'allowanceAssignments' : 'deductionAssignments';
    const assignments = employee[field] ?? [];
    const previous = assignments.find(item => item.typeId === previousTypeId);
    if (previousTypeId !== undefined && !previous) return 'Payroll assignment could not be found.';
    const saved = draft ? { ...draft, ...stampEmployeeRecordDates(previous) } : null;
    const next = saved
      ? previous ? assignments.map(item => item === previous ? saved : item) : [saved, ...assignments]
      : assignments.filter(item => item !== previous);
    const error = validatePayrollAssignments({ [field]: next }, data);
    if (error) return error;
    update(current => ({ ...current, employees: current.employees.map(item => item.id === employeeId ? { ...item, [field]: next } : item) }));
    return null;
  }
  function saveEmployeeOption(catalog: Exclude<EmployeeCatalog, 'employeeClassTypes'>, name: string, id?: string, code?: string) {
    if (!canManageWorkspace()) return workspacePermissionError;
    const options = latest.current[catalog];
    const option = prepareCatalogType(options, name, employeeCatalogs[catalog].title, 'A', id);
    if (typeof option === 'string') return option;
    const existing = options.find(item => item.id === id);
    const savedCode = code?.normalize('NFC').trim() ?? existing?.code;
    if (code !== undefined && (!savedCode || savedCode.length > 40)) return 'Enter a code with up to 40 characters.';
    if (code !== undefined && savedCode && options.some(item =>
      item.id !== id && item.code && employeeCodeKey(item.code) === employeeCodeKey(savedCode))) {
      return 'This code is already in use.';
    }
    const next = { ...option, code: savedCode, ...stampEmployeeRecordDates(existing) };
    update(current => ({ ...current, [catalog]: upsertCatalogType(current[catalog], next, id) }));
    return null;
  }
  function removeEmployeeOption(catalog: EmployeeCatalog, id: string) {
    if (!canManageWorkspace()) return workspacePermissionError;
    const { title, field } = employeeCatalogs[catalog];
    if (!latest.current[catalog].some(option => option.id === id)) return `${title} could not be found.`;
    if (latest.current.employees.some(employee => employee[field] === id)) {
      return `Remove this ${title.toLowerCase()} from employee profiles before deleting it.`;
    }
    if (catalog === 'employeeClassTypes' && latest.current.approverGroups.some(group => group.classType === id)) {
      return 'Remove this class type from approver groups before deleting it.';
    }
    update(current => ({ ...current, [catalog]: current[catalog].filter(option => option.id !== id) }));
    return null;
  }
  function isPositionAssigned(position: { id: string; name: string }) {
    return latest.current.employees.some(employee => employee.positionCodeId === position.id
      || employeeCodeKey(employee.role) === employeeCodeKey(position.name));
  }
  const access = sessionAccess(data, sessionId);
  const { user, role, isRoot } = access;
  const staffScope = workspaceStaffScope(data, access);
  const { scopedEmployees, scopedDepartments, organization } = staffScope;
  const groupIds = new Set(organization.map(department => department.parentId ?? primaryCompanyId));
  const selectedGroupIds = new Set(user?.scope.mode === 'selected' ? user.scope.groups : []);
  for (const group of data.organizationGroups) {
    if (selectedGroupIds.has(group.id) || (group.kind === 'branch' && selectedGroupIds.has(group.parentId))) groupIds.add(group.id);
  }
  for (const group of data.organizationGroups) if (group.kind === 'branch' && groupIds.has(group.id)) groupIds.add(group.parentId);
  const scopedIds = new Set(scopedEmployees.map(employee => employee.id));
  const departmentNames = organization.map(department => department.name);
  const actor = workflowActor(access, staffScope);
  const recruitmentAccess = actor && (isRoot || canViewModule(role, 'recruitment'));
  const performanceAccess = actor && (isRoot || canViewModule(role, 'performance'));
  const recruitmentDirectory = recruitmentAccess ? recruitmentDirectoryFor(data, actor) : [];
  const canViewStaffSalary = user?.dataAccessPolicy.showSalary === true;
  const canViewSsbRates = canAccessWorkspacePath('payroll/ssb-rates', role, isRoot, user?.employeeId);
  const canViewTaxRates = canAccessWorkspacePath('payroll/tax-rates', role, isRoot, user?.employeeId);
  const payrollRestrictedPositions = user?.dataAccessPolicy.restrictedPayrollPositions ?? [];
  const isPayrollEmployeeRestricted = (employee: Employee) => isPayrollPositionRestricted(employee, data.employeeCodeRecords.position, payrollRestrictedPositions);
  const payrollScopedIds = payrollRestrictedPositions.length
    ? new Set(scopedEmployees.filter(employee => !isPayrollEmployeeRestricted(employee)).map(employee => employee.id)) : scopedIds;
  const visiblePerformance = performanceAccess ? scopePerformanceData(data.performance, actor) : emptyPerformanceData;
  function scopedRecords<T extends { employeeId: string }>(records: T[]) {
    return isRoot ? records : records.filter(record => scopedIds.has(record.employeeId));
  }
  const leaves = scopedRecords(data.leaves);
  const { userAccountOverrides: _privateAccountOverrides, ...publicData } = data;
  const employeeId = user?.employeeId;
  function readPayrollReportGroups(path: string): readonly PayrollGroup[] {
    if (!canViewStaffSalary || !isPayrollReportPath(path) || !canAccessWorkspacePath(path, role, isRoot, employeeId)) return [];
    return data.payrollGroups.flatMap(group => {
      if (group.status === 'Draft' || (group.status === 'Generated' && !isRoot && (!role?.administrator || group.ownerId !== user?.id))) return [];
      const rows = isRoot ? group.rows : group.rows.filter(row => payrollScopedIds.has(row.employeeId) && scopedDepartments.has(row.department)
        && !isPayrollPositionRestricted(row, data.employeeCodeRecords.position, payrollRestrictedPositions));
      return rows.length ? [{ ...group, rows, employeeIds: rows.map(row => row.employeeId),
        departments: [...new Set(rows.map(row => row.department))], approverId: undefined }] : [];
    });
  }
  const employeePayslips = employeeId ? data.payrollGroups.flatMap(group => {
    if (group.status !== 'Published') return [];
    const row = group.rows.find(item => item.employeeId === employeeId);
    return row ? [{ groupId: group.id, groupName: group.name, period: group.period, ...payrollGroupDateRange(group),
      publishedAt: group.publishedAt, row, taxRateBands: group.taxRateBands }] : [];
  }) : [];

  const store: Store = {
    ...publicData,
    recruitment: recruitmentAccess ? scopeRecruitmentData(data.recruitment, { ...actor, directory: recruitmentDirectory }) : emptyRecruitmentData,
    performance: canViewStaffSalary ? visiblePerformance : { ...visiblePerformance, appraisals: visiblePerformance.appraisals.map(appraisal => ({
      ...appraisal,
      baseSalary: null,
      compensation: undefined,
      activity: appraisal.activity.map(event => /compensation|ceo sign-off/i.test(event.title) ? { ...event, notes: '' } : event),
    })) },
    recruitmentDirectory,
    recruitmentManagedDepartments: recruitmentAccess ? actor.managedDepartments ?? [] : [],
    canRunPerformanceCycle: canRunPerformanceCycle(access),
    applicationSettings: isRoot ? data.applicationSettings : [],
    systemAdminEvents: isRoot ? data.systemAdminEvents : [],
    systemAdminStorageIssue: isRoot && storageUnavailable,
    organization,
    organizationGroups: isRoot || user?.scope.mode === 'all' ? data.organizationGroups : data.organizationGroups.filter(group => groupIds.has(group.id)),
    organizationCurrencies: isRoot || canViewModule(role, 'organization') || canViewSsbRates || canViewTaxRates ? data.organizationCurrencies : [],
    ssbRates: canViewSsbRates ? data.ssbRates : [],
    taxRates: canViewTaxRates ? data.taxRates : [],
    payrollInsuranceTypes: canAccessWorkspacePath('payroll/insurance-types', role, isRoot, user?.employeeId) ? data.payrollInsuranceTypes : [],
    payrollInsuranceDeductions: canViewStaffSalary && (isRoot || role?.administrator)
      ? scopedRecords(data.payrollInsuranceDeductions).filter(entry => payrollScopedIds.has(entry.employeeId)) : [],
    organizationExchangeRates: isRoot || canViewModule(role, 'organization') ? data.organizationExchangeRates : [],
    organizationYearEndReviews: isRoot || canViewModule(role, 'organization') ? data.organizationYearEndReviews : [],
    departments: departmentNames,
    departmentDescriptions: Object.fromEntries(organization.map(department => [department.name, department.description])),
    employees: scopedEmployees.map(employee => employee.checkIn === '—' && leaves.some(leave => leave.employeeId === employee.id && leave.status === 'Approved' && leave.from <= DEMO_DATE && leave.to >= DEMO_DATE) ? { ...employee, status: 'On leave' as const } : employee),
    employeeProfileChanges: data.employeeProfileChanges.filter(request => request.employeeId === user?.employeeId
      || (canAccessWorkspacePath(employeeProfileChangesPath, role, isRoot, user?.employeeId) && scopedIds.has(request.employeeId))),
    leaves,
    leaveHandoverAssignments: user?.employeeId ? data.leaves.filter(request => request.handoverId === user.employeeId && request.status !== 'Rejected')
      .map(({ id, employeeId, from, to, period, status, handoverRemark }) => ({ id, employeeId, from, to, period, status, handoverRemark,
        employeeName: data.employees.find(employee => employee.id === employeeId)?.name ?? employeeId,
      })) : [],
    leaveHandoverDirectory: canAccessWorkspacePath('leave', role, isRoot, user?.employeeId)
      ? data.employees.map(({ id, staffNo, name, email, employmentEndedOn }) => ({ id, staffNo, name, email, isActive: !employmentEndedOn })) : [],
    overtime: scopedRecords(data.overtime),
    overtimePlans: scopedRecords(data.overtimePlans),
    overtimePlanningEmployeeIds: overtimePlanningEmployees(data, access, scopedEmployees).map(employee => employee.id),
    overtimeWeekRuns: canAccessWorkspacePath('overtime/weekly-process', role, isRoot, user?.employeeId)
      ? data.overtimeWeekRuns.filter(run => run.ownerId === (isRoot ? WORKSPACE_ADMIN_ID : user?.id))
        .map(run => ({ ...run, rows: scopedRecords(run.rows) })) : [],
    employeePayslips,
    readPayrollReportGroups,
    payrollAdjustments: canViewStaffSalary && (isRoot || role?.administrator && canViewModule(role, 'payroll'))
      ? scopedRecords(data.payrollAdjustments).filter(entry => payrollScopedIds.has(entry.employeeId)) : [],
    payrollBonuses: canViewStaffSalary && (isRoot || role?.administrator && canViewModule(role, 'payroll'))
      ? scopedRecords(data.payrollBonuses).filter(entry => payrollScopedIds.has(entry.employeeId)) : [],
    payrollBonusSetup: isRoot || role?.administrator && canViewModule(role, 'payroll') ? data.payrollBonusSetup : {},
    payrollTaxAdjustments: canViewStaffSalary && (isRoot || role?.administrator && canViewModule(role, 'payroll'))
      ? scopedRecords(data.payrollTaxAdjustments).filter(entry => payrollScopedIds.has(entry.employeeId)) : [],
    payrollGroups: isRoot ? data.payrollGroups : role?.administrator && canViewModule(role, 'payroll')
      ? data.payrollGroups.filter(group => group.ownerId === user?.id).map(group => {
        const employeeIds = group.employeeIds.filter(id => (group.status === 'Draft' ? payrollScopedIds : scopedIds).has(id));
        const departments = group.departments?.filter(department => departmentNames.includes(department));
        const approverId = group.approverId && scopedIds.has(group.approverId) ? group.approverId : undefined;
        return group.status !== 'Draft'
          ? { ...group, employeeIds, departments, approverId, rows: scopedRecords(group.rows) }
          : { ...group, employeeIds, departments, approverId };
      }) : [],
    attendanceRequests: scopedRecords(data.attendanceRequests),
    attendanceDayEndRecords: scopedRecords(data.attendanceDayEndRecords),
    attendanceSetup: isRoot ? data.attendanceSetup : {
      ...emptyAttendanceSetup,
      leaveEntitlements: canViewModule(role, 'leave') ? scopedRecords(data.attendanceSetup.leaveEntitlements) : [],
    },
    staffMovements: scopedRecords(data.staffMovements),
    medicalCheckups: scopedRecords(data.medicalCheckups),
    trainingRecords: scopedRecords(data.trainingRecords),
    staffOperations: isRoot ? data.staffOperations : data.staffOperations.filter(record => record.employeeId === null
      ? role?.administrator && canViewModule(role, 'employees') : scopedIds.has(record.employeeId)),
    contractAlerts: scopedRecords(data.contractAlerts),
    approverGroups: isRoot ? data.approverGroups : data.approverGroups.flatMap(group => {
      const departments = group.departments.filter(department => scopedDepartments.has(department));
      const approverIds = group.approverIds.filter(id => scopedIds.has(id));
      return departments.length && approverIds.length ? [{ ...group, departments, approverIds }] : [];
    }),
    currentUser: user,
    currentRole: role,
    isWorkspaceAdmin: isRoot,
    canManageUsers: Boolean(role?.administrator),
    canViewStaffSalary,
    canApproveRequests: user?.dataAccessPolicy.authorizedApprove === true,
    payrollRestrictedPositions,
    isPayrollEmployeeRestricted,
    accessRoles: role?.administrator ? data.accessRoles : data.accessRoles.filter(item => user?.roleIds.includes(item.id)),
    userAccounts: isRoot ? access.accounts : role?.administrator
      ? access.accounts.filter(account => account.id === user?.id || (account.employeeId && scopedIds.has(account.employeeId)))
      : user ? [user] : [],
    canEditUserAccount: id => canEditOtherAccount(data, access, id),
    creatableUserEmployees: isRoot ? data.employees.filter(employee => canCreateLinkedUser(employee, data.userAccountOverrides)) : [],
    canRemoveUserAccount: id => isRoot && id !== WORKSPACE_ADMIN_ID && access.accounts.some(account => account.id === id),
    async createUserAccount(draft) {
      if (!canManageWorkspace()) return workspacePermissionError;
      if (draft.password.length < 8 || draft.password.length > 128) return 'Use 8 to 128 characters for the new password.';
      const employeeId = draft.employeeId || undefined;
      const id = employeeId ?? `USER-${crypto.randomUUID()}`;
      function prepare(data: Data) {
        const employee = data.employees.find(person => person.id === employeeId);
        if (employeeId && (!employee || !canCreateLinkedUser(employee, data.userAccountOverrides))) {
          return 'Choose a staff member who does not already have an active account.';
        }
        const accounts = resolveUserAccounts(data.employees, data.settings, data.userAccountOverrides, data.accessRoles);
        const details = validateUserDetails(draft, { id, employeeId }, accounts);
        if (typeof details === 'string') return details;
        if (!employee && (!details.nrcNumber || !details.designation || !details.phone)) {
          return 'Enter a national ID, designation and phone number.';
        }
        return details;
      }
      const prepared = prepare(latest.current);
      if (typeof prepared === 'string') return prepared;
      try {
        const credential = await createPasswordCredential(draft.password);
        if (!canManageWorkspace()) return workspacePermissionError;
        const currentDetails = prepare(latest.current);
        if (typeof currentDetails === 'string') return currentDetails;
        const now = new Date().toISOString();
        updateWithAdminEvent('user-created', current => {
          const existing = current.userAccountOverrides[id];
          const inherited = employeeId && !existing?.removed ? existing : undefined;
          const account: UserAccountOverride = {
            ...inherited, ...currentDetails, credential, createdAt: now,
            ...(employeeId ? {} : { standalone: true, roleIds: [] }),
          };
          return { ...current, userAccountOverrides: { ...current.userAccountOverrides, [id]: account } };
        }, { targetId: id });
      } catch { return 'Creating an account requires a browser with secure cryptography support.'; }
      return null;
    },
    removeUserAccounts(ids) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const current = latest.current;
      const selected = [...new Set(ids)];
      if (!selected.length || selected.some(id => id === WORKSPACE_ADMIN_ID || !isStoredUserAvailable(id, current.employees, current.userAccountOverrides))) {
        return 'Choose existing user accounts other than the built-in administrator.';
      }
      updateWithAdminEvent('user-removed', data => {
        const userAccountOverrides = { ...data.userAccountOverrides };
        for (const id of selected) {
          if (userAccountOverrides[id]?.standalone) delete userAccountOverrides[id];
          else userAccountOverrides[id] = { removed: true };
        }
        return { ...data, userAccountOverrides };
      }, { targetId: selected.length === 1 ? selected[0] : undefined });
      return null;
    },
    dispatchRecruitment(action) {
      const current = latest.current;
      const access = sessionAccess(current, latestSession.current);
      if (!access.isRoot && !canAccessModule(access.role, 'recruitment')) return 'You do not have access to Recruitment.';
      const actor = workflowActor(access, workspaceStaffScope(current, access));
      if (!actor) return 'Sign in to continue.';
      const next = applyRecruitmentAction(current.recruitment, action, { ...actor, directory: recruitmentDirectoryFor(current, actor) });
      if (typeof next === 'string') return next;
      update(data => ({ ...data, recruitment: next }));
      return null;
    },
    dispatchPerformance(action) {
      const current = latest.current;
      const access = sessionAccess(current, latestSession.current);
      if (!access.isRoot && !canAccessModule(access.role, 'performance')) return 'You do not have access to Performance Management.';
      if (action.type === 'create-appraisals' && !canRunPerformanceCycle(access)) return 'You do not have permission to run a performance cycle.';
      if (access.user?.dataAccessPolicy.showSalary === false
        && ['propose-compensation', 'decide-compensation', 'decide-ceo'].includes(action.type)) {
        return 'Salary access is required to review compensation.';
      }
      const actor = workflowActor(access, workspaceStaffScope(current, access));
      if (!actor) return 'Sign in to continue.';
      const next = applyPerformanceAction(current.performance, action, actor);
      if (typeof next === 'string') return next;
      if (action.type === 'create-appraisals') {
        return commitWorkspaceChange({ ...current, performance: next }, 'The appraisals could not be saved. Check available browser storage.');
      }
      update(data => ({ ...data, performance: next }));
      return null;
    },
    async signIn(username, password) {
      if (latestSession.current !== null) return 'Sign out before switching accounts.';
      const normalized = username.normalize('NFC').trim().toLowerCase();
      const { settings, employees, userAccountOverrides, accessRoles } = latest.current;
      const account = resolveUserAccounts(employees, settings, userAccountOverrides, accessRoles)
        .find(candidate => candidate.username.toLowerCase() === normalized);
      const credential = account ? userAccountOverrides[account.id]?.credential : undefined;
      try {
        if (password.length > 128 || !account || !await verifyUserPassword(account.id, password, credential)) {
          updateWithAdminEvent('sign-in-rejected', undefined, { actorId: undefined });
          return 'Enter a valid username and password.';
        }
      } catch {
        updateWithAdminEvent('sign-in-rejected', undefined, { actorId: undefined });
        return 'Password verification is unavailable in this browser.';
      }
      const refreshed = sessionAccess(latest.current, account.id).user;
      if (latestSession.current !== null || refreshed?.username.toLowerCase() !== normalized
        || latest.current.userAccountOverrides[account.id]?.credential !== credential) {
        return 'The account changed. Sign in again.';
      }
      switchSession(account.id);
      updateWithAdminEvent('sign-in', undefined, { channel: window.matchMedia('(max-width: 767px)').matches ? 'mobile' : 'desktop' });
      return null;
    },
    signOut() {
      if (latestSession.current) updateWithAdminEvent('sign-out');
      switchSession(null);
    },
    saveAccessRole(draft, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      if (id === ADMINISTRATOR_ROLE_ID) return 'The Administrator role is built in.';
      const name = id === EMPLOYEE_ROLE_ID ? 'Employee' : draft.name;
      const roles = latest.current.accessRoles;
      const existing = roles.find(role => role.id === id);
      const item = prepareCatalogType(roles, name, 'Role', 'A', id);
      if (typeof item === 'string') return item;
      if (item.name.length > 100) return 'Use 100 characters or fewer for the role name.';
      const modules = normalizeRoleModules(draft.modules);
      const now = new Date().toISOString();
      const next: AccessRole = {
        ...item, modules, administrator: id !== EMPLOYEE_ROLE_ID && draft.administrator === true,
        programPermissions: draft.programPermissions === undefined ? existing?.programPermissions : normalizeProgramPermissions(draft.programPermissions),
        createdAt: existing ? existing.createdAt : now,
        updatedAt: existing ? now : undefined,
      };
      updateWithAdminEvent('role-saved', current => ({ ...current, accessRoles: upsertCatalogType(current.accessRoles, next, id) }), { targetId: next.id });
      return null;
    },
    removeAccessRole(id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      if (id === EMPLOYEE_ROLE_ID || id === ADMINISTRATOR_ROLE_ID) return 'Built-in roles are required.';
      const { accessRoles, userAccountOverrides } = latest.current;
      if (!accessRoles.some(role => role.id === id)) return 'Role could not be found.';
      if (Object.values(userAccountOverrides).some(account => (account.roleIds ?? [account.roleId]).includes(id))) {
        return 'Reassign the accounts using this role before removing it.';
      }
      updateWithAdminEvent('role-removed', current => ({ ...current, accessRoles: current.accessRoles.filter(role => role.id !== id) }), { targetId: id });
      return null;
    },
    saveUserAccess(accountId, roleId, scope) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const data = latest.current;
      const account = sessionAccess(data, accountId).user;
      if (!account || account.builtIn) return 'Select an existing user account.';
      if (!data.accessRoles.some(role => role.id === roleId)) return 'Select an existing role.';
      const roleIds = [roleId, ...account.roleIds.filter(id => id !== account.roleId && id !== roleId)];
      const role = effectiveUserRole({ roleIds }, data.accessRoles);
      const prepared = role.administrator ? prepareUserScope(data, scope) : account.scope;
      if (typeof prepared === 'string') return prepared;
      updateUserOverride(accountId, { roleId, roleIds, scope: prepared, scopeAssigned: true }, 'user-access-saved');
      return null;
    },
    saveUserRoles(accountId, roleIds) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const data = latest.current;
      const account = sessionAccess(data, accountId).user;
      if (!account || account.builtIn) return 'Select an existing user account.';
      if (roleIds.some(id => !data.accessRoles.some(role => role.id === id))) return 'Select existing roles.';
      const memberships = [...new Set(roleIds)];
      updateUserOverride(accountId, { roleId: memberships[0], roleIds: memberships, scope: account.scope, scopeAssigned: true }, 'user-access-saved');
      return null;
    },
    saveUserScope(accountId, scope, policy) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const data = latest.current;
      const { user } = sessionAccess(data, accountId);
      if (!user || user.builtIn) return 'Select an existing user account.';
      const prepared = prepareUserScope(data, scope);
      if (typeof prepared === 'string') return prepared;
      const dataAccessPolicy = policy === undefined ? user.dataAccessPolicy : normalizeUserDataAccessPolicy(policy);
      if (!dataAccessPolicy) return 'Set valid data access options.';
      const positions = new Set(payrollRestrictionPositionOptions(data.employees, data.employeeCodeRecords.position,
        user.dataAccessPolicy.restrictedPayrollPositions).map(option => option.value));
      if (dataAccessPolicy.restrictedPayrollPositions.some(id => !positions.has(id))) return 'Select payroll restrictions from the current positions.';
      updateUserOverride(accountId, { scope: prepared, scopeAssigned: true, dataAccessPolicy }, 'user-access-saved');
      return null;
    },
    saveUserDetails(accountId, draft) {
      const access = sessionAccess(latest.current, latestSession.current);
      if (access.user?.id !== accountId && !canEditOtherAccount(latest.current, access, accountId)) return accountPermissionError;
      const account = access.accounts.find(candidate => candidate.id === accountId);
      if (!account) return 'User account could not be found.';
      const prepared = validateUserDetails(draft, account, access.accounts);
      if (typeof prepared === 'string') return prepared;
      if (accountId === WORKSPACE_ADMIN_ID) {
        const { name, email, ...details } = prepared;
        updateWithAdminEvent('user-details-saved', current => ({
          ...current,
          settings: { ...current.settings, adminName: name, adminEmail: email },
          userAccountOverrides: {
            ...current.userAccountOverrides,
            [accountId]: { ...current.userAccountOverrides[accountId], ...details },
          },
        }), { targetId: accountId });
      } else {
        updateUserOverride(accountId, prepared, 'user-details-saved');
      }
      return null;
    },
    async changeUserPassword(accountId, password, currentPassword = '') {
      const actorId = latestSession.current;
      const access = sessionAccess(latest.current, actorId);
      const isOwn = access.user?.id === accountId;
      if (!isOwn && !canEditOtherAccount(latest.current, access, accountId)) return accountPermissionError;
      if (password.length < 8 || password.length > 128) return 'Use 8 to 128 characters for the new password.';
      const existing = latest.current.userAccountOverrides[accountId]?.credential;
      try {
        if (isOwn && (existing || accountId === WORKSPACE_ADMIN_ID)
          && (currentPassword.length > 128 || !await verifyUserPassword(accountId, currentPassword, existing))) {
          return 'The current password is incorrect.';
        }
        const credential = await createPasswordCredential(password);
        const refreshed = sessionAccess(latest.current, latestSession.current);
        if (latestSession.current !== actorId || latest.current.userAccountOverrides[accountId]?.credential !== existing
          || (refreshed.user?.id !== accountId && !canEditOtherAccount(latest.current, refreshed, accountId))) {
          return 'The account changed. Try the password change again.';
        }
        updateUserOverride(accountId, { credential }, 'password-changed');
      } catch { return 'Password changes require a browser with secure cryptography support.'; }
      return null;
    },
    toast,
    prepareWorkspaceBackup() {
      if (!canManageWorkspace()) return null;
      const createdAt = new Date().toISOString();
      const { userAccountOverrides, ...workspace } = latest.current;
      const accountDetails = Object.fromEntries(Object.entries(userAccountOverrides).map(([id, { credential: _credential, ...details }]) => [id, details]));
      const json = JSON.stringify({
        version: 1, application: 'People HR', createdAt,
        workspace: { ...workspace, userAccountOverrides: accountDetails },
      }, null, 2);
      updateWithAdminEvent('backup-prepared');
      return { json, date: createdAt.slice(0, 10) };
    },
    saveOrganizationUnit(draft, target) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const current = latest.current;
      const destination = target.current || target.parent ? target : { ...target, parentId: target.parentId ?? primaryCompanyId };
      if (destination.parentId && !current.organizationGroups.some(group => group.id === destination.parentId)) return 'Choose an existing company or branch.';
      const prepared = saveOrganizationUnitRecord(current.organization, draft, destination);
      if (typeof prepared === 'string') return prepared;
      const name = prepared.path.section ?? prepared.path.team ?? prepared.path.department;
      if (prepared.path.team && [unassignedTeam, unassignedSection].some(value => value.toLowerCase() === name.toLowerCase())) {
        return 'Choose a code other than the reserved unassigned levels.';
      }
      return commitOrganizationChange({
        ...(target.current ? renameOrganizationReferences(current, target.current, name) : current),
        organization: prepared.organization,
      });
    },
    saveOrganizationGroup(draft, id) {
      if (!canManageWorkspace()) return { error: workspacePermissionError };
      const current = latest.current;
      const existing = current.organizationGroups.find(group => group.id === id);
      if (id && !existing) return { error: 'This organization entry could not be found.' };
      if (existing && (existing.kind !== draft.kind || (existing.kind === 'branch' && draft.kind === 'branch' && existing.parentId !== draft.parentId))) {
        return { error: 'Keep the existing organization level and parent when editing.' };
      }
      const prepared = prepareOrganizationGroup(draft);
      if (typeof prepared === 'string') return { error: prepared };
      if (prepared.kind === 'branch' && !current.organizationGroups.some(group => group.kind === 'company' && group.id === prepared.parentId)) {
        return { error: 'Choose an existing company for this branch.' };
      }
      const duplicate = current.organizationGroups.some(group => group.id !== id && group.name.toLowerCase() === prepared.name.toLowerCase()
        && (prepared.kind === 'company' ? group.kind === 'company' : group.kind === 'branch' && group.parentId === prepared.parentId));
      if (duplicate) return { error: `A ${prepared.kind} with this code already exists at this level.` };
      const saved: OrganizationGroup = { ...prepared, id: id ?? crypto.randomUUID() };
      const organizationGroups = existing ? current.organizationGroups.map(group => group.id === id ? saved : group)
        : [...current.organizationGroups, saved];
      const next = { ...current, organizationGroups };
      const error = commitOrganizationChange(saved.kind === 'company' && saved.id === primaryCompanyId
        ? withAdminEvent({ ...next, settings: { ...current.settings, company: saved.description, companyProfile: saved.profile } }, 'application-settings-saved')
        : next);
      return error ? { error } : { id: saved.id };
    },
    removeOrganizationGroup(id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const current = latest.current;
      if (id === primaryCompanyId) return 'This company is the workspace company.';
      if (!current.organizationGroups.some(group => group.id === id)) return 'This organization entry could not be found.';
      if (current.organizationGroups.some(group => group.kind === 'branch' && group.parentId === id)
        || current.organization.some(department => department.parentId === id)) return 'Remove the child organization units first.';
      if (Object.values(current.userAccountOverrides).some(override => override.scope?.mode === 'selected' && override.scope.groups?.includes(id))) {
        return 'Remove this organization from user data access before deleting it.';
      }
      return commitOrganizationChange({ ...current, organizationGroups: current.organizationGroups.filter(group => group.id !== id) });
    },
    removeOrganizationUnit(path) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const current = latest.current;
      if (!organizationUnitAt(current.organization, path)) return 'This organization unit could not be found.';
      const department = current.organization.find(item => item.name === path.department);
      const team = department?.teams?.find(item => item.name === path.team);
      if ((!path.team && department?.teams?.length) || (path.team && !path.section && team?.sections?.length)) {
        return 'Remove the child organization units first.';
      }
      if (current.employees.some(employee => containsOrganizationPath(path, employeeOrganizationPath(employee)))) {
        return 'This organization unit is in use by employee records.';
      }
      const usedByScope = Object.values(current.userAccountOverrides).some(override => {
        const scope = override.scope;
        if (scope?.mode !== 'selected') return false;
        return (!path.team && scope.departments.includes(path.department)) || [...scope.teams, ...(scope.sections ?? [])].some(key => {
          const grant = organizationPathFromGrant(key);
          return grant && containsOrganizationPath(path, grant);
        });
      });
      if (usedByScope) return 'Remove this organization unit from user data access before deleting it.';
      if (path.team && !path.section && current.recruitment.requisitions.some(record => record.department === path.department && record.team === path.team)) {
        return 'This team is in use by recruitment requisitions.';
      }
      if (!path.team && (current.approverGroups.some(group => group.departments.includes(path.department))
        || current.recruitment.requisitions.some(record => record.department === path.department)
        || current.payrollGroups.some(group => group.status === 'Draft' && group.departments?.includes(path.department)))) {
        return 'This department is in use by other workspace records.';
      }
      return commitOrganizationChange({ ...current, organization: replaceOrganizationUnit(current.organization, path) });
    },
    assignOrganizationEmployee(employeeId, path) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const employee = latest.current.employees.find(item => item.id === employeeId);
      if (!employee || employee.employmentEndedOn || employee.department !== path.department) {
        return 'Select an active employee in this department.';
      }
      if (!organizationUnitAt(latest.current.organization, path)) return 'Choose an existing organization unit.';
      update(current => ({ ...current, employees: current.employees.map(item => item.id === employeeId
        ? { ...item, organizationAssignment: { department: path.department, team: path.team, section: path.section } } : item) }));
      return null;
    },
    saveOrganizationCurrency(draft, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const { organizationCurrencies: currencies } = latest.current;
      const existing = currencies.find(currency => currency.id === id);
      if (id !== undefined && !existing) return 'Currency could not be found.';
      const prepared = prepareCurrency(draft, existing?.name);
      if (typeof prepared === 'string') return prepared;
      if (id === workspaceCurrencyId && prepared.code !== 'MMK') return 'Keep MMK as the workspace currency code.';
      if (currencies.some(currency => currency.code === prepared.code && currency.id !== id)) {
        return 'A currency with this code already exists.';
      }
      if (existing?.homeCurrency && !prepared.homeCurrency) return 'Select another home currency first.';
      const now = new Date().toISOString();
      const currency = { id: id ?? crypto.randomUUID(), ...prepared, createdAt: existing?.createdAt ?? now, updatedAt: existing ? now : undefined };
      update(current => ({
        ...current,
        organizationCurrencies: [
          ...current.organizationCurrencies.map(item => item.id === id ? currency
            : item.homeCurrency && currency.homeCurrency ? { ...item, homeCurrency: false, updatedAt: now } : item),
          ...(id === undefined ? [currency] : []),
        ],
      }));
      return null;
    },
    removeOrganizationCurrencies(ids) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const selected = new Set(ids);
      if (!selected.size) return 'Select at least one currency.';
      if (selected.has(workspaceCurrencyId)) return 'MMK is the workspace currency.';
      const { organizationCurrencies: currencies, organizationExchangeRates: rates } = latest.current;
      const removing = currencies.filter(currency => selected.has(currency.id));
      if (removing.length !== selected.size) return 'A selected currency could not be found.';
      if (removing.some(currency => currency.homeCurrency)) return 'Select another home currency first.';
      if (rates.some(rate => selected.has(rate.fromCurrencyId) || selected.has(rate.toCurrencyId))) {
        return 'Remove the exchange rates using this currency first.';
      }
      if (latest.current.ssbRates.some(rate => selected.has(rate.currencyId))) return 'Remove the SSB rate using this currency first.';
      if (latest.current.taxRates.some(rate => selected.has(rate.currencyId))) return 'Remove the tax rate using this currency first.';
      update(current => ({ ...current, organizationCurrencies: current.organizationCurrencies.filter(item => !selected.has(item.id)) }));
      return null;
    },
    saveOrganizationExchangeRates({ fromCurrencyId, year, rates: drafts }) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const { organizationCurrencies: currencies, organizationExchangeRates: rates } = latest.current;
      if (!Number.isInteger(year) || year < 1900 || year > 9999) return 'Choose a valid calendar year.';
      if (!currencies.some(currency => currency.id === fromCurrencyId)) return 'Choose a base currency from the currency register.';
      const matchesYear = (rate: Pick<OrganizationExchangeRate, 'fromCurrencyId' | 'date'>) =>
        rate.fromCurrencyId === fromCurrencyId && rate.date.startsWith(`${year}-`);
      const replacements: OrganizationExchangeRate[] = [];
      for (const draft of drafts) {
        const prepared = prepareExchangeRate(draft, currencies);
        if (typeof prepared === 'string') return prepared;
        if (!matchesYear(prepared)) return 'Every exchange rate must use the selected base currency and year.';
        if (replacements.some(rate => sameExchangeRateKey(rate, prepared))) return 'Enter one rate per currency and month.';
        const existing = rates.find(rate => sameExchangeRateKey(rate, prepared));
        replacements.push({ ...prepared, id: existing?.id ?? crypto.randomUUID() });
      }
      update(current => ({
        ...current,
        organizationExchangeRates: [...current.organizationExchangeRates.filter(rate => !matchesYear(rate)), ...replacements],
      }));
      return null;
    },
    processOrganizationYearEnd(period) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const { financialYear, organizationYearEndReviews: reviews } = latest.current;
      const existing = reviews.find(item => sameFinancialYear(item, period));
      if (!existing && (!financialYear || !sameFinancialYear(period, financialYear))) return 'Choose an available financial year.';
      if (existing?.processedAt) return 'This financial year is already processed.';
      const record = { ...existing, startDate: period.startDate, endDate: period.endDate, processedAt: new Date().toISOString() };
      update(current => ({ ...current, organizationYearEndReviews: [record, ...reviews.filter(item => !sameFinancialYear(item, period))] }));
      return null;
    },
    undoOrganizationYearEnd(period) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const existing = latest.current.organizationYearEndReviews.find(item => sameFinancialYear(item, period));
      if (!existing?.processedAt) return 'Choose a processed financial year.';
      update(current => ({ ...current, organizationYearEndReviews: current.organizationYearEndReviews.map(item => item === existing
        ? { ...item, processedAt: undefined } : item) }));
      return null;
    },
    moveEmployee(employeeId, destination) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const employee = latest.current.employees.find(person => person.id === employeeId);
      if (!employee) return 'Employee could not be found.';
      if (employee.employmentEndedOn) return 'This employee already has a recorded employment end date.';
      if (!latest.current.organization.some(d => d.name === destination)) return 'Select an existing department.';
      if (employee.department === destination) return 'Choose a different department.';
      const next = { ...employee, department: destination, organizationAssignment: { department: destination } };
      const movement = movementRecord(employee, next, latest.current.employeeCodeRecords,
        { kind: 'transfer', date: currentMovementDate(), order: '', notes: '' });
      update(current => ({
        ...current,
        employees: current.employees.map(person => person.id === employeeId ? next : person),
        staffMovements: [movement, ...current.staffMovements],
      }));
      toast(`${employee.name} moved to ${destination}.`);
      return null;
    },
    applyStaffMovement(draft) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const { employees, employeeCodeRecords: codes, organization } = latest.current;
      const { kind, employeeId, date } = draft;
      const employee = employees.find(person => person.id === employeeId);
      if (!employee || !isStaffMovementKind(kind)) return 'Select an employee and movement type.';
      if (!isCalendarDate(date) || date > currentMovementDate() || (isCalendarDate(employee.joined) && date < employee.joined)) {
        return 'Select an effective date from the employee’s joining date through today.';
      }
      if (latest.current.staffMovements.some(record => record.employeeId === employeeId && record.date > date)) {
        return 'Choose a date on or after the employee’s most recent recorded movement.';
      }
      if (employee.employmentEndedOn) return 'This employee already has a recorded employment end date.';
      const order = draft.order.trim();
      const notes = draft.notes.trim();
      if (order.length > 100 || notes.length > 500) return 'Use up to 100 characters for the order number and 500 for notes.';
      const next = { ...employee };
      let terminationType: string | undefined;
      if (kind === 'transfer') {
        if (!draft.department || !organization.some(item => item.name === draft.department) || draft.department === employee.department) {
          return 'Select a different department.';
        }
        next.department = draft.department;
        next.organizationAssignment = { department: next.department };
      } else if (kind === 'termination') {
        terminationType = codes['termination-type'].find(item => item.id === draft.terminationTypeId)?.name;
        if (draft.terminationTypeId && !terminationType) return 'Select an available termination type.';
        if (employee.payrollResignationNotice && date < employee.payrollResignationNotice.submittedOn) {
          return 'The employment end date must be on or after the recorded resignation notice.';
        }
        next.employmentEndedOn = date;
      }
      if (kind !== 'salary-change' && kind !== 'termination') {
        const position = codes.position.find(item => item.id === draft.positionCodeId);
        if (!position && (kind !== 'transfer' || draft.positionCodeId)) return 'Select an available position from Code Setup.';
        if (draft.gradeCodeId && !codes.grade.some(item => item.id === draft.gradeCodeId)) return 'Select an available grade.';
        if (position) {
          next.role = position.name;
          next.positionCodeId = position.id;
        }
        if (draft.gradeCodeId) next.gradeCodeId = draft.gradeCodeId;
      }
      if (kind === 'salary-change' || ((kind === 'promotion' || kind === 'demotion') && draft.salary !== undefined)) {
        if (draft.salary === undefined || !isPayAmount(draft.salary)) return 'Enter a basic salary from 0 to 1,000,000,000 MMK.';
        next.salary = draft.salary;
      }
      if (kind !== 'termination' && next.department === employee.department && next.role === employee.role
        && next.salary === employee.salary && next.gradeCodeId === employee.gradeCodeId) {
        return 'Change the department, position, grade, or salary to record a movement.';
      }
      const movement = movementRecord(employee, next, codes, { kind, date, order, notes, terminationType });
      update(current => ({
        ...current, employees: current.employees.map(person => person.id === employeeId ? next : person),
        staffMovements: [movement, ...current.staffMovements],
      }));
      return null;
    },
    savePayrollResignationNotice(employeeId, notice) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const employee = latest.current.employees.find(person => person.id === employeeId);
      if (!employee || employee.employmentEndedOn) return 'Select an employee whose employment is active.';
      if (notice && (!isPayrollResignationNotice(notice) || notice.submittedOn > currentMovementDate()
        || (isCalendarDate(employee.joined) && notice.submittedOn < employee.joined))) {
        return 'Select a notice date between the employee’s joining date and today, and a last working day on or after that date.';
      }
      update(current => ({ ...current, employees: current.employees.map(person => person.id === employeeId
        ? { ...person, payrollResignationNotice: notice } : person) }));
      return null;
    },
    addEmployee(employee, candidateId) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const current = latest.current;
      const name = employee.name.trim();
      const role = employee.role.trim();
      const email = employee.email.trim().toLowerCase();
      const staffNo = employee.staffNo?.normalize('NFC').trim() || undefined;
      if (!name || !role) return 'Enter an employee name and position.';
      if (!/^[^\s@]+@[^\s@]+$/.test(email)) return 'Enter a valid work email.';
      if (current.employees.some(person => person.email.toLowerCase() === email)) return 'An employee with this email address already exists.';
      if (staffNo && (staffNo.length > 50 || /\p{Cc}/u.test(staffNo))) return 'Enter a staff number of up to 50 characters.';
      const staffNumbers = new Set(current.employees.flatMap(person => [person.id, person.staffNo]
        .filter((value): value is string => Boolean(value)).map(value => employeeCodeKey(value))));
      if (staffNo && staffNumbers.has(employeeCodeKey(staffNo))) return 'This staff number is already in use.';
      if (!current.organization.some(department => department.name === employee.department)) return 'Select an existing department.';
      const assignment = employee.organizationAssignment;
      if (assignment && (assignment.department !== employee.department || !organizationUnitAt(current.organization, assignment))) {
        return 'Select an existing team or section in the employee’s department.';
      }
      const optionError = validateEmployeeOptions(employee, current);
      if (optionError) return optionError;
      const codeError = validateJobCodes({ ...employee, role }, current.employeeCodeRecords);
      if (codeError) return codeError;
      if (![employee.salary, employee.allowance, employee.deduction].every(isPayAmount)) {
        return 'Enter pay amounts from 0 to 1,000,000,000 MMK in whole numbers.';
      }
      const assignmentError = validatePayrollAssignments(employee, current);
      if (assignmentError) return assignmentError;
      const fingerprint = prepareFingerprintId(employee.fingerprintId, current.employees);
      if (typeof fingerprint === 'string') return fingerprint;
      let number = current.employees.reduce((highest, person) => {
        const match = /^EMP-(\d+)$/.exec(person.id);
        return match ? Math.max(highest, Number(match[1])) : highest;
      }, 0) + 1;
      let id = `EMP-${String(number).padStart(4, '0')}`;
      while (staffNumbers.has(employeeCodeKey(id))) id = `EMP-${String(++number).padStart(4, '0')}`;
      const candidate = candidateId ? recruitmentHireChoices(current.recruitment).find(choice => choice.id === candidateId) : undefined;
      if (candidateId && !candidate) return 'Select a candidate who has passed the medical examination and can be hired.';
      if (candidate && (candidate.department !== employee.department || candidate.position !== role)) {
        return 'Use the department and position from the approved staff requisition.';
      }
      if (candidate && (!isCalendarDate(employee.joined) || employee.joined < candidate.medicalPassedOn)) {
        return 'Choose a joining date on or after the medical examination was passed.';
      }
      if (!candidate && (!isCalendarDate(employee.joined) || employee.joined > DEMO_DATE)) {
        return 'Enter a joining date on or before the demo snapshot.';
      }
      const recruitment = candidateId ? completeRecruitmentHire(current.recruitment, candidateId, id) : current.recruitment;
      if (typeof recruitment === 'string') return recruitment;
      const next = {
        ...employee, name, role, email, staffNo,
        ...(candidate?.phone ? { phone: candidate.phone } : {}),
        ...(candidate?.gender ? { gender: candidate.gender } : {}),
        ...(candidate?.nrcNumber ? { nrcNumber: candidate.nrcNumber } : {}),
        ...fingerprint,
        ...(fingerprint.fingerprintId && { fingerprintAssignedAt: new Date().toISOString() }),
        id,
      };
      update(current => ({ ...current, recruitment, employees: [...current.employees, next] }));
      toast('Employee added to your people directory.');
      return null;
    },
    updateEmployeeProfile(employeeId, changes) {
      if (!canChangeEmployee(employeeId, 'employees')) return staffPermissionError;
      const employee = latest.current.employees.find(person => person.id === employeeId);
      if (!employee) return 'Employee could not be found.';
      const patch = typeof changes === 'function' ? changes(employee) : changes;
      if (currentDataAccessPolicy()?.showSalary === false
        && ['salary', 'allowance', 'deduction', 'allowanceAssignments', 'deductionAssignments', 'payTypeId', 'ssbStatus', 'ssbNumber']
          .some(field => Object.hasOwn(patch, field))) {
        return 'Salary access is required to change pay or payroll assignments.';
      }
      if (patch.payTypeId !== undefined && !latest.current.payrollPayTypes.some(type => type.id === patch.payTypeId)) return 'Choose an available pay type.';
      if (!canManageWorkspace() && ((patch.department !== undefined && patch.department !== employee.department)
        || (patch.role !== undefined && patch.role.trim() !== employee.role)
        || (patch.positionCodeId !== undefined && patch.positionCodeId !== employee.positionCodeId)
        || (patch.gradeCodeId !== undefined && patch.gradeCodeId !== employee.gradeCodeId))) {
        return 'Only the workspace administrator can change the department, position, or grade.';
      }
      const next = { ...employee, ...patch };
      const access = sessionAccess(latest.current, latestSession.current);
      if (!access.isRoot && access.user?.employeeId === employeeId
        && (patch.educationRecords !== undefined || patch.taxStatus !== undefined || patch.familyMembers !== undefined
          || JSON.stringify(employeeContactInformation(next)) !== JSON.stringify(employeeContactInformation(employee)))) {
        return 'Submit your profile changes for HR approval.';
      }
      if (patch.taxStatus !== undefined) {
        const taxStatus = taxStatusFields(patch.taxStatus);
        if (!taxStatus) return taxStatusValidationError;
        next.taxStatus = taxStatus;
      }
      if (patch.ssbStatus !== undefined && typeof patch.ssbStatus !== 'boolean') return 'Choose a valid SSB Status.';
      if (patch.ssbNumber !== undefined) {
        next.ssbNumber = patch.ssbNumber.trim();
        if (next.ssbNumber.length > 50) return 'Use 50 characters or fewer for SSB No.';
      }

      if (patch.name !== undefined) {
        next.name = patch.name.trim();
        if (!next.name) return 'Enter the employee name.';
      }
      if (patch.email !== undefined) {
        next.email = patch.email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+$/.test(next.email)) return 'Enter a valid work email.';
        if (latest.current.employees.some(person => person.id !== employeeId && person.email.toLowerCase() === next.email)) {
          return 'An employee with this email address already exists.';
        }
      }
      if (patch.department !== undefined && !latest.current.organization.some(department => department.name === patch.department)) {
        return 'Select an existing department.';
      }
      if (patch.role !== undefined) {
        next.role = patch.role.trim();
        if (!next.role) return 'Enter the employee position.';
        if (next.role !== employee.role && patch.positionCodeId === undefined) delete next.positionCodeId;
      }
      const codeError = validateJobCodes(next, latest.current.employeeCodeRecords);
      if (codeError) return codeError;
      if (patch.fingerprintId !== undefined) {
        const fingerprint = prepareFingerprintId(patch.fingerprintId, latest.current.employees, employeeId);
        if (typeof fingerprint === 'string') return fingerprint;
        next.fingerprintId = fingerprint.fingerprintId;
        if (next.fingerprintId !== employee.fingerprintId) {
          const previous = employee.fingerprintId ? { createdAt: employee.fingerprintAssignedAt } : undefined;
          const { createdAt, updatedAt } = stampEmployeeRecordDates(previous);
          next.fingerprintAssignedAt = next.fingerprintId ? createdAt : undefined;
          next.fingerprintUpdatedAt = next.fingerprintId ? updatedAt : undefined;
        }
      }
      const optionError = validateEmployeeOptions(patch, latest.current);
      if (optionError) return optionError;
      const codes = latest.current.employeeCodeRecords;
      if (patch.nationalityId && !codes.nationality.some(item => item.id === patch.nationalityId)) return 'Select an existing nationality.';
      if (patch.cardTypeId && !codes['card-type'].some(item => item.id === patch.cardTypeId)) return 'Select an existing card type.';
      const bank = patch.bankAccount;
      if (bank?.bankId) {
        const linkedBank = codes.bank.find(item => item.id === bank.bankId);
        if (!linkedBank) return 'Select an existing bank.';
        next.bankAccount = { ...bank, bankName: linkedBank.name };
      }
      if (bank?.accountTypeId && !codes['bank-account-type'].some(item => item.id === bank.accountTypeId)) {
        return 'Select an existing bank account type.';
      }
      if (bank?.branchId && !codes['bank-branches'].some(item =>
        item.id === bank.branchId && (!item.bankId || item.bankId === bank.bankId))) {
        return 'Select a branch available for this bank.';
      }
      if (patch.familyMembers?.some(member => member.occupationId && !codes.occupation.some(item => item.id === member.occupationId))) {
        return 'Select an existing occupation.';
      }
      if (patch.shift !== undefined) delete next.shiftSchedule;
      if (patch.joined !== undefined && patch.joined !== employee.joined) {
        const medicalDate = latest.current.recruitment.candidates.find(candidate => candidate.employeeId === employeeId)?.assessments.medical?.date;
        if (!isCalendarDate(patch.joined) || (medicalDate ? patch.joined < medicalDate : patch.joined > DEMO_DATE)) {
          return medicalDate ? 'Choose a joining date on or after the medical examination was passed.' : 'Enter a joining date on or before the demo snapshot.';
        }
      }
      for (const amount of [patch.salary, patch.allowance, patch.deduction]) {
        if (amount !== undefined && !isPayAmount(amount)) {
          return 'Enter pay amounts from 0 to 1,000,000,000 MMK in whole numbers.';
        }
      }
      const assignmentError = validatePayrollAssignments(patch, latest.current);
      if (assignmentError) return assignmentError;
      if (patch.educationRecords !== undefined) {
        const records = educationFields(patch.educationRecords);
        if (!records) return educationValidationError;
        next.educationRecords = records;
        delete next.education;
      }
      if (patch.assets !== undefined) {
        const previousAssets = new Map(employeeAssets(employee).map(asset => [asset.id, asset]));
        const propertyTypes = codes['property-type'];
        if (patch.assets.some(asset => asset.propertyTypeId && previousAssets.get(asset.id)?.propertyTypeId !== asset.propertyTypeId
          && !propertyTypes.some(type => type.id === asset.propertyTypeId))) return 'Select an existing property type.';
        if (patch.assets.some(asset => asset.returned && (!isCalendarDate(asset.returned) || (asset.issued && asset.returned < asset.issued)))) {
          return 'Choose a valid return date on or after the issue date.';
        }
        next.assets = patch.assets.map(asset => {
          const previous = previousAssets.get(asset.id);
          return previous && asset.asset === previous.asset && asset.assetTag === previous.assetTag && asset.issued === previous.issued
            && asset.returned === previous.returned && asset.propertyTypeId === previous.propertyTypeId
            ? previous : { ...asset, ...stampEmployeeRecordDates(previous) };
        });
      }
      if (next.department !== employee.department) next.organizationAssignment = { department: next.department };
      const movements = profileDraftStepId === undefined ? employeeProfileMovements(employee, next, codes) : [];
      update(current => ({
        ...current,
        employees: current.employees.map(person => person.id === employeeId ? next : person),
        staffMovements: [...movements, ...current.staffMovements],
      }));
      return null;
    },
    requestEmployeeProfileChange(employeeId, draft) {
      const data = latest.current;
      const { user, role, isRoot } = sessionAccess(data, latestSession.current);
      if (user?.employeeId !== employeeId || !canAccessWorkspacePath('employees', role, isRoot, employeeId)) return staffPermissionError;
      const employee = data.employees.find(person => person.id === employeeId);
      if (!employee) return 'Employee could not be found.';
      if (data.employeeProfileChanges.some(request => request.employeeId === employeeId
        && request.status === 'Pending' && request.change.kind === draft.kind)) {
        return 'This information already has a request awaiting HR review.';
      }
      const change = prepareEmployeeProfileChange(employee, draft);
      if (typeof change === 'string') return change;
      if (change.kind === 'family' && change.after.some(member => member.occupationId && !data.employeeCodeRecords.occupation.some(item => item.id === member.occupationId))) {
        return 'Select an available occupation.';
      }
      const record: EmployeeProfileChangeRequest = {
        id: profileDraftStepId ?? crypto.randomUUID(), employeeId, change, status: 'Pending', submittedAt: new Date().toISOString(),
      };
      if (profileDraftStepId && data.employeeProfileChanges.some(request => request.id === record.id)) {
        return 'This profile change request already exists.';
      }
      update(current => ({ ...current, employeeProfileChanges: [record, ...current.employeeProfileChanges] }));
      return null;
    },
    previewEmployeeProfileDraft(employeeId, draft) {
      const result = replayEmployeeProfileDraft(employeeId, draft);
      if (typeof result === 'string') return result;
      const { original, staged, access } = result;
      const requestIds = new Set(draft.flatMap(step => step.action[0] === 'requestEmployeeProfileChange' ? [step.id] : []));
      let employee = result.employee;
      for (const request of staged.employeeProfileChanges) {
        if (!requestIds.has(request.id) || request.employeeId !== employeeId || request.status !== 'Pending') continue;
        const after = applyEmployeeProfileChange(employee, request.change);
        if (typeof after === 'string') return after;
        employee = after;
      }

      const salaryVisible = access.user?.dataAccessPolicy.showSalary === true;
      const storedWorkExperience = new Map(original.staffOperations.filter(record => record.employeeId === employeeId)
        .map(record => [record.id, record]));
      const workExperience = canViewEmployeeWorkExperience(access.role, access.isRoot)
        ? staged.staffOperations.filter(record => record.register === 'work-experience' && record.employeeId === employeeId)
          .map(record => {
            const preview = previewProfileRecordDates(record, storedWorkExperience.get(record.id));
            if (salaryVisible) return preview;
            const { basicPay: _basicPay, ...details } = preview.details;
            return { ...preview, details };
          }) : [];
      const storedInsurance = new Map(original.payrollInsuranceDeductions.filter(record => record.employeeId === employeeId)
        .map(record => [record.id, record]));
      const insuranceDeductions = salaryVisible && (access.isRoot || access.role?.administrator)
        && !isPayrollPositionRestricted(employee, staged.employeeCodeRecords.position, access.user?.dataAccessPolicy.restrictedPayrollPositions ?? [])
        ? staged.payrollInsuranceDeductions.filter(record => record.employeeId === employeeId)
          .map(record => previewProfileRecordDates(record, storedInsurance.get(record.id))) : [];
      return { employee, workExperience, insuranceDeductions };
    },
    saveEmployeeProfileDraft(employeeId, draft) {
      if (!draft.length) return null;
      const result = replayEmployeeProfileDraft(employeeId, draft);
      if (typeof result === 'string') return result;
      const { before, employee, original, staged } = result;
      const movements = employeeProfileMovements(before, employee, staged.employeeCodeRecords);
      return commitWorkspaceChange({
        ...staged, staffMovements: [...movements, ...staged.staffMovements],
        staffOperations: finalizeProfileRecordDates(original.staffOperations, staged.staffOperations),
        payrollInsuranceDeductions: finalizeProfileRecordDates(original.payrollInsuranceDeductions, staged.payrollInsuranceDeductions),
      },
        'The profile could not be saved. Check available browser storage and try again.');
    },
    reviewEmployeeProfileChange(id, decision, note) {
      const data = latest.current;
      const { user, role, isRoot } = sessionAccess(data, latestSession.current);
      const request = data.employeeProfileChanges.find(item => item.id === id);
      if (!request || request.status !== 'Pending') return 'This request is no longer pending.';
      if (!user || user.employeeId === request.employeeId || !canAccessWorkspacePath(employeeProfileChangesPath, role, isRoot, user.employeeId)
        || !canReviewEmployeeRequest(request.employeeId, 'employees')) return staffPermissionError;
      const employee = data.employees.find(person => person.id === request.employeeId);
      if (!employee) return 'Employee could not be found.';
      const remark = note.trim();
      if (remark.length > profileChangeNoteLimit) return `Use ${profileChangeNoteLimit} characters or fewer for the note.`;
      if (decision === 'Rejected' && !remark) return 'Enter a reason for rejecting the request.';
      if (decision !== 'Approved' && decision !== 'Rejected') return 'Choose Approve or Reject.';
      const next = decision === 'Approved' ? applyEmployeeProfileChange(employee, request.change) : employee;
      if (typeof next === 'string') return next;
      if (decision === 'Approved' && request.change.kind === 'family' && request.change.after.some(member =>
        member.occupationId && !data.employeeCodeRecords.occupation.some(item => item.id === member.occupationId))) {
        return 'An occupation in this request is unavailable. Ask the employee to resubmit.';
      }
      const reviewed: EmployeeProfileChangeRequest = {
        ...request, status: decision, reviewerId: user.id, reviewedAt: new Date().toISOString(), note: remark,
      };
      update(current => ({
        ...current,
        employees: current.employees.map(person => person.id === next.id ? next : person),
        employeeProfileChanges: current.employeeProfileChanges.map(item => item.id === id ? reviewed : item),
      }));
      return null;
    },
    assignStaffNumbersAsFingerprints() {
      if (!canManageWorkspace()) return { assigned: 0, skipped: 0, error: workspacePermissionError };
      const { employees } = latest.current;
      const date = currentMovementDate();
      const pending = employees.filter(employee => !employee.fingerprintId
        && (!employee.employmentEndedOn || employee.employmentEndedOn > date));
      const reserved = new Set(employees.map(employee => employee.fingerprintId?.normalize('NFC').trim().toLowerCase()).filter(Boolean));
      const assigned = new Map<string, string>();
      const createdAt = new Date().toISOString();
      for (const employee of pending) {
        const number = (employee.staffNo || employee.id).normalize('NFC').trim();
        const key = number.toLowerCase();
        if (!number || number.length > 60 || reserved.has(key)) continue;
        reserved.add(key);
        assigned.set(employee.id, number);
      }
      if (assigned.size) update(current => ({ ...current, employees: current.employees.map(employee => {
        const number = assigned.get(employee.id);
        return number ? { ...employee, fingerprintId: number, fingerprintAssignedAt: createdAt, fingerprintUpdatedAt: undefined } : employee;
      }) }));
      return { assigned: assigned.size, skipped: pending.length - assigned.size };
    },
    setStaffInformationPreset(preset) {
      if (canManageWorkspace() && (preset === null || staffInformationPresets.includes(preset))) {
        update(current => ({ ...current, staffInformationPreset: preset }));
      }
    },
    savePayrollAllowanceType: (name, id, options) => savePayrollType('payrollAllowanceTypes', name, id, options),
    removePayrollAllowanceType: id => removePayrollType('payrollAllowanceTypes', id),
    savePayrollDeductionType: (name, id, options) => savePayrollType('payrollDeductionTypes', name, id, options),
    removePayrollDeductionType: id => removePayrollType('payrollDeductionTypes', id),
    savePayrollInsuranceType(code, name, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const type = preparePayrollInsuranceType(code, name);
      if (typeof type === 'string') return type;
      const { payrollInsuranceTypes } = latest.current;
      const existing = payrollInsuranceTypes.find(item => item.id === id);
      if (id !== undefined && !existing) return 'Insurance type could not be found.';
      if (payrollInsuranceTypes.some(item => item.id !== id && item.code.toLowerCase() === type.code.toLowerCase())) {
        return 'This insurance type code is already in use.';
      }
      const saved = { ...type, id: existing?.id ?? crypto.randomUUID(), ...stampEmployeeRecordDates(existing) };
      update(current => ({ ...current, payrollInsuranceTypes: upsertCatalogType(current.payrollInsuranceTypes, saved, id) }));
      return null;
    },
    removePayrollInsuranceTypes(ids) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const selected = new Set(ids);
      if (!selected.size) return 'Select an insurance type.';
      if (latest.current.payrollInsuranceDeductions.some(item => selected.has(item.typeId))) {
        return 'Remove employee assignments for the selected insurance types first.';
      }
      if (latest.current.payrollInsuranceTypes.filter(item => selected.has(item.id)).length !== selected.size) {
        return 'An insurance type could not be found.';
      }
      update(current => ({ ...current, payrollInsuranceTypes: current.payrollInsuranceTypes.filter(item => !selected.has(item.id)) }));
      return null;
    },
    savePayrollInsuranceDeduction(draft, id) {
      const data = latest.current;
      const existing = data.payrollInsuranceDeductions.find(entry => entry.id === id);
      if (id && (!existing || existing.employeeId !== draft.employeeId)) return 'Select an existing insurance deduction.';
      const employee = data.employees.find(item => item.id === draft.employeeId);
      if (!employee || currentDataAccessPolicy()?.showSalary === false || isPayrollEmployeeRestrictedForSave(employee)
        || (!canChangeEmployee(employee.id, 'payroll') && !canChangeEmployee(employee.id, 'employees'))) return staffPermissionError;
      if (!data.payrollInsuranceTypes.some(type => type.id === draft.typeId)) return 'Choose an available insurance type.';
      if (!isPayrollInsuranceDeduction(draft) || !isPayAmount(insuranceAmount(draft, employee.salary))) {
        return 'Enter a valid month and insurance amount.';
      }
      if (data.payrollInsuranceDeductions.some(entry => entry.id !== id && entry.employeeId === employee.id
        && entry.typeId === draft.typeId && entry.month === draft.month && entry.insuredPerson === draft.insuredPerson)) {
        return 'An insurance deduction already exists for this type, person, and month.';
      }
      const saved = { ...draft, id: existing?.id ?? profileDraftStepId ?? crypto.randomUUID(), ...stampEmployeeRecordDates(existing) };
      if (!existing && profileDraftStepId && data.payrollInsuranceDeductions.some(entry => entry.id === saved.id)) {
        return 'This insurance deduction already exists.';
      }
      update(current => ({ ...current,
        payrollInsuranceDeductions: upsertCatalogType(current.payrollInsuranceDeductions, saved, id),
      }));
      return null;
    },
    removePayrollInsuranceDeduction(id) {
      const data = latest.current;
      const existing = data.payrollInsuranceDeductions.find(entry => entry.id === id);
      const employee = existing && data.employees.find(item => item.id === existing.employeeId);
      if (!employee || currentDataAccessPolicy()?.showSalary === false || isPayrollEmployeeRestrictedForSave(employee)
        || (!canChangeEmployee(employee.id, 'payroll') && !canChangeEmployee(employee.id, 'employees'))) return staffPermissionError;
      update(current => ({ ...current, payrollInsuranceDeductions: current.payrollInsuranceDeductions.filter(entry => entry.id !== id) }));
      return null;
    },
    saveEmployeePayrollAssignment: (employeeId, kind, draft, previousTypeId) => changeEmployeePayrollAssignment(employeeId, kind, draft, previousTypeId),
    removeEmployeePayrollAssignment: (employeeId, kind, typeId) => changeEmployeePayrollAssignment(employeeId, kind, null, typeId),
    savePayrollAdjustment(draft, id) {
      if (!canManagePayroll() || currentDataAccessPolicy()?.showSalary === false) return staffPermissionError;
      const data = latest.current;
      const existing = data.payrollAdjustments.find(item => item.id === id);
      if (id !== undefined && !existing) return 'Payroll entry could not be found.';
      if (existing?.upload) return 'Update this amount through the upload page.';
      const employee = data.employees.find(item => item.id === draft.employeeId);
      const previousEmployee = existing && data.employees.find(item => item.id === existing.employeeId);
      if (!employee || (existing && (!previousEmployee || !canChangeEmployee(existing.employeeId, 'payroll') || isPayrollEmployeeRestrictedForSave(previousEmployee)))
        || !canChangeEmployee(draft.employeeId, 'payroll') || isPayrollEmployeeRestrictedForSave(employee)) return staffPermissionError;
      if (!validPayrollAdjustment(draft)) return 'Select the staff member, type, and payroll month and enter a valid total amount.';
      const catalog = draft.kind === 'allowance' ? data.payrollAllowanceTypes : data.payrollDeductionTypes;
      if (!catalog.some(type => type.id === draft.typeId)) return `Select an existing ${draft.kind} type.`;
      if (data.payrollAdjustments.some(item => !item.upload && item.id !== id && item.kind === draft.kind && item.employeeId === draft.employeeId
        && item.month === draft.month && item.typeId === draft.typeId)) return 'This type already has an entry for the selected staff member and month.';
      const saved = { ...draft, id: existing?.id ?? crypto.randomUUID(), ...stampEmployeeRecordDates(existing) };
      update(current => ({
        ...current,
        payrollAdjustments: existing ? current.payrollAdjustments.map(item => item.id === id ? saved : item) : [saved, ...current.payrollAdjustments],
      }));
      return null;
    },
    removePayrollAdjustment(id) {
      if (!canManagePayroll() || currentDataAccessPolicy()?.showSalary === false) return staffPermissionError;
      const existing = latest.current.payrollAdjustments.find(item => item.id === id);
      const employee = latest.current.employees.find(item => item.id === existing?.employeeId);
      if (!existing || !employee) return 'Payroll entry could not be found.';
      if (!canChangeEmployee(employee.id, 'payroll') || isPayrollEmployeeRestrictedForSave(employee)) return staffPermissionError;
      update(current => ({ ...current, payrollAdjustments: current.payrollAdjustments.filter(item => item.id !== id) }));
      return null;
    },
    savePayrollAdjustmentUpload({ kind, typeId, department, from, to, fixed = false }, rows) {
      const data = latest.current;
      const { role, user, isRoot } = sessionAccess(data, latestSession.current);
      if (!canManagePayroll() || currentDataAccessPolicy()?.showSalary === false
        || !canAccessWorkspacePath(fixed ? 'payroll/fixed-allowance-upload' : `payroll/${kind}-upload-by-type`,
          role, isRoot, user?.employeeId)) return staffPermissionError;
      if (fixed && kind !== 'allowance') return 'Choose an allowance type.';
      if (!isCalendarDate(from) || !isCalendarDate(to) || from > to) return 'Enter a valid From Date and To Date.';
      if (department !== allPayrollAdjustmentDepartments && !departmentNames.includes(department)) return 'Select an available department.';
      if (!rows.length || rows.length > payrollAdjustmentUploadLimit) return 'Upload between 1 and 1,000 staff rows.';
      const catalog = kind === 'allowance' ? data.payrollAllowanceTypes : data.payrollDeductionTypes;
      if (!catalog.some(type => type.id === typeId)) return `Select an existing ${kind} type.`;
      const month = to.slice(0, 7);
      const employees = new Map(data.employees.map(employee => [employee.id, employee]));
      const existing = new Map(data.payrollAdjustments.filter(entry => entry.kind === kind && entry.typeId === typeId
        && entry.upload?.from === from && entry.upload.to === to).map(entry => [entry.employeeId, entry]));
      const saved = new Map<string, PayrollAdjustment>();
      const fixedAssignments = new Map<string, EmployeePayrollAssignment[]>();
      for (const { employeeId, amount } of rows) {
        const employee = employees.get(employeeId);
        if (!employee || !canChangeEmployee(employeeId, 'payroll') || isPayrollEmployeeRestrictedForSave(employee)
          || (department !== allPayrollAdjustmentDepartments && employee.department !== department)) return 'A workbook staff member is outside the selected payroll scope.';
        if (saved.has(employeeId) || fixedAssignments.has(employeeId)) return 'Use one row per staff member for the selected type and dates.';
        if (!isPayAmount(amount)) return 'Enter whole MMK amounts from 0 to 1,000,000,000.';
        if (fixed) {
          const assignments = employee.allowanceAssignments ?? [];
          const previous = assignments.find(entry => entry.typeId === typeId);
          if (previous?.startDate && from < previous.startDate) return `Use an effective date on or after ${employee.name}'s existing start date.`;
          if (previous?.targetDate && previous.targetDate !== from) return `Review ${employee.name}'s scheduled amount before saving a different target date.`;
          const next = previous ? { ...previous, changedAmount: amount, targetDate: from, ...stampEmployeeRecordDates(previous) }
            : { typeId, startDate: from, amount, ...stampEmployeeRecordDates() };
          fixedAssignments.set(employeeId, [...assignments.filter(entry => entry.typeId !== typeId), next]);
          continue;
        }
        const previous = existing.get(employeeId);
        saved.set(employeeId, { kind, typeId, employeeId, month, amount, additionalAmount: 0, upload: { from, to },
          id: previous?.id ?? crypto.randomUUID(), ...stampEmployeeRecordDates(previous) });
      }
      if (fixed) {
        update(current => ({ ...current, employees: current.employees.map(employee => {
          const allowanceAssignments = fixedAssignments.get(employee.id);
          return allowanceAssignments ? { ...employee, allowanceAssignments } : employee;
        }) }));
        return null;
      }
      const replaced = new Set(Array.from(saved.values(), entry => entry.id));
      update(current => ({
        ...current,
        payrollAdjustments: [...saved.values(), ...current.payrollAdjustments.filter(entry => !replaced.has(entry.id))],
      }));
      return null;
    },
    savePayrollDeductionRates({ latePerMinute, unpaidLeavePerDay }) {
      if (!canManageWorkspace()) return workspacePermissionError;
      if ([latePerMinute, unpaidLeavePerDay].some(rate => rate !== null && !isPayAmount(rate))) {
        return 'Enter whole-number rates from 0 to 1,000,000,000 MMK or leave them blank.';
      }
      updateWithAdminEvent('payroll-settings-saved', current => ({ ...current, payrollDeductionRates: { latePerMinute, unpaidLeavePerDay } }));
      return null;
    },
    createPayrollGroup(draft) {
      const ownerId = latestSession.current;
      if (!ownerId || !canManagePayroll()) return { error: 'You do not have permission to create payroll groups.' };
      const name = draft.name.trim().normalize('NFC');
      const { from, to } = draft;
      const notes = draft.notes.trim();
      if (!name || name.length > 100) return { error: 'Enter a payroll group name of up to 100 characters.' };
      if (!isCalendarDate(from) || !isCalendarDate(to) || to < from) return { error: 'Select a valid payroll start and end date.' };
      if (notes.length > 500) return { error: 'Use 500 characters or fewer for notes.' };
      const departments = [...new Set(draft.departments)];
      if (!departments.length || departments.some(name => !departmentNames.includes(name))) {
        return { error: 'Select at least one available department.' };
      }
      const { approverId } = draft;
      if (!latest.current.employees.some(employee => employee.id === approverId) || !canChangeEmployee(approverId, 'payroll')) {
        return { error: 'Select an available employee as the payroll approver.' };
      }
      const period = to.slice(0, 7);
      if (latest.current.payrollGroups.some(group => group.ownerId === ownerId && group.period === period && group.name.toLowerCase() === name.toLowerCase())) {
        return { error: 'A group with this name already exists for the selected month.' };
      }
      const id = crypto.randomUUID();
      const employeeIds = latest.current.employees.filter(employee => isPayrollGroupEmployeeEligible(employee, to, departments)
        && canChangeEmployee(employee.id, 'payroll') && !isPayrollEmployeeRestrictedForSave(employee)).map(employee => employee.id);
      const group: PayrollGroup = { id, ownerId, name, period, from, to, notes, departments, approverId, employeeIds, status: 'Draft' };
      update(current => ({ ...current, payrollGroups: [group, ...current.payrollGroups] }));
      return { id };
    },
    deletePayrollGroup(id, confirmation) {
      const group = getPayrollGroup(id);
      if (typeof group === 'string') return group;
      if (confirmation !== group.name) return 'Retype the exact payroll group name to delete it.';
      if (group.employeeIds.some(employeeId => !canChangeEmployee(employeeId, 'payroll'))) return staffPermissionError;
      update(current => ({ ...current, payrollGroups: current.payrollGroups.filter(item => item.id !== id) }));
      toast('Payroll group deleted.');
      return null;
    },
    setPayrollGroupEmployees(id, selectedIds) {
      const group = getDraftPayrollGroup(id);
      if (typeof group === 'string') return group;
      const employeeIds = [...new Set(selectedIds)];
      if ([...group.employeeIds, ...employeeIds].some(employeeId => !canChangeEmployee(employeeId, 'payroll'))) return staffPermissionError;
      if (latest.current.employees.some(employee => employeeIds.includes(employee.id) && isPayrollEmployeeRestrictedForSave(employee))) {
        return 'Remove employees in restricted payroll positions from the selection.';
      }
      const existingIds = new Set(group.employeeIds);
      const { to } = payrollGroupDateRange(group);
      if (employeeIds.some(employeeId => !existingIds.has(employeeId) && !latest.current.employees.some(employee =>
        employee.id === employeeId && isPayrollGroupEmployeeEligible(employee, to, group.departments)))) {
        return 'Select eligible employees from the departments covered by this payroll group.';
      }
      update(current => ({ ...current, payrollGroups: current.payrollGroups.map(item => item.id === id ? { ...item, employeeIds } : item) }));
      return null;
    },
    generatePayrollGroup(id) {
      const group = getDraftPayrollGroup(id);
      if (typeof group === 'string') return group;
      const generated = calculatePayrollSnapshot(group);
      if (typeof generated === 'string') return generated;
      update(current => ({ ...current, payrollGroups: current.payrollGroups.map(item => item.id === id ? generated : item) }));
      toast('Payroll generated.');
      return null;
    },
    processPayroll(draft) {
      const data = latest.current;
      const { role, user, isRoot } = sessionAccess(data, latestSession.current);
      if (!user || !canManagePayroll() || !canAccessWorkspacePath('payroll/process', role, isRoot, user.employeeId)) return { error: staffPermissionError };
      const range = payrollPeriods(data.payrollPeriodWindow ?? data.financialYear ?? demoPayrollWindow).find(item => item.period === draft.period);
      if (!range) return { error: 'Select an available payroll month.' };
      const payType = data.payrollPayTypes.find(item => item.id === draft.payTypeId);
      if (!payType) return { error: 'Select an available pay type.' };
      const departments = [...new Set(draft.departments)];
      if (!departments.length || departments.some(name => !departmentNames.includes(name))) return { error: 'Select at least one available department.' };
      const home = data.organizationCurrencies.find(currency => currency.homeCurrency);
      if (!home) return { error: 'Define the home currency before processing payroll.' };
      if (home.code !== 'MMK') return { error: 'Select MMK as the home currency to process the demo salary records.' };
      const employeeIds = data.employees.filter(employee => isPayrollProcessEmployeeEligible(employee, range, departments, payType.id)
        && canChangeEmployee(employee.id, 'payroll') && !isPayrollEmployeeRestrictedForSave(employee)).map(employee => employee.id);
      if (!employeeIds.length) return { error: 'No eligible staff match the selected departments, payroll month, and pay type.' };
      const selectedIds = new Set(employeeIds);
      const replaces = (row: PayrollGeneratedRow) => departments.includes(row.department) || selectedIds.has(row.employeeId);
      const previousRuns = data.payrollGroups.flatMap(group => group.source === 'payroll-process'
        && group.period === range.period && group.payTypeId === payType.id && group.status !== 'Draft' && group.rows.some(replaces) ? [group] : []);
      if (previousRuns.some(group => group.status === 'Published')) return { error: 'Payslips have already been issued for part of this selection.' };
      if (previousRuns.some(group => (!isRoot && group.ownerId !== user.id)
        || group.rows.some(row => replaces(row) && !canChangeEmployee(row.employeeId, 'payroll')))) return { error: staffPermissionError };
      const label = new Date(`${range.period}-01T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
      const id = crypto.randomUUID();
      const generated = calculatePayrollSnapshot({
        ...range, id, ownerId: user.id, name: `${label} · ${payType.name}`, notes: '', departments, employeeIds,
        source: 'payroll-process', payTypeId: payType.id, payType: payType.name, status: 'Draft',
      });
      if (typeof generated === 'string') return { error: generated };
      const previousIds = new Set(previousRuns.map(group => group.id));
      const automaticBonus = data.payrollBonusSetup[range.period] === true && (data.payrollFormulas[payType.id] ?? defaultPayrollFormula).bonus;
      const replacesBonus = automaticBonus || data.payrollBonusSetup[range.period] === false;
      const bonusRecords = automaticBonus ? buildPayrollBonusRecords(data.employees.filter(employee => selectedIds.has(employee.id)), range.period) : [];
      update(current => ({
        ...current,
        payrollBonuses: replacesBonus ? [...bonusRecords, ...current.payrollBonuses.filter(record =>
          record.serviceMonth !== range.period || !selectedIds.has(record.employeeId))] : current.payrollBonuses,
        payrollGroups: [generated, ...current.payrollGroups.flatMap(group => {
          if (!previousIds.has(group.id) || group.status === 'Draft') return [group];
          const rows = group.rows.filter(row => !replaces(row));
          return rows.length ? [{ ...group, rows, employeeIds: rows.map(row => row.employeeId),
            departments: [...new Set(rows.map(row => row.department))] }] : [];
        })],
      }));
      return { id };
    },
    updatePayrollHistory(rows) {
      const { user, role, isRoot } = sessionAccess(latest.current, latestSession.current);
      if (!canManagePayroll() || !canAccessWorkspacePath('payroll/history-update', role, isRoot, user?.employeeId)
        || currentDataAccessPolicy()?.showSalary === false) return staffPermissionError;
      const groups = new Map<string, Extract<PayrollGroup, { status: 'Generated' }>>();
      for (const { groupId, employeeId, patch } of rows) {
        const group = groups.get(groupId) ?? getPayrollGroup(groupId);
        if (typeof group === 'string') return group;
        if (group.status !== 'Generated') return 'Select an unpublished payroll record.';
        const row = group.rows.find(item => item.employeeId === employeeId);
        if (!row || !canChangeEmployee(employeeId, 'payroll')) return staffPermissionError;
        for (const [field, value] of Object.entries(patch)) {
          if (value === undefined || (value === null && ['grossPay', 'overtimePay', 'incomeTax', 'unpaidLeaveDeduction', 'lateDeduction'].includes(field))) continue;
          if (typeof value !== 'number' || (field === 'incomeTax' ? !isPayrollTaxAdjustmentAmount(value)
            : field === 'workingDays' ? !Number.isFinite(value) || value < 0 || value > 366
            : !isPayAmount(field === 'grossPay' ? Math.abs(value) : value))) return 'Enter valid working days and whole MMK amounts.';
        }
        const revised = { ...applyPayrollHistoryPatch(row, patch), historyUpdatedAt: new Date().toISOString() };
        groups.set(groupId, { ...group, rows: group.rows.map(item => item.employeeId === employeeId ? revised : item) });
      }
      if (!groups.size) return 'Select at least one payroll row.';
      update(current => ({ ...current, payrollGroups: current.payrollGroups.map(group => groups.get(group.id) ?? group) }));
      return null;
    },
    savePayrollPeriodWindow(window) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const error = validateFinancialYear(window);
      if (error) return error;
      if (!payrollPeriods(window).length) return 'Choose a start date before the end date.';
      update(current => ({ ...current, payrollPeriodWindow: { startDate: window.startDate, endDate: window.endDate } }));
      return null;
    },
    savePayrollPayType(draft, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const { payrollPayTypes } = latest.current;
      const existing = payrollPayTypes.find(item => item.id === id);
      if (id && !existing) return 'Pay type could not be found.';
      if (existing?.builtIn) return 'A built-in pay type cannot be changed.';
      const code = draft.code.normalize('NFC').trim();
      const name = draft.name.normalize('NFC').trim();
      if (!code || code.length > 35 || !name || name.length > 100) return 'Enter a pay type code and description.';
      if (payrollPayTypes.some(item => item.id !== id && item.code.toLowerCase() === code.toLowerCase())) return 'This pay type code is already in use.';
      const saved = { id: existing?.id ?? crypto.randomUUID(), code, name, ...stampEmployeeRecordDates(existing) };
      update(current => ({ ...current, payrollPayTypes: upsertCatalogType(current.payrollPayTypes, saved, id) }));
      return null;
    },
    removePayrollPayType(id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const { payrollPayTypes, employees, payrollGroups } = latest.current;
      const type = payrollPayTypes.find(item => item.id === id);
      if (!type || type.builtIn) return 'Select a pay type that can be removed.';
      if (employees.some(employee => employee.payTypeId === id) || payrollGroups.some(group => group.payTypeId === id)) {
        return 'This pay type is used by an employee or payroll history.';
      }
      update(current => {
        const payrollFormulas = { ...current.payrollFormulas };
        delete payrollFormulas[id];
        return { ...current, payrollPayTypes: current.payrollPayTypes.filter(item => item.id !== id), payrollFormulas };
      });
      return null;
    },
    savePayrollFormula(payTypeId, formula) {
      if (!canManageWorkspace()) return workspacePermissionError;
      if (!latest.current.payrollPayTypes.some(item => item.id === payTypeId)) return 'Choose an available pay type.';
      const prepared = restorePayrollFormulas({ [payTypeId]: formula })[payTypeId];
      if (!prepared) return 'Enter a valid payroll formula.';
      update(current => ({ ...current, payrollFormulas: { ...current.payrollFormulas, [payTypeId]: prepared } }));
      return null;
    },
    saveSsbRate(draft, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const prepared = prepareSsbRateDraft(draft);
      if (typeof prepared === 'string') return prepared;
      const { ssbRates, organizationCurrencies } = latest.current;
      const existing = ssbRates.find(rate => rate.id === id);
      if (id !== undefined && !existing) return 'SSB rate could not be found.';
      if (existing && existing.currencyId !== prepared.currencyId) return 'Add a separate SSB rate for another currency.';
      if (!organizationCurrencies.some(currency => currency.id === prepared.currencyId)) return 'Choose an available currency.';
      if (ssbRates.some(rate => rate.currencyId === prepared.currencyId && rate.id !== id)) {
        return 'An SSB rate already exists for this currency.';
      }
      const now = new Date().toISOString();
      const rate = { ...prepared, id: existing?.id ?? crypto.randomUUID(),
        createdAt: existing?.createdAt ?? now, updatedAt: existing ? now : undefined };
      update(current => ({ ...current, ssbRates: upsertCatalogType(current.ssbRates, rate, id) }));
      return null;
    },
    removeSsbRates(ids) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const selected = new Set(ids);
      if (!selected.size) return 'Select an SSB rate.';
      const removals = latest.current.ssbRates.filter(rate => selected.has(rate.id));
      if (removals.length !== selected.size) return 'An SSB rate could not be found.';
      update(current => ({ ...current, ssbRates: current.ssbRates.filter(rate => !selected.has(rate.id)) }));
      return null;
    },
    saveTaxRate(draft, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const prepared = prepareTaxRateDraft(draft);
      if (typeof prepared === 'string') return prepared;
      const { taxRates, organizationCurrencies } = latest.current;
      const existing = taxRates.find(rate => rate.id === id);
      if (id !== undefined && !existing) return 'Tax rate could not be found.';
      if (existing && existing.currencyId !== prepared.currencyId) return 'Add a separate tax rate for another currency.';
      if (!organizationCurrencies.some(currency => currency.id === prepared.currencyId)) return 'Choose an available currency.';
      if (taxRates.some(rate => rate.currencyId === prepared.currencyId && rate.id !== id)) {
        return 'A tax rate already exists for this currency.';
      }
      const now = new Date().toISOString();
      const rate = { ...prepared, id: existing?.id ?? crypto.randomUUID(),
        createdAt: existing?.createdAt ?? now, updatedAt: existing ? now : undefined };
      update(current => ({ ...current, taxRates: upsertCatalogType(current.taxRates, rate, id) }));
      return null;
    },
    removeTaxRates(ids) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const selected = new Set(ids);
      if (!selected.size) return 'Select a tax rate.';
      if (latest.current.taxRates.filter(rate => selected.has(rate.id)).length !== selected.size) {
        return 'A tax rate could not be found.';
      }
      update(current => ({ ...current, taxRates: current.taxRates.filter(rate => !selected.has(rate.id)) }));
      return null;
    },
    processNewYearBonus(serviceMonth, coverage) {
      const data = latest.current;
      const { role, user, isRoot } = sessionAccess(data, latestSession.current);
      if (!canManagePayroll() || !canAccessWorkspacePath('payroll/bonus', role, isRoot, user?.employeeId)
        || currentDataAccessPolicy()?.showSalary === false) return staffPermissionError;
      if (!/^\d{4}-\d{2}$/.test(serviceMonth) || !isCalendarDate(`${serviceMonth}-01`)) return 'Choose a service month.';
      if (data.payrollBonusSetup[serviceMonth] === false) return 'New Year Bonus is disabled for the selected month.';
      const departments = new Set(coverage);
      if (!departments.size || [...departments].some(name => !departmentNames.includes(name))) return 'Choose an available department.';
      const eligible = data.employees.filter(employee => departments.has(employee.department) && canChangeEmployee(employee.id, 'payroll')
        && !isPayrollEmployeeRestrictedForSave(employee));
      const records = buildPayrollBonusRecords(eligible, serviceMonth);
      if (!records.length) return 'No eligible staff were found for the selected department and service month.';
      const hasReplacement = new Set(records.map(record => record.id));
      update(current => ({ ...current, payrollBonuses: [...records, ...current.payrollBonuses.filter(record => {
        if (hasReplacement.has(record.id)) return false;
        if (record.serviceMonth !== serviceMonth || !departments.has(record.department)) return true;
        const employee = current.employees.find(item => item.id === record.employeeId);
        return !employee || !canChangeEmployee(employee.id, 'payroll') || isPayrollEmployeeRestrictedForSave(employee);
      })] }));
      return null;
    },
    savePayrollBonusSetup(month, enabled) {
      if (!canManageWorkspace()) return workspacePermissionError;
      if (!isBonusMonth(month) || typeof enabled !== 'boolean') return 'Choose a valid payroll month and payout setting.';
      update(current => ({ ...current, payrollBonusSetup: { ...current.payrollBonusSetup, [month]: enabled } }));
      return null;
    },
    savePayrollTaxAdjustments(from, to, changes) {
      const data = latest.current;
      const { user, role, isRoot } = sessionAccess(data, latestSession.current);
      if (!canManagePayroll() || !canAccessWorkspacePath('payroll/tax-adjustment', role, isRoot, user?.employeeId)
        || currentDataAccessPolicy()?.showSalary === false) return staffPermissionError;
      if (!payrollPeriods(data.payrollPeriodWindow ?? data.financialYear ?? demoPayrollWindow)
        .some(period => period.from === from && period.to === to)) return 'Choose an available payroll period.';
      const changed = new Set<string>();
      const entries: PayrollTaxAdjustment[] = [];
      for (const { employeeId, amount, remark } of changes) {
        const employee = data.employees.find(item => item.id === employeeId);
        if (!employee || !canChangeEmployee(employeeId, 'payroll') || isPayrollEmployeeRestrictedForSave(employee)) return staffPermissionError;
        if (changed.has(employeeId) || (amount !== null && !isPayrollTaxAdjustmentAmount(amount))
          || remark.length > payrollTaxAdjustmentRemarkLimit) return 'Review the tax amounts and remarks.';
        changed.add(employeeId);
        if (amount !== null) entries.push({ employeeId, from, to, amount, remark: remark.trim() });
      }
      if (!changed.size) return 'Make a change before saving.';
      update(current => ({ ...current, payrollTaxAdjustments: [
        ...entries, ...current.payrollTaxAdjustments.filter(entry => entry.from !== from || entry.to !== to || !changed.has(entry.employeeId)),
      ] }));
      return null;
    },
    publishPayrollGroup(id) {
      const group = getPayrollGroup(id);
      if (typeof group === 'string') return group;
      if (group.status === 'Published') return null;
      if (group.status !== 'Generated' || !group.rows.length) return 'Generate payroll before publishing payslips.';
      if (group.rows.some(row => !canChangeEmployee(row.employeeId, 'payroll'))) return staffPermissionError;
      const published: PayrollGroup = { ...group, status: 'Published', publishedAt: new Date().toISOString() };
      const current = latest.current;
      const next = { ...current, payrollGroups: current.payrollGroups.map(item => item.id === id ? published : item) };
      try {
        localStorage.setItem(KEY, serializeWorkspace(next));
        storedData.current = next;
      } catch { return 'Payslips could not be published because browser storage is unavailable.'; }
      update(() => next);
      toast('Payslips published.');
      return null;
    },
    saveEmployeeClassType(name, overtimeRate, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      if (overtimeRate !== null && !isPayAmount(overtimeRate)) {
        return 'Enter a whole-number overtime rate from 0 to 1,000,000,000 MMK per hour.';
      }
      const option = prepareCatalogType(latest.current.employeeClassTypes, name, employeeCatalogs.employeeClassTypes.title, 'A', id);
      if (typeof option === 'string') return option;
      update(current => ({ ...current, employeeClassTypes: upsertCatalogType(current.employeeClassTypes, { ...option, overtimeRate }, id) }));
      return null;
    },
    removeEmployeeClassType: id => removeEmployeeOption('employeeClassTypes', id),
    saveEmployeeCode(catalog, values, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const { employeeCodeRecords } = latest.current;
      const existing = id === undefined ? undefined : employeeCodeRecords[catalog].find(item => item.id === id);
      if (id !== undefined && !existing) return 'This code record could not be found.';
      const recordId = existing?.id ?? crypto.randomUUID();
      const draft = isNameOnlyEmployeeCatalog(catalog) ? { ...values, code: existing?.code ?? recordId } : values;
      const prepared = prepareEmployeeCode(catalog, employeeCodeRecords, draft, id);
      if (typeof prepared === 'string') return prepared;
      if (catalog === 'position' && existing && prepared.name !== existing.name && isPositionAssigned(existing)) {
        return 'Move employees to another position before changing this position’s description.';
      }
      if (catalog === 'bank-branches' && existing && prepared.bankId && latest.current.employees.some(({ bankAccount }) =>
        bankAccount?.branchId === existing.id && bankAccount.bankId !== prepared.bankId)) {
        return 'Update the employees’ bank accounts before changing the bank for this branch.';
      }
      const item = {
        ...prepared,
        id: recordId,
        ...stampEmployeeRecordDates(existing),
      };
      update(current => ({
        ...current,
        employees: catalog === 'bank' && existing && item.name !== existing.name
          ? current.employees.map(employee => employee.bankAccount?.bankId === item.id
            ? { ...employee, bankAccount: { ...employee.bankAccount, bankName: item.name } }
            : employee)
          : current.employees,
        trainingRecords: catalog === 'training-type' && existing && item.name !== existing.name
          ? current.trainingRecords.map(record => record.trainingType === existing.name
            ? { ...record, trainingType: item.name }
            : record)
          : current.trainingRecords,
        employeeCodeRecords: {
          ...current.employeeCodeRecords,
          [catalog]: upsertCatalogType(current.employeeCodeRecords[catalog], item, id),
        },
      }));
      return null;
    },
    removeEmployeeCode(catalog, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const { employees, employeeCodeRecords } = latest.current;
      const item = employeeCodeRecords[catalog].find(record => record.id === id);
      if (!item) return 'This code record could not be found.';
      if (catalog === 'position' && isPositionAssigned(item)) {
        return 'Move employees to another position before removing this position.';
      }
      if (catalog === 'position' && Object.values(latest.current.userAccountOverrides)
        .some(account => account.dataAccessPolicy?.restrictedPayrollPositions.includes(id))) {
        return 'Remove this position from user payroll restrictions before deleting it.';
      }
      if (catalog === 'grade' && employees.some(employee => employee.gradeCodeId === id)) {
        return 'Remove this grade from employee profiles before deleting it.';
      }
      if (catalog === 'level' && employeeCodeRecords.position.some(position => position.levelId === id)) {
        return 'Remove this level from positions before deleting it.';
      }
      if ((catalog === 'nationality' && employees.some(employee => employee.nationalityId === id))
        || (catalog === 'card-type' && employees.some(employee => employee.cardTypeId === id))) {
        return 'Remove or reassign this code in employee profiles before deleting it.';
      }
      if (catalog === 'occupation' && employees.some(employee => employee.familyMembers?.some(member => member.occupationId === id))) {
        return 'Remove or reassign this occupation in family records before deleting it.';
      }
      if (catalog === 'bank' && employeeCodeRecords['bank-branches'].some(branch => branch.bankId === id)) {
        return 'Remove or reassign this bank’s branches before deleting it.';
      }
      if ((catalog === 'bank' && employees.some(employee => employee.bankAccount?.bankId === id))
        || (catalog === 'bank-account-type' && employees.some(employee => employee.bankAccount?.accountTypeId === id))
        || (catalog === 'bank-branches' && employees.some(employee => employee.bankAccount?.branchId === id))) {
        return 'Remove or reassign this code in employee bank accounts before deleting it.';
      }
      if (catalog === 'course' && latest.current.trainingRecords.some(record => record.courseId === id)) {
        return 'Remove or reassign this course in training records before deleting it.';
      }
      if (catalog === 'training-type' && latest.current.trainingRecords.some(record => record.trainingType === item.name)) {
        return 'Remove or reassign this type in training records before deleting it.';
      }
      if (catalog === 'property-type' && employees.some(employee => employeeAssets(employee).some(asset => asset.propertyTypeId === id))) {
        return 'Remove or reassign this property type in asset records before deleting it.';
      }
      if (staffOperationsUseCode(latest.current.staffOperations, catalog, id)) {
        return 'This code is used in staff records. Reassign it before deleting it.';
      }
      update(current => ({
        ...current,
        employeeCodeRecords: {
          ...current.employeeCodeRecords,
          [catalog]: current.employeeCodeRecords[catalog].filter(record => record.id !== id),
        },
      }));
      return null;
    },
    saveEmployeeRace: (name, id, code) => saveEmployeeOption('employeeRaces', name, id, code),
    removeEmployeeRace: id => removeEmployeeOption('employeeRaces', id),
    saveStaffOperation(register, employeeId, values, id) {
      const current = latest.current;
      const activities = register === 'activities';
      if (activities ? !canManageWorkspace() : !canChangeEmployee(employeeId, 'employees')) return staffPermissionError;
      if (!activities && !isWorkExperienceSampleStaff(register, employeeId)
        && !current.employees.some(employee => employee.id === employeeId)) return 'Select an existing employee.';
      const previous = id === undefined ? undefined : current.staffOperations.find(item => item.register === register && item.id === id);
      if (id !== undefined && !previous) return 'This staff record could not be found.';
      if (previous?.employeeId && !canChangeEmployee(previous.employeeId, 'employees')) return staffPermissionError;
      const canEditPreviousPay = register !== 'work-experience'
        || sessionAccess(current, latestSession.current).user?.dataAccessPolicy.showSalary === true;
      const details = prepareStaffOperation(register, canEditPreviousPay ? values : { ...values, basicPay: '' },
        current.employeeCodeRecords, current.payrollAllowanceTypes, previous?.details);
      if (typeof details === 'string') return details;
      if (!canEditPreviousPay && previous?.details.basicPay !== undefined) details.basicPay = previous.details.basicPay;
      const record: StaffOperationRecord = {
        id: id ?? profileDraftStepId ?? crypto.randomUUID(), register, employeeId: activities ? null : employeeId, details,
        ...stampEmployeeRecordDates(previous),
      };
      if (!previous && profileDraftStepId && current.staffOperations.some(item => item.id === record.id)) {
        return 'This staff record already exists.';
      }
      update(data => ({
        ...data,
        staffOperations: previous ? data.staffOperations.map(item => item.id === id ? record : item) : [record, ...data.staffOperations],
      }));
      return null;
    },
    removeStaffOperation(register, id) {
      const record = latest.current.staffOperations.find(item => item.register === register && item.id === id);
      if (!record) return 'This staff record could not be found.';
      if (record.employeeId === null ? !canManageWorkspace() : !canChangeEmployee(record.employeeId, 'employees')) return staffPermissionError;
      update(data => ({ ...data, staffOperations: data.staffOperations.filter(item => item.id !== id) }));
      return null;
    },
    saveEmployeeReligion: (name, id, code) => saveEmployeeOption('employeeReligions', name, id, code),
    removeEmployeeReligion: id => removeEmployeeOption('employeeReligions', id),
    saveMedicalCheckup({ employeeId, checkup, appointment, status, remark }, id) {
      const current = latest.current;
      if (!canChangeEmployee(employeeId, 'employees')) return staffPermissionError;
      const existing = id === undefined ? undefined : current.medicalCheckups.find(record => record.id === id);
      if (existing && !canChangeEmployee(existing.employeeId, 'employees')) return staffPermissionError;
      if (id !== undefined && !existing) return 'Medical checkup could not be found.';
      if (!current.employees.some(employee => employee.id === employeeId)) return 'Select an existing employee.';
      const description = checkup.trim();
      const notes = remark?.trim() ?? existing?.remark ?? '';
      if (!description) return 'Enter a checkup type.';
      if (!isCalendarDate(appointment)) return 'Enter a valid appointment date.';
      if (!medicalCheckupStatuses.includes(status)) return 'Select a checkup status.';
      if (notes.length > 500) return 'Use up to 500 characters for the remark.';
      const record: MedicalCheckup = { id: id ?? crypto.randomUUID(), employeeId, checkup: description, appointment, status,
        remark: notes || undefined,
        ...stampEmployeeRecordDates(existing) };
      update(data => ({
        ...data,
        medicalCheckups: id === undefined
          ? [record, ...data.medicalCheckups]
          : data.medicalCheckups.map(existing => existing.id === id ? record : existing),
      }));
      return null;
    },
    removeMedicalCheckup(id) {
      const existing = latest.current.medicalCheckups.find(record => record.id === id);
      if (!existing) return 'Medical checkup could not be found.';
      if (!canChangeEmployee(existing.employeeId, 'employees')) return staffPermissionError;
      update(data => ({ ...data, medicalCheckups: data.medicalCheckups.filter(record => record.id !== id) }));
      return null;
    },
    scheduleMedicalReview(cutoff, employeeIds) {
      const data = latest.current;
      const candidates = new Set(medicalReviewCandidates(data.employees, data.medicalCheckups, cutoff).map(employee => employee.id));
      const unique = [...new Set(employeeIds)];
      if (!unique.length) return 'Select at least one employee for the medical review.';
      if (unique.some(id => !candidates.has(id) || !canChangeEmployee(id, 'employees'))) {
        return 'One or more selected employees are no longer eligible for this review.';
      }
      const records: MedicalCheckup[] = unique.map(employeeId => ({
        id: crypto.randomUUID(), employeeId, checkup: 'Service medical checkup', appointment: cutoff, status: 'Scheduled',
        ...stampEmployeeRecordDates(),
      }));
      update(current => ({ ...current, medicalCheckups: [...records, ...current.medicalCheckups] }));
      return null;
    },
    saveTrainingRecord({ employeeId, course, courseId, trainingType, status, date, hours }, id) {
      const current = latest.current;
      if (!canChangeEmployee(employeeId, 'employees')) return staffPermissionError;
      const existing = id === undefined ? undefined : current.trainingRecords.find(record => record.id === id);
      if (existing && !canChangeEmployee(existing.employeeId, 'employees')) return staffPermissionError;
      if (id !== undefined && !existing) return 'Training record could not be found.';
      if (!current.employees.some(employee => employee.id === employeeId)) return 'Select an existing employee.';
      const catalogCourse = courseId ? current.employeeCodeRecords.course.find(item => item.id === courseId) : undefined;
      if (courseId && !catalogCourse) return 'Select an existing course.';
      const values: TrainingDraft = { employeeId, course: course.trim() || catalogCourse?.name || '', courseId: catalogCourse?.id,
        trainingType, status, date: date || undefined, hours };
      const error = validateTrainingRecord(values, current.employeeCodeRecords['training-type']);
      if (error) return error;
      const record: TrainingRecord = { ...values, id: id ?? crypto.randomUUID(), ...stampEmployeeRecordDates(existing) };
      update(data => ({
        ...data,
        trainingRecords: id === undefined
          ? [record, ...data.trainingRecords]
          : data.trainingRecords.map(existing => existing.id === id ? record : existing),
      }));
      return null;
    },
    importTrainingRecords(rows) {
      if (!rows.length || rows.length > trainingImportLimit) return { added: 0, skipped: 0, error: 'Choose 1 to 1,000 training records.' };
      const data = latest.current;
      const employeeIds = new Set(data.employees.map(employee => employee.id));
      const knownKeys = new Set(data.trainingRecords.map(trainingRecordKey));
      const records: TrainingRecord[] = [];
      for (const row of rows) {
        if (!employeeIds.has(row.employeeId) || !canChangeEmployee(row.employeeId, 'employees')) {
          return { added: 0, skipped: 0, error: 'Choose employees in your staff scope.' };
        }
        const error = validateTrainingRecord(row, data.employeeCodeRecords['training-type']);
        if (error) return { added: 0, skipped: 0, error };
        if (row.courseId && !data.employeeCodeRecords.course.some(course => course.id === row.courseId)) {
          return { added: 0, skipped: 0, error: 'Choose an existing course.' };
        }
        const key = trainingRecordKey(row);
        if (knownKeys.has(key)) continue;
        knownKeys.add(key);
        records.push({ ...row, course: row.course.trim(), id: crypto.randomUUID(), ...stampEmployeeRecordDates() });
      }
      if (records.length) update(current => ({ ...current, trainingRecords: [...records, ...current.trainingRecords] }));
      return { added: records.length, skipped: rows.length - records.length };
    },
    removeTrainingRecord(id) {
      const existing = latest.current.trainingRecords.find(record => record.id === id);
      if (!existing) return 'Training record could not be found.';
      if (!canChangeEmployee(existing.employeeId, 'employees')) return staffPermissionError;
      update(data => ({ ...data, trainingRecords: data.trainingRecords.filter(record => record.id !== id) }));
      return null;
    },
    saveContractAlert({ employeeId, starts, expires, status }, id) {
      const current = latest.current;
      if (!canChangeEmployee(employeeId, 'employees')) return staffPermissionError;
      if (id !== undefined && !canManageWorkspace()) {
        const existing = current.contractAlerts.find(record => record.id === id);
        if (existing && !canChangeEmployee(existing.employeeId, 'employees')) return staffPermissionError;
      }
      if (id !== undefined && !current.contractAlerts.some(record => record.id === id)) return 'Contract alert could not be found.';
      if (!current.employees.some(employee => employee.id === employeeId)) return 'Select an existing employee.';
      if (current.contractAlerts.some(record => record.employeeId === employeeId && record.id !== id)) {
        return 'This employee already has a contract alert.';
      }
      if (!isCalendarDate(expires)) return 'Enter a valid expiry date.';
      if (starts && (!isCalendarDate(starts) || starts > expires)) return 'Choose a start date on or before the expiry date.';
      if (!contractAlertStatuses.includes(status)) return 'Select a contract status.';
      const record: ContractAlert = { id: id ?? crypto.randomUUID(), employeeId, starts: starts || undefined, expires, status };
      update(data => ({
        ...data,
        contractAlerts: id === undefined
          ? [record, ...data.contractAlerts]
          : data.contractAlerts.map(existing => existing.id === id ? record : existing),
      }));
      return null;
    },
    removeContractAlert(id) {
      const existing = latest.current.contractAlerts.find(record => record.id === id);
      if (!existing) return 'Contract alert could not be found.';
      if (!canChangeEmployee(existing.employeeId, 'employees')) return staffPermissionError;
      update(data => ({ ...data, contractAlerts: data.contractAlerts.filter(record => record.id !== id) }));
      return null;
    },
    saveFinancialYear({ startDate, endDate }) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const financialYear = { startDate, endDate };
      const error = validateFinancialYear(financialYear);
      if (error) return error;
      updateWithAdminEvent('financial-year-saved', current => {
        const previous = current.financialYear;
        const reviews = current.organizationYearEndReviews;
        const keepPrevious = previous && !sameFinancialYear(previous, financialYear) && !reviews.some(item => sameFinancialYear(item, previous));
        return { ...current, financialYear, organizationYearEndReviews: keepPrevious ? [previous, ...reviews] : reviews };
      });
      return null;
    },
    saveAttendanceHoliday(draft, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const { attendanceHolidays } = latest.current;
      const prepared = prepareAttendanceHoliday(draft);
      if (typeof prepared === 'string') return prepared;
      const existing = attendanceHolidays.find(holiday => holiday.id === id);
      if (id !== undefined && !existing) return 'Holiday could not be found.';
      const key = attendanceHolidayKey(prepared);
      if (attendanceHolidays.some(holiday => holiday.id !== id && attendanceHolidayKey(holiday) === key)) {
        return 'This holiday already exists on that date.';
      }
      const holiday = { ...prepared, id: id ?? crypto.randomUUID(), ...stampEmployeeRecordDates(existing) };
      update(current => ({ ...current, attendanceHolidays: upsertCatalogType(current.attendanceHolidays, holiday, id) }));
      return null;
    },
    importAttendanceHolidays(rows) {
      if (!canManageWorkspace()) return { added: 0, skipped: 0, error: workspacePermissionError };
      const knownKeys = new Set(latest.current.attendanceHolidays.map(attendanceHolidayKey));
      const additions: AttendanceHoliday[] = [];
      const createdAt = new Date().toISOString();
      for (const row of rows) {
        const prepared = prepareAttendanceHoliday(row);
        if (typeof prepared === 'string') return { added: 0, skipped: 0, error: prepared };
        const key = attendanceHolidayKey(prepared);
        if (knownKeys.has(key)) continue;
        knownKeys.add(key);
        additions.push({ ...prepared, id: crypto.randomUUID(), createdAt });
      }
      if (additions.length) {
        update(current => ({ ...current, attendanceHolidays: [...current.attendanceHolidays, ...additions] }));
      }
      return { added: additions.length, skipped: rows.length - additions.length };
    },
    removeAttendanceHoliday(id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      if (!latest.current.attendanceHolidays.some(holiday => holiday.id === id)) return 'Holiday could not be found.';
      update(current => ({ ...current, attendanceHolidays: current.attendanceHolidays.filter(holiday => holiday.id !== id) }));
      return null;
    },
    saveAttendanceShift({ name, startTime, endTime, workingDays, fullDay }, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const shift = prepareCatalogType(latest.current.attendanceShifts, name, 'Shift', 'A', id);
      if (typeof shift === 'string') return shift;
      if (!isShiftTime(startTime) || !isShiftTime(endTime)) return 'Enter valid shift start and end times.';
      if (fullDay ? startTime !== endTime : startTime === endTime) {
        return fullDay ? 'Set the same start and end time for a 24-hour shift.' : 'Choose different start and end times, or select 24-hour shift.';
      }
      const days = normalizeShiftWorkingDays(workingDays);
      if (!days) return 'Select at least one valid working day.';
      const namedShift = { ...shift, startTime, endTime, workingDays: days, fullDay: fullDay || undefined };
      update(current => ({ ...current, attendanceShifts: upsertCatalogType(current.attendanceShifts, namedShift, id) }));
      return null;
    },
    removeAttendanceShift(id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const { attendanceShifts, employees } = latest.current;
      if (!attendanceShifts.some(shift => shift.id === id)) return 'Shift could not be found.';
      if (employees.some(employee => employee.shift === id || Object.values(employee.shiftSchedule ?? {}).includes(id))) {
        return 'Reassign employees before removing this shift.';
      }
      if (latest.current.attendanceSetup.rules.some(rule => rule.shiftId === id)) return 'Remove this shift’s attendance rule before deleting the shift.';
      update(current => ({ ...current, attendanceShifts: current.attendanceShifts.filter(shift => shift.id !== id) }));
      return null;
    },
    saveAttendancePeriod(draft) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const windows = attendanceMonthWindows(draft);
      if (!windows.length) return 'Choose a valid start date before the end date.';
      const recordedAt = new Date().toISOString();
      const windowKey = ({ startDate, endDate }: AttendanceDateWindow) => `${startDate}:${endDate}`;
      update(current => {
        const { periods } = current.attendanceSetup;
        const saved = new Set(periods.map(windowKey));
        const additions = windows.filter(window => !saved.has(windowKey(window)))
          .map(window => ({ ...window, id: crypto.randomUUID(), createdAt: recordedAt }));
        return { ...current, attendanceSetup: { ...current.attendanceSetup, periodWindow: draft, periods: [...periods, ...additions] } };
      });
      return null;
    },
    saveAttendanceRule(draft, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      if (!latest.current.attendanceShifts.some(shift => shift.id === draft.shiftId)) return 'Choose an existing shift.';
      if (!validAttendanceRule(draft)) return 'Enter at least one valid attendance threshold.';
      const { rules } = latest.current.attendanceSetup;
      const existing = rules.find(rule => rule.id === id);
      if (id !== undefined && !existing) return 'Attendance rule could not be found.';
      if (rules.some(rule => rule.id !== id && rule.shiftId === draft.shiftId)) return 'An attendance rule already exists for this shift.';
      const now = new Date().toISOString();
      const rule = existing ? { ...existing, ...draft, updatedAt: now } : { ...draft, id: crypto.randomUUID(), createdAt: now };
      update(current => ({ ...current, attendanceSetup: { ...current.attendanceSetup, rules: existing
        ? current.attendanceSetup.rules.map(item => item.id === id ? rule : item)
        : [...current.attendanceSetup.rules, rule] } }));
      return null;
    },
    removeAttendanceRule(id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      if (!latest.current.attendanceSetup.rules.some(rule => rule.id === id)) return 'Attendance rule could not be found.';
      update(current => ({ ...current, attendanceSetup: { ...current.attendanceSetup, rules: current.attendanceSetup.rules.filter(rule => rule.id !== id) } }));
      return null;
    },
    saveLeaveEntitlement(draft, id) {
      const workspace = latest.current;
      const { leaveEntitlements } = workspace.attendanceSetup;
      const existing = leaveEntitlements.find(record => record.id === id);
      if (id && !existing) return 'Leave entitlement could not be found.';
      if (existing && existing.employeeId !== draft.employeeId) return 'The employee cannot be changed on a saved entitlement.';
      if (!canChangeEmployee(draft.employeeId, 'leave')) return staffPermissionError;
      if (!workspace.employees.some(employee => employee.id === draft.employeeId)) return 'Choose an existing employee.';
      if (!workspace.leaveTypes.some(type => type.id === draft.leaveTypeId)) return 'Choose an existing leave type.';
      if (!validAttendanceWindow(draft)) return 'Choose a valid entitlement start and end date.';
      if (!validLeaveEntitlementDays(draft.entitlementDays)) return 'Enter a non-negative number of entitlement days.';
      if (leaveEntitlements.some(item => item.id !== id && item.employeeId === draft.employeeId && item.leaveTypeId === draft.leaveTypeId
        && item.startDate <= draft.endDate && item.endDate >= draft.startDate)) {
        return 'This entitlement overlaps a saved window for the same employee and leave type.';
      }
      const now = new Date().toISOString();
      const entitlement = existing ? { ...existing, ...draft, updatedAt: now } : { ...draft, id: crypto.randomUUID(), createdAt: now };
      update(current => ({ ...current, attendanceSetup: { ...current.attendanceSetup, leaveEntitlements: existing
        ? current.attendanceSetup.leaveEntitlements.map(record => record.id === id ? entitlement : record)
        : [entitlement, ...current.attendanceSetup.leaveEntitlements] } }));
      return null;
    },
    removeLeaveEntitlements(ids) {
      const selected = new Set(ids);
      const records = latest.current.attendanceSetup.leaveEntitlements.filter(record => selected.has(record.id));
      if (!selected.size || records.length !== selected.size) return 'Select existing leave entitlements to delete.';
      if (records.some(record => !canChangeEmployee(record.employeeId, 'leave'))) return staffPermissionError;
      update(current => ({ ...current, attendanceSetup: { ...current.attendanceSetup,
        leaveEntitlements: current.attendanceSetup.leaveEntitlements.filter(record => !selected.has(record.id)) } }));
      return null;
    },
    saveDriverAttendanceImport(filename, rows) {
      if (!canManageWorkspace()) return workspacePermissionError;
      if (!/\.xlsx?$/i.test(filename) || filename.length > 255) return 'Choose an Excel .xls or .xlsx workbook with a valid file name.';
      const current = latest.current;
      const drivers = new Map(current.employees.filter(isDriver).map(employee => [employee.id, employee]));
      const shifts = new Set(current.attendanceShifts.map(shift => shift.id));
      if (!rows.length || rows.length > driverAttendanceRowLimit) return 'Import between 1 and 1,000 attendance rows.';
      if (rows.some(row => !validDriverAttendanceRow(row) || !drivers.has(row.employeeId))) return 'Upload valid attendance rows for staff with a Driver position.';
      if (rows.some(row => row.shiftId && !shifts.has(row.shiftId))) return 'Use a shift code from Attendance Setup.';
      const savedRows = rows.map(row => ({ ...row,
        shiftId: driverAttendanceShift(row, drivers.get(row.employeeId)!, current.attendanceShifts) || undefined,
      }));
      if (new Set(savedRows.map(driverAttendanceRowKey)).size !== rows.length) return 'Use one row per driver, shift, and date.';
      const namedDays = new Set(savedRows.filter(row => row.shiftId).map(attendanceDayKey));
      if (savedRows.some(row => !row.shiftId && namedDays.has(attendanceDayKey(row)))) return 'Enter a Shift Code for every shift on a day with multiple rows.';
      const batch = { id: crypto.randomUUID(), filename, rows: savedRows, createdAt: new Date().toISOString() };
      update(current => ({ ...current, attendanceSetup: { ...current.attendanceSetup, driverImports: [batch, ...current.attendanceSetup.driverImports] } }));
      return null;
    },
    processAttendanceDayEnd(window, department, companyId) {
      if (!canManageWorkspace()) return workspacePermissionError;
      if (!validAttendanceWindow(window)) return 'Choose a valid start and end date.';
      const current = latest.current;
      if (!current.organizationGroups.some(group => group.kind === 'company' && group.id === companyId)) return 'Choose an available company.';
      const companyDepartments = new Set(current.organization.filter(unit => companyForDepartment(current.organizationGroups, unit)?.id === companyId)
        .map(unit => unit.name));
      if (department !== allAttendanceDepartments && !companyDepartments.has(department)) {
        return 'Choose an available department.';
      }
      const employees = current.employees.filter(employee => companyDepartments.has(employee.department));
      const prepared = prepareAttendanceDayEnd(window, department, {
        employees, shifts: current.attendanceShifts,
        attendance: getAttendanceRecords(employees, current.attendanceShifts, current.attendanceRequests),
        corrections: current.attendanceRequests, imports: current.attendanceSetup.driverImports, leaves: current.leaves,
      });
      if (!prepared.length) return 'No attendance records match this department and date range.';
      const published = publishAttendanceDayEndRecords(current.attendanceDayEndRecords, prepared);
      if (!published.count) return 'All matching attendance entries have already been reviewed.';
      update(data => ({ ...data, attendanceDayEndRecords: published.records }));
      return published.count;
    },
    saveAttendanceDayEndReview(id, review) {
      if (!canManageWorkspace()) return workspacePermissionError;
      if (review.decision !== 'Approved' && review.decision !== 'Returned') return 'Choose a review decision.';
      const current = latest.current;
      const entry = current.attendanceDayEndRecords.find(record => record.id === id);
      if (!entry) return 'Attendance entry could not be found.';
      const shift = current.attendanceShifts.find(item => item.id === entry.shiftId);
      const result = reviewAttendanceDayEndRecord(entry, review, shift);
      if (typeof result === 'string') return result;
      update(data => ({ ...data, attendanceDayEndRecords: data.attendanceDayEndRecords.map(record => record.id === id ? result : record) }));
      return null;
    },
    saveApproverGroup({ code, name, workflow, departments, classType, approverIds, sequential }, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const current = latest.current;
      const existing = current.approverGroups.find(group => group.id === id);
      if (id !== undefined && !existing) return 'Approver group could not be found.';

      const cleanCode = normalizeDepartmentName(code);
      const cleanName = normalizeDepartmentName(name);
      if (!cleanCode) return 'Enter a group code.';
      if (!cleanName) return 'Enter a group name.';
      if (!approvalWorkflows.includes(workflow)) return 'Select Leave or Overtime.';
      if (classType && !current.employeeClassTypes.some(type => type.id === classType)) return 'Select an existing employee class.';

      const departmentNames = new Set(current.organization.map(department => department.name));
      if (!departments.length || departments.some(department => !departmentNames.has(department))) {
        return 'Select at least one existing department.';
      }
      const coverage = new Set(departments);
      if (coverage.size !== departments.length) return 'Select each department once.';

      const employeeIds = new Set(current.employees.map(employee => employee.id));
      if (!approverIds.length || approverIds.some(approverId => !employeeIds.has(approverId))) {
        return 'Select at least one existing employee as an approver.';
      }
      if (new Set(approverIds).size !== approverIds.length) return 'Select each approver once.';

      const related = current.approverGroups.filter(group => group.id !== id && group.workflow === workflow);
      const codeKey = cleanCode.toLowerCase();
      if (related.some(group => normalizeDepartmentName(group.code).toLowerCase() === codeKey)) {
        return 'This group code is already used for the selected workflow.';
      }
      const overlapping = related.find(group => group.classType === classType && group.departments.some(department => coverage.has(department)));
      if (overlapping) {
        const department = overlapping.departments.find(name => coverage.has(name));
        return `${overlapping.name} already covers ${department} for this workflow and employee class.`;
      }

      const group: ApproverGroup = {
        id: existing?.id ?? crypto.randomUUID(),
        code: cleanCode, name: cleanName, workflow, departments: [...departments], classType, approverIds: [...approverIds],
        ...(workflow === 'Overtime' && sequential === true ? { sequential: true } : {}),
        createdAt: existing ? existing.createdAt : new Date().toISOString(),
      };
      update(data => ({
        ...data,
        approverGroups: existing
          ? data.approverGroups.map(item => item.id === id ? group : item)
          : [group, ...data.approverGroups],
      }));
      return null;
    },
    removeApproverGroup(id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      if (!latest.current.approverGroups.some(group => group.id === id)) return 'Approver group could not be found.';
      update(data => ({ ...data, approverGroups: data.approverGroups.filter(group => group.id !== id) }));
      return null;
    },
    saveLeaveType({ name, annualDays, carryoverDays, carryoverExpiresOn, setup }, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const { leaveTypes } = latest.current;
      const type = prepareCatalogType(leaveTypes, name, 'Leave type', 'A', id);
      if (typeof type === 'string') return type;
      const existing = leaveTypes.find(item => item.id === id);
      const configured = setup ? prepareLeaveTypeSetup(setup) : existing?.setup;
      if (typeof configured === 'string') return configured;
      if (configured && leaveTypes.some(item => item.id !== id && getLeaveTypeSetup(item).code.toLowerCase() === configured.code.toLowerCase())) {
        return 'A leave type with this code already exists.';
      }
      const expiry = carryoverExpiresOn ?? existing?.carryoverExpiresOn ?? DEFAULT_CARRYOVER_EXPIRY;
      const limits = { annualDays: { ...annualDays }, carryoverDays, carryoverExpiresOn: expiry };
      const limitError = validateLeaveTypeLimits(limits);
      if (limitError) return limitError;
      update(current => ({
        ...current,
        leaveTypes: upsertCatalogType(current.leaveTypes, { ...type, ...limits, setup: configured, ...stampEmployeeRecordDates(existing) }, id),
        leaves: existing && existing.name !== type.name
          ? current.leaves.map(request => !request.leaveTypeId && leaveRequestMatchesType(request, existing)
            ? { ...request, leaveTypeId: existing.id }
            : request)
          : current.leaves,
      }));
      return null;
    },
    removeLeaveType(id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const type = latest.current.leaveTypes.find(item => item.id === id);
      if (!type) return 'Leave type could not be found.';
      if (latest.current.leaves.some(request => leaveRequestMatchesType(request, type))) {
        return 'This leave type is used in existing requests. Edit its settings to keep the request history.';
      }
      if (latest.current.attendanceSetup.leaveEntitlements.some(record => record.leaveTypeId === id)) return 'Remove this leave type’s entitlement records before deleting it.';
      update(current => ({ ...current, leaveTypes: current.leaveTypes.filter(item => item.id !== id) }));
      return null;
    },
    saveLeaveRules(rules) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const error = validateLeaveRules(rules);
      if (error) return error;
      update(current => ({ ...current, leaveRules: { ...rules } }));
      return null;
    },
    saveLeaveRequest(draft, id) {
      const { employeeId, handoverId, leaveTypeId, from, to, period } = draft;
      if (!canChangeEmployee(employeeId, 'leave', 'request')) return { error: staffPermissionError };
      const current = latest.current;
      const { employees, leaveTypes, leaves, leaveRules, attendanceShifts, attendanceDayEndRecords } = current;
      const existing = id ? leaves.find(request => request.id === id) : undefined;
      if (id && (!existing || existing.employeeId !== employeeId || existing.status !== 'Pending')) {
        return { error: 'Only pending requests for this employee can be edited.' };
      }
      const employee = employees.find(person => person.id === employeeId);
      const handover = employees.find(person => person.id === handoverId);
      const type = leaveTypes.find(item => item.id === leaveTypeId);
      const reason = draft.reason.trim();
      if (!employee || !handover || !type || !reason) return { error: 'Complete the employee, leave type, dates, handover, and reason fields.' };
      if (!isCalendarDate(from) || !isCalendarDate(to)) return { error: 'Enter valid start and end dates.' };
      if (to < from) return { error: 'The end date must be on or after the start date.' };
      if (!leavePeriods.includes(period)) return { error: 'Select a leave period.' };
      const days = getLeaveRequestDays(from, to, period);
      if (!days) return { error: 'A half-day request must start and end on the same date.' };
      if (employeeId === handoverId) return { error: 'Select another employee as the handover person.' };
      if (handover.employmentEndedOn) return { error: 'Select an active employee as the handover person.' };
      if (reason.length > 1000) return { error: 'Use 1,000 characters or fewer for the leave reason.' };
      const otherRequests = existing ? leaves.filter(leave => leave.id !== existing.id) : leaves;
      if (otherRequests.some(leave => leave.employeeId === employeeId && leave.status !== 'Rejected' && leave.from <= to && leave.to >= from)) {
        return { error: 'This employee already has a pending or approved request during these dates. Choose another date range.' };
      }
      const changedDates = !existing || existing.from !== from || existing.to !== to || existing.period !== period;
      const changedType = !existing || !leaveRequestMatchesType(existing, type);
      if (changedDates || changedType) {
        const problem = validateLeaveTypeEligibility(type, employee, period);
        if (problem) return { error: problem };
      }
      if (changedDates) {
        const halfDayError = validateHalfDayLeave(draft, employee, leaveRules, attendanceShifts, new Date(), attendanceDayEndRecords);
        if (halfDayError) return { error: halfDayError };
      }
      const certificate = draft.certificate === undefined ? existing?.certificate : restoreLeaveCertificate(draft.certificate);
      if (draft.certificate && !certificate) return { error: 'Choose a valid certificate file up to 1 MB.' };

      const nextNumber = leaves.reduce((highest, leave) => {
        const match = /^LR-(\d+)$/.exec(leave.id);
        return match ? Math.max(highest, Number(match[1])) : highest;
      }, 0) + 1;
      const sameHandover = existing?.handoverId ? existing.handoverId === handoverId : existing?.handover === handover.name;
      const request: LeaveRequest = {
        ...existing, id: existing?.id ?? `LR-${String(nextNumber).padStart(4, '0')}`,
        employeeId, leaveTypeId, type: type.name, from, to, days, period,
        handoverId, handover: handover.name, handoverRemark: sameHandover ? existing?.handoverRemark : undefined, reason, status: 'Pending',
        certificate,
        shift: changedDates ? attendanceShifts.find(shift => shift.id === employeeShiftForDate(employee, from, attendanceShifts))?.name : existing?.shift,
        ...(existing ? { updatedAt: new Date().toISOString() } : { createdAt: new Date().toISOString() }),
      };
      if (changedDates || changedType) {
        const allowanceError = validateLeaveAllowance(request, employee, type, otherRequests);
        if (allowanceError) return { error: allowanceError };
      }

      const next = { ...current, leaves: existing ? leaves.map(leave => leave.id === id ? request : leave) : [request, ...leaves] };
      if (certificate || existing?.certificate) {
        try {
          localStorage.setItem(KEY, serializeWorkspace(next));
          storedData.current = next;
        } catch { return { error: 'The leave request could not be saved. Check available browser storage.' }; }
      }
      update(() => next);
      toast(existing ? 'Leave request updated.' : 'Leave request submitted for review.');
      return { request };
    },
    setLeaveHandoverRemark(id, remark) {
      const current = latest.current;
      const request = current.leaves.find(request => request.id === id);
      if (!request) return 'Leave request could not be found.';
      const { user } = sessionAccess(current, latestSession.current);
      const isRecipient = Boolean(request.handoverId && request.handoverId === user?.employeeId && request.status !== 'Rejected');
      if (!isRecipient && !canChangeEmployee(request.employeeId, 'leave')) return staffPermissionError;
      const handoverRemark = remark.trim();
      if (handoverRemark.length > 1000) return 'Use 1,000 characters or fewer for the handover remark.';
      update(current => ({
        ...current,
        leaves: current.leaves.map(request => request.id === id
          ? { ...request, handoverRemark: handoverRemark || undefined, updatedAt: new Date().toISOString() } : request),
      }));
      return null;
    },
    decideLeave(id, status, note) {
      const { leaves, employees, leaveRules, attendanceShifts, attendanceDayEndRecords } = latest.current;
      const request = leaves.find(item => item.id === id);
      if (!request || !canReviewEmployeeRequest(request.employeeId, 'leave')) return staffPermissionError;
      if (request.status !== 'Pending') return 'This leave request is no longer pending.';
      const period = leavePeriods.find(value => value === request.period);
      const employee = employees.find(person => person.id === request.employeeId);
      if (status === 'Approved' && period && employee) {
        const error = validateHalfDayLeave({ from: request.from, period }, employee, leaveRules, attendanceShifts, new Date(), attendanceDayEndRecords, 'approval');
        if (error) return error;
      }
      update(current => ({ ...current, leaves: current.leaves.map(leave => leave.id === id && leave.status === 'Pending'
        ? { ...leave, status, note, updatedAt: new Date().toISOString() } : leave) }));
      toast(`Leave request ${status.toLowerCase()}.`);
      return null;
    },
    saveOvertimeRule(tab, draft, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const setup = latest.current.overtimeSetup;
      const name = draft.name.trim();
      const code = draft.code.trim();
      const value = draft.value.trim();
      const existing = setup[tab].find(rule => rule.id === id);
      const isDayRate = tab === 'rates' && (draft.classType !== undefined || draft.workDays !== undefined);
      if (id && !existing) return 'This overtime rule could not be found.';
      if (!name || !code || name.length > 100 || code.length > 20) return 'Enter a name up to 100 characters and a code up to 20 characters.';
      if (tab === 'subtract' && !latest.current.attendanceShifts.some(shift => shift.id === name)) return 'Select an available shift.';
      if ((tab === 'rates' || tab === 'periods') && !setup.types.some(type => type.code === code)) return 'Select an overtime type.';
      if (tab === 'subtract') return 'Shift subtract-hour rules are retired for this workflow.';
      if (tab === 'periods') {
        if (!overtimeWindowDuration(draft.start ?? '', draft.end ?? '')) return 'Enter different valid overtime in and out times.';
        if (value && !latest.current.attendanceShifts.some(shift => shift.id === value)) return 'Select an available shift.';
        if (draft.fixed && draft.enabled && setup.periods.some(rule => rule.id !== id && rule.code === code && rule.value === value && rule.fixed && rule.enabled)) {
          return 'An active request window already exists for this overtime type and shift.';
        }
      }
      if (isDayRate) {
        if (!latest.current.employeeClassTypes.some(type => type.id === draft.classType)) return 'Select an available staff class.';
        if (!Number.isSafeInteger(draft.workDays) || draft.workDays! < 0 || draft.workDays! > 7
          || !value || !Number.isSafeInteger(Number(value)) || Number(value) < 0 || Number(value) > 10_080) {
          return 'Enter whole days from 0 to 7 and whole minutes from 0 to 10,080.';
        }
        if (draft.enabled && setup.rates.some(rule => rule.id !== id && rule.code === code && rule.classType === draft.classType
          && rule.workDays === draft.workDays && rule.enabled)) return 'An active standard already exists for these staff class, type, and day values.';
      } else if (tab === 'rates' && (!value || !(Number(value) >= 0.01 && Number(value) <= 10))) return 'Enter a multiplier from 0.01 to 10.';
      if (setup[tab].some(rule => rule.id !== id && (rule.name.toLowerCase() === name.toLowerCase()
        || (tab === 'types' && rule.code.toLowerCase() === code.toLowerCase())))) return 'A rule with this name or code already exists.';

      const rule = { ...draft, ...stampEmployeeRecordDates(existing), id: existing?.id ?? `RULE-${crypto.randomUUID().slice(0, 8)}`, name, code, value };
      const overtimeSetup = { ...setup, [tab]: existing ? setup[tab].map(item => item.id === id ? rule : item) : [...setup[tab], rule] };
      if (tab === 'types' && existing && existing.code !== code) {
        overtimeSetup.periods = setup.periods.map(item => item.code === existing.code ? { ...item, code } : item);
        overtimeSetup.rates = setup.rates.map(item => item.code === existing.code ? { ...item, code } : item);
      }
      update(current => ({ ...current, overtimeSetup }));
      toast('Overtime setup saved.');
      return null;
    },
    saveOvertimeMonthSchedule(month, weeks, adding = false) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const { overtimeSetup, payrollPeriodWindow, financialYear } = latest.current;
      const schedule = overtimeMonthSchedules(overtimeSetup, payrollPeriodWindow ?? financialYear ?? demoPayrollWindow)
        .find(period => period.month === month);
      if (!schedule || (!weeks && !schedule.weeks.length)) return 'Choose an available overtime month.';
      if (adding && schedule.weeks.length) return 'This overtime month already has a schedule.';
      if (weeks) {
        const error = validateOvertimeMonthWeeks(schedule, weeks);
        if (error) return error;
      }
      const prior = new Map(schedule.weeks.map(week => [week.id, week]));
      const priorNumbers = new Map(editableOvertimeWeeks(schedule.weeks).map(week => [week.id, week.weekNumber]));
      const saved = (weeks ?? []).map(({ id, weekNumber, from, to }) => {
        const previous = id && prior.get(id) || undefined;
        return {
          ...stampEmployeeRecordDates(previous),
          id: previous?.id ?? `RULE-${crypto.randomUUID().slice(0, 8)}`,
          name: previous && priorNumbers.get(previous.id) === weekNumber ? previous.name : `Week ${weekNumber}`,
          code: previous?.code ?? '', value: '', enabled: previous?.enabled ?? true,
          weekNumber, periodStart: from, periodEnd: to, periodMonth: month,
          periodMonthStart: schedule.from, periodMonthEnd: schedule.to,
        };
      });
      update(current => ({ ...current, overtimeSetup: { ...current.overtimeSetup,
        periods: [...current.overtimeSetup.periods.filter(rule => !prior.has(rule.id)), ...saved],
      } }));
      toast(weeks ? 'Overtime month saved.' : 'Overtime month removed.');
      return null;
    },
    saveOvertimeClassRate(classType, days) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const { overtimeSetup, employeeClassTypes } = latest.current;
      const staffClass = employeeClassTypes.find(option => option.id === classType);
      if (!staffClass) return 'Select an existing employee class.';
      if (days && (!days.length || days.some(({ day, minutes }) => !Number.isSafeInteger(day) || day < 1 || day > 7
        || !Number.isSafeInteger(minutes) || minutes < 1 || minutes > 10_080))) return 'Enter at least one day from 1 to 7 and whole minutes from 1 to 10,080.';
      if (days && new Set(days.map(row => row.day)).size !== days.length) return 'Enter each day only once.';

      const prior = classScheduleRates(overtimeSetup, classType).filter(rule => rule.enabled);
      const priorIds = new Set(prior.map(rule => rule.id));
      const now = new Date().toISOString();
      const createdAt = prior.flatMap(rule => readEmployeeRecordDate(rule.createdAt) ?? []).sort()[0] ?? now;
      const rates = (days ?? []).map(({ day, minutes }) => ({
        id: prior.find(rule => rule.workDays === day)?.id ?? `RULE-${crypto.randomUUID().slice(0, 8)}`,
        name: `${staffClass.name} · ${day} ${day === 1 ? 'day' : 'days'}`, code: '', value: String(minutes), classType,
        workDays: day, enabled: true, createdAt, updatedAt: prior.length ? now : undefined,
      }));
      update(current => ({ ...current, overtimeSetup: { ...current.overtimeSetup,
        rates: [...current.overtimeSetup.rates.filter(rule => !priorIds.has(rule.id)), ...rates],
      } }));
      toast(days ? 'Overtime rate schedule saved.' : 'Overtime rate schedule removed.');
      return null;
    },
    processOvertimeWeek(companyId, department, periodId) {
      const current = latest.current;
      const access = sessionAccess(current, latestSession.current);
      const ownerId = access.isRoot ? WORKSPACE_ADMIN_ID : access.user?.id;
      if (!ownerId || !canAccessWorkspacePath('overtime/weekly-process', access.role, access.isRoot, access.user?.employeeId)) {
        return { error: workspacePermissionError };
      }
      const period = weeklyOvertimePeriods(current.overtimeSetup).find(rule => rule.id === periodId);
      if (!period) return { error: 'Choose a configured overtime week.' };
      const { scopedEmployees, organization } = workspaceStaffScope(current, access);
      const unitNames = new Set(organization.filter(unit => companyForDepartment(current.organizationGroups, unit)?.id === companyId)
        .map(unit => unit.name));
      if (!unitNames.size || (department && !unitNames.has(department))) return { error: 'Choose a department for the selected company.' };
      const { periodStart: from, periodEnd: to } = period;
      const employees = scopedEmployees.filter(employee => unitNames.has(employee.department) && (!department || employee.department === department)
        && employee.joined <= to && (!employee.employmentEndedOn || employee.employmentEndedOn >= from));
      if (!employees.length) return { error: 'No staff match the organization and selected week.' };

      const rows = calculateWeeklyOvertime({ ...current, employees, from, to, periodCode: period.code,
        attendance: getAttendanceRecords(employees, current.attendanceShifts, current.attendanceRequests, current.attendanceDayEndRecords),
      });
      const month = weeklyOvertimeMonth(period);
      const id = JSON.stringify([ownerId, companyId, department, periodId, month, from, to]);
      const run = { id, ownerId, companyId, department, periodId, month, from, to, processedAt: new Date().toISOString(), rows };
      update(data => ({ ...data, overtimeWeekRuns: [run, ...data.overtimeWeekRuns.filter(item => item.id !== id)] }));
      return { saved: rows.length };
    },
    removeOvertimeRule(tab, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const data = latest.current;
      const rule = data.overtimeSetup[tab].find(record => record.id === id);
      if (!rule) return 'This overtime rule could not be found.';
      if (tab === 'types' && (data.overtimePlans.some(plan => plan.overtimeTypeId === id)
        || data.overtime.some(request => request.overtimeTypeId === id)
        || ['periods', 'rates'].some(section => data.overtimeSetup[section as 'periods' | 'rates'].some(record => record.code === rule.code)))) {
        return 'This type is used by overtime records or setup rules. Mark it inactive to keep its history.';
      }
      update(current => ({ ...current, overtimeSetup: { ...current.overtimeSetup,
        [tab]: current.overtimeSetup[tab].filter(item => item.id !== id),
      } }));
      toast('Overtime rule removed.');
      return null;
    },
    addOvertimePlan: draft => submitOvertimePlans([draft], 'manual'),
    addOvertimePlanBatch: (drafts, source = 'excel') => submitOvertimePlans(drafts, source),
    canReviewOvertimeEntry,
    canReviewOvertimeRequest,
    getOvertimeApproval,
    getOvertimeReviewContact,
    canAdjustOvertime: canManagePayroll(),
    getOvertimeAttendanceHours,
    decideOvertimePlan(id, status, note) {
      const plan = latest.current.overtimePlans.find(item => item.id === id);
      if (!plan || !canReviewOvertimeEntry(plan.employeeId, plan.approverId, plan.approval)) return staffPermissionError;
      if (plan.status !== 'Pending') return 'This overtime plan has already been reviewed.';
      const remark = note?.trim() || undefined;
      if (status !== 'Approved' && !remark) return 'Add a reason for rejecting or returning the plan.';
      if (remark && remark.length > 1000) return 'Enter a review note up to 1,000 characters.';
      const result = recordOvertimeDecision(plan.approval, status, latestSession.current!, remark);
      const planClosed = result.status === 'Returned' || result.status === 'Rejected';
      update(current => ({
        ...current,
        overtimePlans: current.overtimePlans.map(item => item.id === id ? { ...item, ...result, note: remark } : item),
        overtime: planClosed ? current.overtime.map(item => item.planId === id && item.status === 'Pending'
          ? { ...item, status: result.status, note: remark } : item) : current.overtime,
      }));
      toast(result.status === 'Pending' ? 'Approval recorded. The plan moved to the next reviewer.' : `Overtime plan ${result.status.toLowerCase()}.`);
      return null;
    },
    addOvertime(draft) {
      const { employeeId, date } = draft;
      const current = latest.current;
      const employee = current.employees.find(person => person.id === employeeId);
      if (!canChangeEmployee(employeeId, 'overtime', 'request') || !employee) return staffPermissionError;
      if (!isCalendarDate(date)) return 'Choose an overtime date.';
      const reason = draft.reason.trim();
      if (!reason || reason.length > 1000) return 'Enter a reason of up to 1,000 characters.';
      if (current.overtime.some(request => request.employeeId === employeeId && request.date === date && (request.status === 'Pending' || request.status === 'Approved'))) {
        return 'This employee already has a pending or approved overtime request for that date.';
      }
      const className = current.employeeClassTypes.find(item => item.id === employee.classType)?.name ?? employee.classType;
      const attendanceOnly = className.trim().toLowerCase() === 'class b';
      if (attendanceOnly && draft.source !== 'attendance') return 'Class B overtime hours must come from attendance punches.';
      let plan = findOvertimePlan(current.overtimePlans, employeeId, date);
      let emergencyPlan: OvertimePlan | undefined;
      if (!plan && draft.emergencyTypeId && !attendanceOnly) {
        const group = findApproverGroup(current.approverGroups, 'Overtime', employee);
        const approval = getOvertimeApproval(employeeId);
        const approverId = approval ? approval.approverIds[0]
          : group?.approverIds.find(id => id !== employeeId && current.employees.some(person => person.id === id));
        if (!approverId) return 'Assign an overtime approver group before submitting emergency overtime.';
        const window = overtimeRuleWindow(current.overtimeSetup, draft.emergencyTypeId, employee, date, current.attendanceShifts, true);
        if (!window?.start || !window.end) return 'Set an overtime time window for the emergency overtime type.';
        const prepared = prepareOvertimePlanBatch([{ employeeId, date, start: window.start, end: window.end, reason,
          approverId, overtimeTypeId: draft.emergencyTypeId }], current.employees, current.overtimePlans, current.overtimeSetup, current.attendanceShifts);
        if (typeof prepared === 'string') return prepared;
        plan = emergencyPlan = { ...prepared[0], emergency: true, source: 'emergency', approval };
      }
      if (!plan) return 'Create an overtime plan for this employee and date before submitting a request.';
      if (attendanceOnly && (!canChangeEmployee(employeeId, 'overtime') || plan.status !== 'Approved')) {
        return 'Class B attendance overtime can be submitted by an authorized administrator from an approved plan.';
      }
      const attendanceHours = getOvertimeAttendanceHours(employeeId, date, plan.start, plan.end);
      const useAttendance = draft.source === 'attendance' || attendanceHours !== null;
      const actual = useAttendance ? attendanceHours : draft.actual;
      if (actual === null) return 'Record both attendance punches for the overtime date.';
      if (!Number.isFinite(actual) || actual < 0 || actual > 24 || (!useAttendance && !Number.isInteger(actual * 4))) {
        return 'Enter actual hours from 0 to 24 in quarter-hour increments.';
      }
      const fixedWindow = overtimeRuleWindow(current.overtimeSetup, plan.overtimeTypeId ?? '', employee, date, current.attendanceShifts);
      if (!useAttendance && fixedWindow?.start && fixedWindow.end && actual > overtimeWindowDuration(fixedWindow.start, fixedWindow.end)) {
        return 'Manual hours cannot exceed the fixed overtime window.';
      }
      const approval = plan.approval ? { approverIds: plan.approval.approverIds, completed: [] } : getOvertimeApproval(employeeId);
      if (approval && !approval.approverIds.length) return 'Assign an active overtime reviewer other than this employee.';
      const request: OvertimeRequest = {
        employeeId, date, actual, reason, id: `OT-${crypto.randomUUID().slice(0, 8)}`, status: 'Pending',
        start: plan.start, end: plan.end, source: useAttendance ? 'attendance' : 'manual',
        planId: plan.id, planned: plan.hours, overtimeTypeId: plan.overtimeTypeId, overtimeTypeName: plan.overtimeTypeName,
        approval,
      };
      update(current => ({
        ...current, overtime: [request, ...current.overtime],
        ...(emergencyPlan ? { overtimePlans: [emergencyPlan, ...current.overtimePlans] } : {}),
      }));
      toast('Overtime request submitted for review.');
      return null;
    },
    decideOvertime(id, status, note, adjustedActual) {
      const current = latest.current;
      const request = current.overtime.find(item => item.id === id);
      const plan = request?.planId && current.overtimePlans.find(item => item.id === request.planId);
      if (!request) return staffPermissionError;
      if (request.status !== 'Pending') return 'This overtime request has already been reviewed.';
      if (!canReviewOvertimeRequest(request)) return staffPermissionError;
      if (status === 'Approved' && plan && plan.status !== 'Approved') return 'Review and approve the overtime plan before approving its actual hours.';
      if (status !== 'Approved' && !note?.trim()) return 'Enter a reason for returning or rejecting this request.';
      if (adjustedActual !== undefined && adjustedActual !== request.actual) {
        if (!canManagePayroll()) return 'Only an authorized payroll administrator can adjust actual overtime hours.';
        if (status !== 'Approved' || !Number.isFinite(adjustedActual) || adjustedActual < 0 || adjustedActual > 24 || !note?.trim()) {
          return 'Approve with a review note and a valid adjustment from 0 to 24 hours.';
        }
      }
      const adjusted = adjustedActual === undefined || adjustedActual === request.actual ? {}
        : { actual: adjustedActual, originalActual: request.originalActual ?? request.actual };
      const remark = note?.trim() || undefined;
      if (remark && remark.length > 1000) return 'Enter a review note up to 1,000 characters.';
      const result = recordOvertimeDecision(request.approval, status, latestSession.current!, remark);
      update(data => ({ ...data, overtime: data.overtime.map(item => item.id === id ? { ...item, ...adjusted, ...result, note: remark } : item) }));
      toast(result.status === 'Pending' ? 'Approval recorded. The request moved to the next reviewer.' : `Overtime request ${result.status.toLowerCase()}.`);
      return null;
    },
    addAttendanceRequest({ employeeId, approverId, action, date, time, location: requestedLocation, reason: requestedReason }) {
      if (!canChangeEmployee(employeeId, 'attendance', 'request')) return staffPermissionError;
      const { employees, attendanceRequests, attendanceShifts } = latest.current;
      const employee = employees.find(person => person.id === employeeId);
      if (!employee) return 'Select an employee.';
      if (action !== 'Check-in' && action !== 'Check-out') return 'Choose check-in or check-out.';
      if (!isCalendarDate(date)) return 'Enter a valid attendance date.';
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return 'Enter a valid attendance time.';
      if (!employees.some(person => person.id === approverId)) return 'Select an approver.';
      if (approverId === employeeId) return 'Choose an approver other than the employee.';

      const location = requestedLocation.trim();
      const reason = requestedReason?.trim() || undefined;
      if (!location) return 'Enter the attendance location.';
      if (location.length > 200) return 'Enter a location with 200 characters or fewer.';
      if (reason && reason.length > 1000) return 'Enter a reason with 1,000 characters or fewer.';
      if (attendanceRequests.some(request => request.status !== 'Rejected'
        && request.employeeId === employeeId && request.action === action && request.date === date && request.time === time)) {
        return 'An attendance request already exists for this employee, type, date and time.';
      }

      const nextNumber = attendanceRequests.reduce((highest, request) => {
        const match = /^AR-(\d+)$/.exec(request.id);
        return match ? Math.max(highest, Number(match[1])) : highest;
      }, 0) + 1;
      const request: AttendanceRequest = {
        id: `AR-${String(nextNumber).padStart(4, '0')}`,
        employeeId, approverId, action, date, time, location, reason,
        shift: employeeShiftForDate(employee, date, attendanceShifts),
        status: 'Pending',
        submittedById: canManageWorkspace() ? ATTENDANCE_REVIEWER_ID : latestSession.current ?? undefined,
      };
      update(current => ({ ...current, attendanceRequests: [request, ...current.attendanceRequests] }));
      toast('Attendance request submitted for review.');
      return null;
    },
    decideAttendanceRequest(id, decision, note) {
      const request = latest.current.attendanceRequests.find(item => item.id === id);
      if (!request) return 'Attendance request could not be found.';
      if (!canReviewEmployeeRequest(request.employeeId, 'attendance')) return staffPermissionError;
      if (request.status !== 'Pending') return 'This attendance request has already been reviewed.';
      const reviewerId = canManageWorkspace() ? ATTENDANCE_REVIEWER_ID : latestSession.current;
      if (request.approverId !== reviewerId) return 'You can only review attendance requests assigned to you.';
      if (request.employeeId === reviewerId) return 'You cannot review your own attendance request.';
      if (decision !== 'Approved' && decision !== 'Rejected') return 'Choose approve or reject.';
      const decisionNote = note?.trim() || undefined;
      if (decision === 'Rejected' && !decisionNote) return 'Enter a reason for rejecting this request.';
      update(current => ({
        ...current,
        attendanceRequests: current.attendanceRequests.map(item => item.id === id
          ? { ...item, status: decision, decisionNote } : item),
      }));
      toast(`Attendance request ${decision.toLowerCase()}.`);
      return null;
    },
    addAnnouncement(announcement) {
      if (!canManageWorkspace()) return toast(workspacePermissionError);
      update(current => ({ ...current, announcements: [{ ...announcement, id: `AN-${Date.now()}` }, ...current.announcements] }));
      toast('Announcement added to this workspace.');
    },
    saveApplicationSetting(draft, existingKey) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const record = prepareApplicationSetting(draft, latest.current.applicationSettings, currentMovementDate(), existingKey);
      if (typeof record === 'string') return record;
      updateWithAdminEvent('application-setting-record-saved', current => ({
        ...current,
        applicationSettings: existingKey === undefined ? [...current.applicationSettings, record]
          : current.applicationSettings.map(item => item.keyName === existingKey ? record : item),
      }), { targetId: record.keyName });
      return null;
    },
    saveSystemAdminCulture(draft, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const locale = latest.current.systemAdminLocale;
      const existing = locale.cultures.find(item => item.id === id);
      const prepared = prepareSystemAdminCulture(draft);
      if (prepared.error) return systemAdminText(locale, prepared.error);
      if (id && !existing) return systemAdminText(locale, 'missingCulture');
      if (existing && isBuiltInCulture(existing.id) && existing.code !== prepared.code) return 'Built-in culture codes are fixed.';
      if (locale.cultures.some(item => item.id !== id && item.code === prepared.code)) {
        return systemAdminText(locale, 'duplicateCultureCode');
      }
      const now = new Date().toISOString();
      const record = { ...prepared, id: id ?? crypto.randomUUID(), createdAt: existing?.createdAt ?? now, updatedAt: existing ? now : undefined };
      updateWithAdminEvent('locale-settings-saved', current => ({
        ...current,
        systemAdminLocale: {
          ...current.systemAdminLocale,
          cultures: id ? current.systemAdminLocale.cultures.map(item => item.id === id ? record : item)
            : [...current.systemAdminLocale.cultures, record],
        },
      }));
      return null;
    },
    removeSystemAdminCulture(id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const locale = latest.current.systemAdminLocale;
      if (!locale.cultures.some(item => item.id === id)) return systemAdminText(locale, 'missingCulture');
      if (isBuiltInCulture(id)) return 'Built-in cultures are required.';
      if (id === locale.activeCultureId) return systemAdminText(locale, 'activeCulture');
      updateWithAdminEvent('locale-settings-saved', current => ({
        ...current,
        systemAdminLocale: {
          ...current.systemAdminLocale,
          cultures: current.systemAdminLocale.cultures.filter(item => item.id !== id),
          resources: current.systemAdminLocale.resources.filter(item => item.cultureId !== id),
        },
      }));
      return null;
    },
    saveSystemAdminLanguage(cultureId) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const locale = latest.current.systemAdminLocale;
      if (!locale.cultures.some(item => item.id === cultureId)) return systemAdminText(locale, 'missingCulture');
      updateWithAdminEvent('locale-settings-saved',
        current => ({ ...current, systemAdminLocale: { ...current.systemAdminLocale, activeCultureId: cultureId } }));
      return null;
    },
    saveSystemAdminResource(cultureId, key, value) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const locale = latest.current.systemAdminLocale;
      if (!locale.cultures.some(item => item.id === cultureId)) return systemAdminText(locale, 'missingCulture');
      if (!isSystemAdminResourceKey(key)) return 'Choose a supported resource key.';
      const prepared = value === null ? '' : normalizeSystemAdminResource(value);
      if (value !== null && !prepared) return systemAdminText(locale, 'invalidResourceValue');
      updateWithAdminEvent('locale-settings-saved', current => {
        const resources = current.systemAdminLocale.resources.filter(item => item.key !== key || item.cultureId !== cultureId);
        if (prepared && prepared !== systemAdminResources[key].english) resources.push({ cultureId, key, value: prepared });
        return { ...current, systemAdminLocale: { ...current.systemAdminLocale, resources } };
      });
      return null;
    },
    saveSystemApplication(draft, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const site = latest.current.systemAdminSite;
      const existing = site.applications.find(item => item.id === id);
      if (id !== undefined && !existing) return 'Choose a registered application.';
      const prepared = prepareSystemApplication(draft, listSystemApplications(destinations, site), id);
      if (typeof prepared === 'string') return prepared;
      const now = new Date().toISOString();
      const record = existing ? { ...existing, ...prepared, updatedAt: now }
        : { ...prepared, id: crypto.randomUUID(), createdAt: now };
      return commitSystemAdminSite({ ...site, applications: existing ? site.applications.map(item => item.id === id ? record : item)
        : [...site.applications, record] });
    },
    removeSystemApplications(ids) {
      if (!canManageWorkspace()) return workspacePermissionError;
      return commitSystemAdminSite(removeSystemApplications(ids, latest.current.systemAdminSite));
    },
    saveSystemMenu(draft, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const site = latest.current.systemAdminSite;
      const existing = site.menus.find(item => item.id === id);
      if (id !== undefined && !existing) return 'Choose an existing menu.';
      const prepared = prepareSystemMenu(draft, siteMenuModules, site, listSystemApplications(destinations, site), id);
      if (typeof prepared === 'string') return prepared;
      const now = new Date().toISOString();
      const record = existing ? { ...existing, ...prepared, generated: undefined, updatedAt: now }
        : { ...prepared, id: crypto.randomUUID(), createdAt: now };
      return commitSystemAdminSite({ ...site, menus: existing ? site.menus.map(item => item.id === id ? record : item)
        : [...site.menus, record] });
    },
    removeSystemMenu(id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      return commitSystemAdminSite(removeSystemMenuRecord(id, latest.current.systemAdminSite));
    },
    moveSystemMenu(id, direction) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const site = latest.current.systemAdminSite;
      return commitSystemAdminSite(moveSystemMenu(id, direction, siteMenuModules, site, listSystemApplications(destinations, site)));
    },
    saveSystemMenuRootOverride(id, draft) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const site = latest.current.systemAdminSite;
      const applications = listSystemApplications(destinations, site);
      const roots = listSystemMenuRoots(siteMenuModules, site, applications);
      const root = roots.find(item => item.id === id);
      if (!root) return 'Choose an available main menu.';
      const prepared = prepareSystemMenuRootOverride(draft, root, applications);
      if (typeof prepared === 'string') return prepared;
      const label = (prepared.label ?? root.id).toLowerCase();
      if (roots.some(item => item.id !== id && item.label.toLowerCase() === label)) return 'That main menu name is already in use.';
      const rootOverrides = { ...site.rootOverrides };
      if (Object.keys(prepared).length) rootOverrides[id] = prepared;
      else delete rootOverrides[id];
      return commitSystemAdminSite({ ...site, rootOverrides });
    },
    saveSystemMenuOverride(key, draft) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const site = latest.current.systemAdminSite;
      const target = listSystemMenuTargets(siteMenuModules).find(item => item.key === key);
      if (!target) return 'Choose an available menu item.';
      const prepared = prepareSystemMenuOverride(draft, target.module, listSystemMenuGroups(siteMenuModules, site), listSystemApplications(destinations, site));
      if (typeof prepared === 'string') return prepared;
      const menuOverrides = { ...site.menuOverrides };
      if (Object.keys(prepared).length) menuOverrides[key] = prepared;
      else delete menuOverrides[key];
      return commitSystemAdminSite({ ...site, menuOverrides });
    },
    saveSystemMenuGroup(draft, id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const site = latest.current.systemAdminSite;
      const { menuGroups } = site;
      const existing = menuGroups.find(group => group.id === id);
      if (id !== undefined && !existing) return 'Menu grouping could not be found.';
      if (existing && existing.module !== draft.module) return 'Create a new submenu to use another main menu.';
      const prepared = prepareSystemMenuGroup(draft, siteMenuModules, menuGroups, id, site.menus);
      if (typeof prepared === 'string') return prepared;
      const timestamp = new Date().toISOString();
      const group = existing ? { ...existing, ...prepared, updatedAt: timestamp }
        : { ...prepared, id: crypto.randomUUID(), createdAt: timestamp };
      return commitSystemAdminSite({ ...site, menuGroups: existing ? menuGroups.map(item => item.id === id ? group : item)
        : [...menuGroups, group] });
    },
    removeSystemMenuGroup(id) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const site = latest.current.systemAdminSite;
      if (!site.menuGroups.some(group => group.id === id)) return 'Menu grouping could not be found.';
      const menuOverrides = Object.fromEntries(Object.entries(site.menuOverrides).flatMap(([key, override]) => {
        if (override.groupId !== id) return [[key, override]];
        const { groupId: _groupId, ...remaining } = override;
        return Object.keys(remaining).length ? [[key, remaining]] : [];
      }));
      const menus = site.menus.flatMap(menu => menu.groupId !== id ? [menu] : menu.generated ? [] : [{ ...menu, groupId: undefined }]);
      return commitSystemAdminSite({ ...site, menuOverrides, menus, menuGroups: site.menuGroups.filter(group => group.id !== id) });
    },
    saveSystemMenuGroupApplications(id, applicationIds) {
      if (!canManageWorkspace()) return workspacePermissionError;
      const site = latest.current.systemAdminSite;
      return commitSystemAdminSite(setSystemMenuGroupApplications(id, applicationIds, site, listSystemApplications(destinations, site), new Date().toISOString(), siteMenuModules));
    },
  };
  return <Context.Provider value={store}>{children}{storageUnavailable && <div className="storage-notice" role="status">Browser storage is unavailable. Changes last until this page closes.</div>}{message && <div className="toast" role="status"><span>✓</span>{message}<button aria-label="Dismiss notification" onClick={() => setMessage('')}>×</button></div>}</Context.Provider>;
}
export function useStore() { const value = useContext(Context); if (!value) throw new Error('useStore needs StoreProvider'); return value; }
