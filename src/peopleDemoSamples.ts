import { demoContractAlerts, demoTrainingRecords, employeeAssets, initialEmployees,
  type ContractAlert, type Department, type Employee, type EmployeeFamilyMember, type MedicalCheckup, type OrganizationUnitDraft,
  type PayrollAllowanceType, type TrainingRecord } from './data';
import type { EmployeeCodeRecord, EmployeeCodeRecords } from './employeeCodeSetup';
import { employeeContactInformation, prepareEmployeeProfileChange,
  type EmployeeProfileChangeDraft, type EmployeeProfileChangeRequest } from './employeeProfileChanges';
import { populateWorkExperienceSample, prepareStaffOperation, type StaffOperationRecord } from './employeeStaffOperations';
import {
  restoreOrganizationExchangeRates, sameFinancialYear, workspaceCurrencyId,
  type OrganizationCurrency, type OrganizationExchangeRate, type OrganizationYearEndReview,
} from './organizationManagement';
import { staffAssignment, type StaffMovement, type StaffMovementKind } from './staffMovement';

type PeopleDemoData = {
  organization: Department[];
  employees: Employee[];
  employeeCodeRecords: EmployeeCodeRecords;
  organizationCurrencies: OrganizationCurrency[];
  organizationExchangeRates: OrganizationExchangeRate[];
  organizationYearEndReviews: OrganizationYearEndReview[];
  payrollAllowanceTypes: PayrollAllowanceType[];
  staffMovements: StaffMovement[];
  staffOperations: StaffOperationRecord[];
  trainingRecords: TrainingRecord[];
  medicalCheckups: MedicalCheckup[];
};

const createdAt = '2026-10-01T09:00:00+06:30';
const updatedAt = '2026-11-16T14:00:00+06:30';
const sampleDates = { createdAt, updatedAt };
export const demoYearEndPeriod = { startDate: '2024-04-01', endDate: '2025-03-31' };
const demoGrades: EmployeeCodeRecord[] = [
  { id: 'demo-grade-g1', code: 'G1', name: 'Associate', ...sampleDates },
  { id: 'demo-grade-g2', code: 'G2', name: 'Specialist', ...sampleDates },
  { id: 'demo-grade-g3', code: 'G3', name: 'Team lead', ...sampleDates },
];

const departmentContacts = [
  ['Admin Team', '101', 'Administration Building, Level 1'],
  ['HR Team', '202', 'Administration Building, Level 2'],
  ['Community Relation Dept', '301', 'Community Services Centre'],
  ['Locator Relation Team', '402', 'Visitor Services Building'],
  ['Finance & Account Dept', '503', 'Administration Building, Level 3'],
  ['Environment Section', '601', 'Environment and Safety Office'],
  ['Power Section', '702', 'Utilities Building, East Wing'],
  ['Water Section', '803', 'Water Operations Building'],
  ['Zone Maintenance & Security Section', '904', 'Site Operations Centre'],
];

function withContact<T extends OrganizationUnitDraft>(unit: T, extension: string, address: string): T {
  return { ...unit, phone: unit.phone ?? '01-000-1000', extension: unit.extension ?? extension,
    address: unit.address ?? `${address}, ACE Demo Campus` };
}

function populateOrganization(department: Department): Department {
  const contact = departmentContacts.find(([name]) => name === department.name);
  if (!contact) return department;
  const [, extension, address] = contact;
  return {
    ...withContact(department, extension, address),
    teams: department.teams?.map((team, teamIndex) => ({
      ...withContact(team, `${extension}${teamIndex + 1}`, address),
      sections: team.sections?.map((section, sectionIndex) => withContact(section, `${extension}${teamIndex + 1}${sectionIndex + 1}`, address)),
    })),
  };
}

const currencies: OrganizationCurrency[] = [
  { id: 'THB', code: 'THB', name: 'Thai baht', homeCurrency: false, ...sampleDates },
  { id: 'JPY', code: 'JPY', name: 'Japanese yen', homeCurrency: false, ...sampleDates },
];
const exchangeSamples = [
  { code: 'THB', rates: [0.0157, 0.0158, 0.016, 0.0159, 0.0161, 0.0162, 0.0161, 0.016, 0.0162, 0.0163, 0.0161, 0.0162] },
  { code: 'JPY', rates: [0.069, 0.0692, 0.0694, 0.0695, 0.0693, 0.0696, 0.0698, 0.0697, 0.0699, 0.07, 0.0701, 0.0702] },
];

const profileSamples = [
  { id: 'EMP-0301', gender: 'Male', dateOfBirth: '1996-11-14', relationship: 'Spouse', relative: 'Nora Brooks', previousRelative: 'Nadi Wai', relativeBirth: '1997-02-11',
    maritalStatus: 'Married', qualification: 'Technical Certificate', fieldOfStudy: 'Water operations', graduationYear: '2018', asset: 'Safety helmet', property: 'P005' },
  { id: 'EMP-0302', gender: 'Female', dateOfBirth: '1998-11-26', relationship: 'Parent', relative: 'Helen Parker', previousRelative: 'Mya San', relativeBirth: '1973-03-02',
    maritalStatus: 'Single', qualification: 'Workplace Services Certificate', fieldOfStudy: 'Facilities services', graduationYear: '2019', asset: 'Facilities uniform', property: 'P004' },
  { id: 'EMP-0291', gender: 'Male', dateOfBirth: '2000-06-09', relationship: 'Sibling', relative: 'Oliver Reed', previousRelative: 'Moe Linn', relativeBirth: '2002-08-18',
    maritalStatus: 'Single', qualification: 'Bachelor of Commerce', fieldOfStudy: 'Accounting', graduationYear: '2022', asset: 'Company laptop', property: 'P002' },
  { id: 'EMP-0234', gender: 'Female', dateOfBirth: '1995-02-17', relationship: 'Sibling', relative: 'Dr. Henry Carter', previousRelative: 'Dr. Thant Noe', relativeBirth: '1993-07-25',
    maritalStatus: 'Single', qualification: 'B.Sc. Environmental Studies', fieldOfStudy: 'Environmental science', graduationYear: '2017', asset: 'Field phone', property: 'P003' },
];

function populateProfile(employee: Employee, catalog: EmployeeCodeRecords) {
  const index = profileSamples.findIndex(sample => sample.id === employee.id);
  const sample = profileSamples[index];
  if (!sample) return employee;
  const catalogId = (key: keyof EmployeeCodeRecords, code: string) => catalog[key].find(record => record.code === code)?.id;
  return {
    ...employee,
    gender: employee.gender ?? sample.gender,
    dateOfBirth: employee.dateOfBirth ?? sample.dateOfBirth,
    phone: employee.phone ?? `+95 9 000 000 ${101 + index}`,
    race: employee.race ?? 'Bamar',
    religion: employee.religion ?? 'Prefer not to say',
    maritalStatus: employee.maritalStatus ?? sample.maritalStatus,
    nationalityId: employee.nationalityId ?? catalogId('nationality', 'Myanmar'),
    cardTypeId: employee.cardTypeId ?? catalogId('card-type', 'NRC'),
    nrcNumber: employee.nrcNumber ?? `DEMO-ID-${101 + index}`,
    gradeCodeId: employee.gradeCodeId ?? catalogId('grade', 'G1'),
    educationRecords: employee.educationRecords ?? (employee.education ? undefined : [{
      id: `demo-education-${sample.id}`, institution: 'Riverstone Training Institute',
      qualification: sample.qualification, fieldOfStudy: sample.fieldOfStudy, graduationYear: sample.graduationYear,
    }]),
    familyMembers: employee.familyMembers ?? [{
      id: `demo-family-${sample.id}`, name: sample.relative, relationship: sample.relationship, dateOfBirth: sample.relativeBirth,
      occupationId: catalogId('occupation', '060'),
    }],
    bankAccount: employee.bankAccount === undefined ? {
      bankName: 'Demo Bank', accountReference: `DEMO-${sample.id.slice(-4)}`,
      accountTypeId: catalogId('bank-account-type', 'Saving'),
    } : employee.bankAccount,
    taxDetails: employee.taxDetails === undefined ? {
      taxpayerId: `DEMO-TIN-${101 + index}`, spouseInsurance: sample.maritalStatus === 'Married' ? 'employee-and-spouse' as const : 'employee-only' as const,
    } : employee.taxDetails,
    assets: employee.assets ?? [{
      id: `demo-asset-${sample.id}`, asset: sample.asset, assetTag: `ACE-${101 + index}`, issued: employee.joined,
      propertyTypeId: catalogId('property-type', sample.property), ...sampleDates,
    }],
  };
}

const movements = [
  { kind: 'promotion', employeeId: 'EMP-0256', date: '2026-10-05', order: 'PR-2026-012', priorRole: 'Associate Engineer',
    priorGrade: 'Associate', grade: 'Specialist', priorSalary: 820_000, notes: 'Completed the electrical maintenance skills review.' },
  { kind: 'promotion', employeeId: 'EMP-0206', date: '2026-10-15', order: 'PR-2026-015', priorRole: 'Community Assistant',
    priorGrade: 'Associate', grade: 'Specialist', priorSalary: 690_000, notes: 'Progressed to community outreach officer.' },
  { kind: 'salary-change', employeeId: 'EMP-0115', date: '2026-10-01', order: 'SC-2026-021',
    priorSalary: 1_500_000, notes: 'Annual salary review adjustment.' },
  { kind: 'demotion', employeeId: 'EMP-0279', date: '2026-10-09', order: 'DM-2026-003', priorRole: 'Security Lead',
    priorGrade: 'Team lead', grade: 'Specialist', priorSalary: 730_000, notes: 'Reassigned during the site operations restructure.' },
  { kind: 'designation-change', employeeId: 'EMP-0234', date: '2026-10-20', order: 'DC-2026-007', priorRole: 'Environmental Technician',
    priorGrade: 'Associate', grade: 'Associate', notes: 'Aligned the job title with environmental compliance duties.' },
  { kind: 'transfer', employeeId: 'EMP-0221', date: '2026-10-12', order: 'TR-2026-018', priorDepartment: 'Community Relation Dept',
    priorRole: 'Community Liaison', priorGrade: 'Associate', grade: 'Associate', notes: 'Transferred to the locator support desk.' },
] satisfies { kind: StaffMovementKind; employeeId: string; date: string; order: string; priorRole?: string; priorGrade?: string;
  grade?: string; priorSalary?: number; priorDepartment?: string; notes: string }[];

const archivedDepartures: StaffMovement[] = [
  { id: 'demo-movement-exit-001', kind: 'termination', employeeId: 'ACE-ALUMNI-01', staffNo: 'ACE-1039', employeeName: 'Grace Miller',
    date: '2026-10-02', order: 'EX-2026-004', notes: 'Completed handover and returned company assets.',
    terminationType: 'Resignation', ...sampleDates,
    before: { department: 'Admin Team', role: 'Office Coordinator', salary: 650_000 },
    after: { department: 'Admin Team', role: 'Office Coordinator', salary: 650_000 } },
  { id: 'demo-movement-exit-002', kind: 'termination', employeeId: 'ACE-ALUMNI-02', staffNo: 'ACE-1047', employeeName: 'Jack Turner',
    date: '2026-10-16', order: 'EX-2026-009', notes: 'Project ended after final site handover.',
    terminationType: 'Terminate', ...sampleDates,
    before: { department: 'Power Section', role: 'Project Technician', salary: 720_000 },
    after: { department: 'Power Section', role: 'Project Technician', salary: 720_000 } },
];

function exampleMovements(data: PeopleDemoData): StaffMovement[] {
  return [...movements.flatMap((item): StaffMovement[] => {
    const employee = data.employees.find(person => person.id === item.employeeId);
    if (!employee || employee.joined > item.date || data.staffMovements.some(record => record.employeeId === item.employeeId)) return [];
    const after = staffAssignment(employee, item.grade);
    return [{
      id: `demo-movement-${item.order}`, kind: item.kind, employeeId: item.employeeId,
      date: item.date, order: item.order, notes: item.notes, ...sampleDates,
      createdAt: `${item.date}T09:00:00+06:30`,
      before: { ...after, department: item.priorDepartment ?? employee.department, role: item.priorRole ?? employee.role,
        salary: item.priorSalary ?? employee.salary, grade: item.priorGrade ?? item.grade },
      after,
    }];
  }), ...archivedDepartures];
}

function exampleOperations(data: PeopleDemoData): StaffOperationRecord[] {
  const awardType = data.employeeCodeRecords['award-type'].find(item => item.name === 'Right On Time')?.id ?? '';
  const fareType = data.employeeCodeRecords['fare-type'].find(item => item.code === 'JOB')?.id ?? '';
  const allowanceType = data.payrollAllowanceTypes.find(item => item.id === 'travel-allowance')?.id ?? '';
  const rows: Omit<StaffOperationRecord, 'id'>[] = [
    { register: 'award', employeeId: 'EMP-0301', details: { type: awardType, date: '2026-11-03', description: 'Recognized for completing the October operations handover on time.' } },
    { register: 'award', employeeId: 'EMP-0206', details: { type: awardType, date: '2026-11-11', description: 'Delivered the community briefing ahead of schedule.' } },
    { register: 'disciplinary', employeeId: 'EMP-0256', details: { date: '2026-11-04', reason: 'Late submission of the equipment checklist', action: 'Coaching discussion', notes: 'Checklist reviewed at the next toolbox meeting.' } },
    { register: 'disciplinary', employeeId: 'EMP-0279', details: { date: '2026-11-10', reason: 'Missed a scheduled shift handover', action: 'Written reminder', notes: 'A handover checklist was provided.' } },
    { register: 'travel', employeeId: 'EMP-0206', details: { place: 'Domestic', destination: 'Thanlyin', from: '2026-11-09', to: '2026-11-10', purpose: 'Community outreach workshop', sponsor: 'ACE', fareType } },
    { register: 'travel', employeeId: 'EMP-0256', details: { place: 'Domestic', destination: 'Mawlamyine', from: '2026-11-12', to: '2026-11-14', purpose: 'Equipment inspection', sponsor: 'ACE', fareType } },
    { register: 'activities', employeeId: null, details: { date: '2026-11-06', description: 'Site safety stand-down', remark: 'Safety walk and team debrief' } },
    { register: 'activities', employeeId: null, details: { date: '2026-11-13', description: 'Employee wellness day', remark: 'Health awareness and wellbeing workshop' } },
    { register: 'staff-welfare', employeeId: 'EMP-0301', details: { from: '2026-11-01', to: '2026-11-30', allowanceType, allowanceAmount: '45000', remark: 'November shift transport support' } },
    { register: 'staff-welfare', employeeId: 'EMP-0302', details: { from: '2026-11-01', to: '2026-11-30', allowanceType, allowanceAmount: '35000', remark: 'November staff shuttle support' } },
  ];
  return rows.flatMap((record, index) => {
    if (record.employeeId && !data.employees.some(employee => employee.id === record.employeeId)) return [];
    const details = prepareStaffOperation(record.register, record.details, data.employeeCodeRecords, data.payrollAllowanceTypes);
    if (typeof details === 'string') return [];
    const recordDate = details.date ?? details.from;
    return [{ ...record, ...sampleDates, createdAt: `${recordDate}T09:00:00+06:30`, id: `demo-staff-operation-${index + 1}`, details }];
  });
}

function addMissing<T extends { id: string }>(existing: T[], samples: readonly T[]) {
  return [...existing, ...samples.filter(sample => !existing.some(record => record.id === sample.id))];
}

export function withPeopleDemoSamples<T extends PeopleDemoData>(data: T): T {
  const organizationCurrencies = data.organizationCurrencies.map(currency => currency.id === workspaceCurrencyId
    ? { ...currency, createdAt: currency.createdAt ?? createdAt, updatedAt: currency.updatedAt ?? updatedAt } : currency);
  currencies.forEach(currency => {
    if (!organizationCurrencies.some(item => item.code === currency.code || item.id === currency.id)) organizationCurrencies.push(currency);
  });
  const exchangeRates = exchangeSamples.flatMap(({ code, rates }) => {
    const currency = organizationCurrencies.find(item => item.code === code);
    return currency ? rates.map((rate, index) => {
      const date = `2026-${String(index + 1).padStart(2, '0')}-01`;
      return { id: `demo-exchange-${code}-${date}`, fromCurrencyId: workspaceCurrencyId, toCurrencyId: currency.id, date, rate };
    }) : [];
  });
  const employeeCodeRecords = {
    ...data.employeeCodeRecords,
    grade: data.employeeCodeRecords.grade.length ? data.employeeCodeRecords.grade : demoGrades,
  };
  const organizationYearEndReviews = data.organizationYearEndReviews.some(review => sameFinancialYear(review, demoYearEndPeriod))
    ? data.organizationYearEndReviews : [...data.organizationYearEndReviews, {
      ...demoYearEndPeriod, reviewedAt: '2025-04-02T09:00:00+06:30', processedAt: '2025-04-03T10:00:00+06:30',
    }];
  const movementSamples = exampleMovements(data);
  return {
    ...data,
    organization: data.organization.map(populateOrganization),
    employees: data.employees.map(employee => {
      const profile = populateProfile(employee, employeeCodeRecords);
      const grade = movementSamples.find(sample => sample.employeeId === employee.id)?.after.grade;
      const gradeCode = grade && employeeCodeRecords.grade.find(item => item.name === grade);
      return gradeCode && !employee.gradeCodeId ? { ...profile, gradeCodeId: gradeCode.id } : profile;
    }),
    employeeCodeRecords,
    organizationCurrencies,
    organizationExchangeRates: restoreOrganizationExchangeRates([...data.organizationExchangeRates, ...exchangeRates], organizationCurrencies),
    organizationYearEndReviews,
    staffMovements: addMissing(data.staffMovements, movementSamples.sort((left, right) => right.date.localeCompare(left.date))),
    staffOperations: addMissing(data.staffOperations.map(populateWorkExperienceSample), exampleOperations({ ...data, employeeCodeRecords })),
    trainingRecords: data.trainingRecords.map((record, index) => record.id.startsWith('demo-training-') ? {
      ...record, date: record.date ?? `2026-11-${String(4 + index % 10).padStart(2, '0')}`,
      createdAt: record.createdAt ?? createdAt, updatedAt: record.updatedAt ?? updatedAt,
    } : record),
    medicalCheckups: data.medicalCheckups.map(record => record.id.startsWith('demo-medical-checkup-') ? {
      ...record, createdAt: record.createdAt ?? createdAt, updatedAt: record.updatedAt ?? updatedAt,
    } : record),
  };
}

const staffProfiles = [
  { id: 'EMP-0301', gender: 'Male', born: '1996-11-14', race: 'Bamar', religion: 'Buddhist', marital: 'Married', degree: 'A.G.T.I', study: 'Water operations' },
  { id: 'EMP-0302', gender: 'Female', born: '1998-11-26', race: 'Bamar', religion: 'Buddhist', marital: 'Single', degree: 'B.A', study: 'Facilities services' },
  { id: 'EMP-0248', gender: 'Male', born: '1994-05-16', race: 'Mixed', religion: 'Prefer not to say', marital: 'Married', degree: 'B.A', study: 'Human resources' },
  { id: 'EMP-0102', gender: 'Female', born: '1987-03-10', race: 'Mixed', religion: 'Prefer not to say', marital: 'Married', degree: 'MBA', study: 'Human resources' },
  { id: 'EMP-0115', gender: 'Male', born: '1988-06-17', race: 'Mixed', religion: 'Christian', marital: 'Married', degree: 'MBA', study: 'Accounting' },
  { id: 'EMP-0183', gender: 'Female', born: '1989-08-22', race: 'Mixed', religion: 'Christian', marital: 'Married', degree: 'MBA', study: 'Operations management' },
  { id: 'EMP-0206', gender: 'Female', born: '1997-12-03', race: 'Bamar', religion: 'Buddhist', marital: 'Single', degree: 'B.A', study: 'Community development' },
  { id: 'EMP-0221', gender: 'Male', born: '1995-09-06', race: 'Mixed', religion: 'Prefer not to say', marital: 'Single', degree: 'B.A', study: 'Public relations' },
  { id: 'EMP-0234', gender: 'Female', born: '1995-02-17', race: 'Bamar', religion: 'Buddhist', marital: 'Single', degree: 'B.Tech', study: 'Environmental science' },
  { id: 'EMP-0256', gender: 'Male', born: '1992-07-21', race: 'Bamar', religion: 'Buddhist', marital: 'Married', degree: 'B.E', study: 'Electrical engineering' },
  { id: 'EMP-0268', gender: 'Female', born: '1993-04-25', race: 'Mixed', religion: 'Christian', marital: 'Single', degree: 'B.E(Civil)', study: 'Water engineering' },
  { id: 'EMP-0279', gender: 'Male', born: '1989-01-13', race: 'Mon', religion: 'Buddhist', marital: 'Married', degree: 'B.A', study: 'Site safety' },
  { id: 'EMP-0285', gender: 'Female', born: '2000-10-30', race: 'Mixed', religion: 'Prefer not to say', marital: 'Single', degree: 'B.A', study: 'Office administration' },
  { id: 'EMP-0291', gender: 'Male', born: '2000-06-09', race: 'Bamar', religion: 'Buddhist', marital: 'Single', degree: 'B.Com', study: 'Accounting' },
];

const trainingOutlines: EmployeeCodeRecord[] = [
  { id: 'demo-course-induction', code: 'TR-101', name: 'Workplace induction', courseOutline: 'Company policies, site orientation, and HR self-service.' },
  { id: 'demo-course-equipment', code: 'TR-102', name: 'Equipment safety', courseOutline: 'Equipment inspections, safe operation, and incident reporting.' },
  { id: 'demo-course-first-aid', code: 'TR-103', name: 'First aid', courseOutline: 'Emergency response, basic first aid, and practice drills.' },
  { id: 'demo-course-payroll', code: 'TR-104', name: 'Payroll fundamentals', courseOutline: 'Payroll periods, authorised adjustments, and the monthly review.' },
].map(record => ({ ...record, ...sampleDates }));

function completeEmployeeSample(employee: Employee, catalogs: EmployeeCodeRecords) {
  const index = staffProfiles.findIndex(profile => profile.id === employee.id);
  const profile = staffProfiles[index];
  if (!profile) return employee;
  const number = 201 + index;
  const catalogId = (key: keyof EmployeeCodeRecords, code: string) => catalogs[key].find(record => record.code === code)?.id;
  const info = employee.staffInformation;
  const untouchedAssets = employeeAssets(employee).map(record => {
    if (record.id !== `demo-asset-${employee.id}` || record.updatedAt) return record;
    const code = record.asset === 'Laptop' ? 'P002' : record.asset === 'Mobile phone' ? 'P003' : 'P005';
    return {
      ...record, propertyTypeId: record.propertyTypeId ?? catalogId('property-type', code),
      createdAt: record.createdAt ?? `${record.issued}T09:00:00+06:30`, updatedAt,
      returned: record.returned ?? (employee.id === 'EMP-0268' ? '2026-11-24' : undefined),
    };
  });
  return {
    ...employee,
    dateOfBirth: employee.dateOfBirth ?? profile.born,
    gender: employee.gender ?? profile.gender,
    phone: employee.phone ?? `+95 9 000 000 ${number}`,
    race: employee.race ?? profile.race,
    religion: employee.religion ?? profile.religion,
    maritalStatus: employee.maritalStatus ?? profile.marital,
    nationalityId: employee.nationalityId ?? catalogId('nationality', 'Myanmar'),
    cardTypeId: employee.cardTypeId ?? catalogId('card-type', 'NRC'),
    nrcNumber: employee.nrcNumber ?? `DEMO-ID-${number}`,
    gradeCodeId: employee.gradeCodeId ?? catalogId('grade', employee.role.includes('Manager') ? 'G3' : 'G1') ?? catalogs.grade[0]?.id,
    staffInformation: {
      ...info,
      address: info?.address ?? info?.currentAddress ?? info?.permanentAddress ?? `${index + 12} Riverstone Avenue, Thanlyin`,
      emergencyPhone: info?.emergencyPhone ?? `+95 9 000 001 ${number}`,
    },
    educationRecords: (employee.educationRecords ?? (employee.education ? undefined : [{
      id: `demo-education-${employee.id}`, institution: 'Riverstone Training Institute',
      qualification: 'Professional training', degree: profile.degree, fieldOfStudy: profile.study,
      graduationYear: String(Number(profile.born.slice(0, 4)) + 21),
    }]))?.map(record => record.id === `demo-education-${employee.id}` && !record.degree ? { ...record, degree: profile.degree } : record),
    familyMembers: employee.familyMembers ?? [{
      id: `demo-family-${employee.id}`, name: `Jamie ${employee.name.split(' ').at(-1)}`,
      relationship: profile.marital === 'Married' ? 'Spouse' : 'Sibling',
      dateOfBirth: `${Number(profile.born.slice(0, 4)) + 2}${profile.born.slice(4)}`, occupationId: catalogId('occupation', '060'),
    }],
    bankAccount: employee.bankAccount === undefined ? {
      bankName: 'Demo Bank', accountReference: `DEMO-${employee.id.slice(-4)}`,
      accountTypeId: catalogId('bank-account-type', 'Saving'), branchId: catalogId('bank-branches', 'Thilawa'),
    } : employee.bankAccount,
    taxDetails: employee.taxDetails === undefined ? {
      taxpayerId: `DEMO-TIN-${number}`, spouseInsurance: profile.marital === 'Married' ? 'employee-and-spouse' as const : 'employee-only' as const,
    } : employee.taxDetails,
    assets: untouchedAssets.length || employee.assets ? untouchedAssets : undefined,
    overtimeInformation: employee.overtimeInformation ?? 'Use the assigned class rate and approved overtime hours.',
    attendanceCardNumber: employee.attendanceCardNumber ?? `ACE-CARD-${number}`,
  };
}

type EmployeePresentationData = Pick<PeopleDemoData, 'employees' | 'employeeCodeRecords' | 'staffMovements' | 'staffOperations' | 'medicalCheckups' | 'trainingRecords'> & {
  contractAlerts: ContractAlert[];
  employeePresentationVersion?: 1;
};

export function withEmployeePresentationSamples<T extends EmployeePresentationData>(data: T): T {
  if (data.employeePresentationVersion === 1) return data;
  const course = [...data.employeeCodeRecords.course];
  for (const sample of trainingOutlines) {
    if (!course.some(item => item.id === sample.id || item.name === sample.name || item.code === sample.code)) course.push(sample);
  }
  const employeeCodeRecords = { ...data.employeeCodeRecords, course };
  const employees = data.employees.map(employee => completeEmployeeSample(employee, employeeCodeRecords));
  const gradesById = new Map(employeeCodeRecords.grade.map(grade => [grade.id, grade.name]));
  const staffGrades = new Map(employees.map(employee => [employee.id, gradesById.get(employee.gradeCodeId ?? '')]));
  const trainingDefaults = new Map(demoTrainingRecords(initialEmployees).map(record => [record.id, record.hours]));
  const contractDefaults = new Map(demoContractAlerts(initialEmployees).map(record => [record.id, record.starts]));
  const staffOperations = data.staffOperations.map(record => {
    if (record.register === 'work-experience') return populateWorkExperienceSample(record);
    if (!record.id.startsWith('demo-staff-operation-')) return record;
    const index = Number(record.id.slice('demo-staff-operation-'.length));
    return { ...record, details: {
      ...(record.register === 'award' ? { amount: '50000' } : {}),
      ...(record.register === 'disciplinary' ? { order: `HR-2026-0${20 + index}` } : {}),
      ...(record.register === 'travel' ? { order: `TR-2026-0${20 + index}`, amount: index === 5 ? '85000' : '125000' } : {}),
      ...record.details,
    } };
  });
  return {
    ...data, employeePresentationVersion: 1, employeeCodeRecords, staffOperations,
    employees,
    staffMovements: data.staffMovements.map(record => {
      if (!record.id.startsWith('demo-movement-')) return record;
      const grade = staffGrades.get(record.employeeId) ?? 'Associate';
      return { ...record, before: { ...record.before, grade: record.before.grade ?? grade },
        after: { ...record.after, grade: record.after.grade ?? grade } };
    }),
    trainingRecords: data.trainingRecords.map((record, index) => trainingDefaults.has(record.id) ? {
      ...record, hours: record.hours ?? trainingDefaults.get(record.id),
      date: record.date ?? `2026-11-${String(4 + index % 10).padStart(2, '0')}`,
      courseId: record.courseId ?? course.find(item => item.name === record.course)?.id,
      createdAt: record.createdAt ?? createdAt, updatedAt: record.updatedAt ?? updatedAt,
    } : record),
    medicalCheckups: data.medicalCheckups.map(record => record.id.startsWith('demo-medical-checkup-') ? {
      ...record, createdAt: record.createdAt ?? createdAt, updatedAt: record.updatedAt ?? updatedAt,
    } : record),
    contractAlerts: data.contractAlerts.map(record => contractDefaults.has(record.id) && !record.starts
      ? { ...record, starts: contractDefaults.get(record.id) } : record),
  };
}

type ProfileChangeSampleWorkspace = {
  employees: Employee[];
  employeeProfileChanges: EmployeeProfileChangeRequest[];
  employeeProfileChangeSamplesVersion?: 1;
};

const familyChangeSample: EmployeeFamilyMember = {
  id: 'demo-profile-family-member', name: 'Lucy Carter', relationship: 'Sibling', dateOfBirth: '2000-09-12',
};

const previousDepartureNames = new Map([
  ['demo-movement-exit-001', 'Khin Yadanar'],
  ['demo-movement-exit-002', 'Aung Min Zaw'],
]);

export function withEnglishEmployeeProfileSamples<T extends ProfileChangeSampleWorkspace & Pick<PeopleDemoData, 'staffMovements'>>(
  data: T,
  resolveRelative?: (employeeId: string, member: EmployeeFamilyMember) => EmployeeFamilyMember,
): T {
  function renameMember(employeeId: string, member: EmployeeFamilyMember) {
    if (!member || typeof member !== 'object') return member;
    const sample = profileSamples.find(item => item.id === employeeId);
    if (sample && member.id === `demo-family-${employeeId}` && member.name === sample.previousRelative) {
      return { ...member, name: sample.relative };
    }
    if (employeeId === 'EMP-0234' && member.id === familyChangeSample.id && member.name === 'Yadanar Noe') {
      return { ...member, name: familyChangeSample.name };
    }
    return resolveRelative?.(employeeId, member) ?? member;
  }

  return {
    ...data,
    employees: data.employees.map(employee => Array.isArray(employee.familyMembers) ? {
      ...employee, familyMembers: employee.familyMembers.map(member => renameMember(employee.id, member)),
    } : employee),
    employeeProfileChanges: data.employeeProfileChanges.map(request => {
      if (request.change.kind !== 'family') return request;
      return { ...request, change: {
        ...request.change,
        before: request.change.before.map(member => renameMember(request.employeeId, member)),
        after: request.change.after.map(member => renameMember(request.employeeId, member)),
      } };
    }),
    staffMovements: data.staffMovements.map(record => {
      const sample = archivedDepartures.find(item => item.id === record.id && item.employeeId === record.employeeId);
      return sample && record.employeeName === previousDepartureNames.get(record.id)
        ? { ...record, employeeName: sample.employeeName } : record;
    }),
  };
}

export function withEmployeeProfileChangeSamples<T extends ProfileChangeSampleWorkspace>(data: T): T {
  if (data.employeeProfileChangeSamplesVersion === 1) return data;
  const samples: EmployeeProfileChangeRequest[] = [];
  const prepare = (employeeId: string, id: string, submittedAt: string, draft: (employee: Employee) => EmployeeProfileChangeDraft) => {
    const employee = data.employees.find(person => person.id === employeeId && person.email?.endsWith('@studio.demo') && !person.employmentEndedOn);
    if (!employee) return;
    const choice = draft(employee);
    if (data.employeeProfileChanges.some(record => record.id === id
      || (record.employeeId === employeeId && record.change.kind === choice.kind))) return;
    const change = prepareEmployeeProfileChange(employee, choice);
    if (typeof change !== 'string') samples.push({ id, employeeId, submittedAt, change, status: 'Pending' });
  };

  prepare('EMP-0302', 'demo-profile-contact', '2026-11-18T09:20:00+06:30', employee => ({
    kind: 'contact', values: { ...employeeContactInformation(employee), phone: '+95 9 000 000 241' },
  }));
  prepare('EMP-0234', 'demo-profile-family', '2026-11-17T11:10:00+06:30', employee => ({
    kind: 'family', values: [...(employee.familyMembers ?? []), familyChangeSample],
  }));

  return { ...data, employeeProfileChangeSamplesVersion: 1, employeeProfileChanges: [...data.employeeProfileChanges, ...samples] };
}
