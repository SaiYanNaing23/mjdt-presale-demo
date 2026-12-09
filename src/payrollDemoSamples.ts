import { formatDate, isPayrollGroupEmployeeEligible, payrollGroupDateRange, type Employee, type EmployeePayrollAssignment,
  type FinancialYear, type PayrollAdjustment, type PayrollAllowanceType, type PayrollDeductionType, type PayrollInsuranceType,
  type PayrollGeneratedRow, type PayrollGroup } from './data';
import { WORKSPACE_ADMIN_ID } from './accessControl';
import type { EmployeeCodeRecords } from './employeeCodeSetup';
import type { OrganizationCurrency } from './organizationManagement';
import { buildPayrollBonusRecords, type PayrollBonusRecord, type PayrollBonusSetup } from './payrollBonus';
import { calculatePayrollInsurance, insuranceAmount, type PayrollInsuranceDeduction } from './payrollInsurance';
import { defaultPayrollPayType, demoPayrollWindow, payrollPeriods, type PayrollPayType } from './payrollProcess';
import type { SsbRate } from './payrollSsb';
import { estimateMyanmarMonthlyIncomeTax } from './payrollTax';
import type { PayrollTaxAdjustment } from './payrollTaxAdjustments';

type PayrollDemoSampleData = {
  employees: Employee[];
  employeeCodeRecords: EmployeeCodeRecords;
  financialYear: FinancialYear | null;
  organizationCurrencies: OrganizationCurrency[];
  payrollPeriodWindow: FinancialYear | null;
  payrollAllowanceTypes: PayrollAllowanceType[];
  payrollDeductionTypes: PayrollDeductionType[];
  payrollInsuranceTypes: PayrollInsuranceType[];
  payrollInsuranceDeductions: PayrollInsuranceDeduction[];
  payrollPayTypes: PayrollPayType[];
  payrollAdjustments: PayrollAdjustment[];
  payrollGroups: PayrollGroup[];
  payrollBonuses: PayrollBonusRecord[];
  payrollBonusSetup: PayrollBonusSetup;
  payrollTaxAdjustments: PayrollTaxAdjustment[];
  ssbRates: SsbRate[];
  payrollDemoSamplesVersion?: 1;
  payrollDemoDetailsVersion?: 1;
  payrollComparisonSampleVersion?: 1;
  payrollInsuranceReportSampleVersion?: 1;
};

const createdAt = '2026-09-08T10:00:00+06:30';
const updatedAt = '2026-10-06T13:30:00+06:30';
const staffIds = ['EMP-0102', 'EMP-0302', 'EMP-0115'] as const;
const sampleSscNumbers = new Map(staffIds.map((employeeId, index): [string, string] => [employeeId, `DEMO-SSC-${101 + index}`]));
const sampleSscGroups = new Set(['demo-payroll-2026-03', 'demo-payroll-2026-09', 'demo-payroll-2026-10']);
const insuranceTypeId = 'life-insurance';
const fixedSampleIds = ['EMP-0301', 'EMP-0206'] as const;
const sampleDeductions: PayrollDeductionType[] = [
  { id: 'demo-uniform-deduction', code: 'UNIFORM', name: 'Uniform repayment', createdAt, updatedAt },
  { id: 'demo-staff-loan-deduction', code: 'STAFF-LOAN', name: 'Staff loan installment', createdAt, updatedAt },
];
const sampleAllowances: PayrollAllowanceType[] = [
  { id: 'demo-transport-allowance', code: 'TRANSPORT', name: 'Transportation allowance', allowanceAmount: 40000,
    payMethod: 'Fixed Amount', includeInPayroll: true, createdAt, updatedAt },
  { id: 'demo-meal-allowance', code: 'MEAL', name: 'Meal allowance', allowanceAmount: 25000,
    payMethod: 'Fixed Amount', includeInPayroll: true, createdAt, updatedAt },
];
const samplePayType: PayrollPayType = { id: 'demo-pay-type-contract', code: 'DEMO-CONTRACT', name: 'Contract Staff', createdAt, updatedAt };

function sameCatalogEntry(left: { id: string; code?: string; name: string }, right: typeof left) {
  return left.id === right.id || left.name.toLowerCase() === right.name.toLowerCase()
    || Boolean(left.code && left.code.toLowerCase() === right.code?.toLowerCase());
}

function supplementCatalog<T extends { id: string; code?: string; name: string }>(records: T[], samples: readonly T[]) {
  return [...records, ...samples.filter(sample => !records.some(record => sameCatalogEntry(record, sample)))];
}

function samplePayrollRow(employee: Employee, period: string, index: number, bonus: number, insurance: number): PayrollGeneratedRow {
  const allowanceItems = [
    { name: 'Transportation allowance', amount: employee.allowance },
    { name: 'Travel allowance', amount: 25000 + index * 5000 },
    { name: 'Retroactive travel allowance', amount: index === 1 ? 5000 : 0 },
    { name: 'Shift Leader allowance', amount: index === 0 ? 25000 : 0 },
    { name: 'Remuneration allowance', amount: index === 2 ? 10000 : 0 },
    { name: 'Earned leave encashment', amount: index === 2 ? 20000 : 0 },
    { name: 'Retroactive overtime pay', amount: index === 1 ? 7000 : 0 },
  ];
  const allowance = allowanceItems.reduce((total, item) => total + item.amount, 0);
  const overtimePay = (index + 1) * 12000;
  const lateDeduction = index === 1 ? 500 : 0;
  const unpaidLeaveDeduction = index === 2 ? 18000 : 0;
  const loan = index === 0 ? 25000 : 0;
  const saving = (index + 1) * 5000;
  const deductionItems = [{ name: 'Uniform repayment', amount: employee.deduction }];
  const deduction = employee.deduction + lateDeduction + unpaidLeaveDeduction + loan;
  const ssbEmployee = 6000;
  const ssbEmployer = 9000;
  const oneTimeAllowance = allowance - employee.allowance;
  const incomeTax = estimateMyanmarMonthlyIncomeTax(employee.salary + employee.allowance, period,
    overtimePay + bonus + oneTimeAllowance, ssbEmployee, undefined, insurance) ?? 0;
  const grossPay = employee.salary + allowance + overtimePay + bonus;
  return {
    employeeId: employee.id, staffNo: employee.staffNo || employee.id, name: employee.name, department: employee.department,
    role: employee.role, salary: employee.salary, actualPay: employee.salary, currency: 'MMK', payType: defaultPayrollPayType.name,
    shiftCode: employee.shift, workingDays: 22 - index, offDays: Number(payrollGroupDateRange({ period }).to.slice(-2)) - 22 + index,
    allowance, allowanceItems, oneTimeAllowance, bonus, overtimeHours: (index + 1) * 4, overtimePay,
    deduction, deductionItems, lateDeduction, unpaidLeaveDeduction, loan, saving, employerProvidentFund: saving * 2,
    payrollAdjustment: 0, insurance, insuranceRelief: insurance, ssbEmployee, ssbEmployer, ssbNumber: sampleSscNumbers.get(employee.id),
    approvedLeaveDays: index, unpaidLeaveDays: index === 2 ? 1 : 0, lateArrivals: index === 1 ? 1 : 0,
    lateMinutes: index === 1 ? 10 : 0, unpaidLeaveWorkDays: index === 2 ? 1 : 0, grossPay, incomeTax,
    netPay: grossPay - deduction - incomeTax - ssbEmployee - saving - insurance,
  };
}

function samplePayrollGroups(people: readonly Employee[], bonuses: readonly PayrollBonusRecord[], insurance: readonly PayrollInsuranceDeduction[],
  periods: readonly string[] = ['2026-10', '2026-09']): PayrollGroup[] {
  return periods.flatMap(period => {
    const { from, to } = payrollGroupDateRange({ period });
    const eligible = people.filter(employee => isPayrollGroupEmployeeEligible(employee, to)
      && (!employee.employmentEndedOn || employee.employmentEndedOn >= from));
    if (!eligible.length) return [];
    const label = formatDate(from, { month: 'long', year: 'numeric' });
    const generatedAt = `${to}T14:30:00+06:30`;
    const group = {
      id: `demo-payroll-${period}`, name: `${label} sample payroll`, ownerId: WORKSPACE_ADMIN_ID, period, from, to,
      notes: 'Sample payroll for the presale demo.', employeeIds: eligible.map(employee => employee.id),
      departments: [...new Set(eligible.map(person => person.department))], payTypeId: defaultPayrollPayType.id,
      payType: defaultPayrollPayType.name, generatedAt,
      rows: eligible.map((person, index) => samplePayrollRow(person, period, index,
        bonuses.find(bonus => bonus.employeeId === person.id && bonus.serviceMonth === period)?.amount ?? 0,
        insurance.filter(entry => entry.employeeId === person.id && entry.month === period)
          .reduce((total, entry) => total + insuranceAmount(entry, person.salary), 0))),
    };
    return [period === '2026-10' ? { ...group, status: 'Generated' as const } : { ...group, status: 'Published' as const, publishedAt: generatedAt }];
  });
}

function withInitialPayrollSamples<T extends PayrollDemoSampleData>(data: T): T {
  if (data.payrollDemoSamplesVersion === 1) return data;
  const allowanceTypes = supplementCatalog(data.payrollAllowanceTypes, sampleAllowances);
  const deductionTypes = supplementCatalog(data.payrollDeductionTypes, sampleDeductions);
  const typeFor = (kind: 'allowance' | 'deduction', index: number) => {
    const catalog = kind === 'allowance' ? allowanceTypes : deductionTypes;
    const samples = kind === 'allowance' ? sampleAllowances : sampleDeductions;
    return catalog.find(type => sameCatalogEntry(type, samples[index]))?.id ?? samples[index].id;
  };
  const roster = staffIds.flatMap(id => data.employees.filter(employee => employee.id === id));
  const hasFixedAllowance = data.employees.some(employee => Boolean(employee.allowanceAssignments?.length));
  const hasFixedDeduction = data.employees.some(employee => Boolean(employee.deductionAssignments?.length));
  const bank = data.employeeCodeRecords.bank.find(item =>
    data.employeeCodeRecords['bank-branches'].some(branch => branch.bankId === item.id)) ?? data.employeeCodeRecords.bank[0];
  const bankBranch = data.employeeCodeRecords['bank-branches'].find(branch => !branch.bankId || branch.bankId === bank?.id);
  const employees = data.employees.map(employee => {
    const staffIndex = roster.indexOf(employee);
    if (staffIndex >= 0) return {
      ...employee,
      phone: employee.phone || `+95 9 000 000 10${staffIndex}`,
      nrcNumber: employee.nrcNumber || `DEMO-NRC-10${staffIndex}`,
      ...(employee.bankAccount === undefined && bank && bankBranch ? {
        bankAccount: { bankName: bank.name, bankId: bank.id, branchId: bankBranch.id, accountReference: `DEMO-${100230 + staffIndex}` },
      } : {}),
      staffInformation: { currentAddress: `${21 + staffIndex} Demo Park Road, Yangon`, ...employee.staffInformation },
    };
    const fixedIndex = fixedSampleIds.findIndex(id => id === employee.id);
    if (fixedIndex < 0) return employee;
    const assignment = (kind: 'allowance' | 'deduction'): EmployeePayrollAssignment => ({
      typeId: typeFor(kind, fixedIndex), amount: fixedIndex === 0 ? (kind === 'allowance' ? 30000 : 10000) : 0,
      ...(fixedIndex === 1 ? (kind === 'allowance' ? { percentageOfBasicPay: 3 } : { multiplyBasicPayWith: 0.02 })
        : { changedAmount: kind === 'allowance' ? 35000 : 12000, targetDate: '2027-02-01' }),
      startDate: '2026-12-01', additionalAmount: fixedIndex === 0 ? 0 : 2500,
      remark: kind === 'allowance' ? 'Monthly workplace support' : 'Monthly equipment installment', createdAt, updatedAt,
    });
    return {
      ...employee,
      ...(hasFixedAllowance ? {} : { allowanceAssignments: [assignment('allowance')] }),
      ...(hasFixedDeduction ? {} : { deductionAssignments: [assignment('deduction')] }),
    };
  });
  const periods = payrollPeriods(data.payrollPeriodWindow ?? data.financialYear ?? demoPayrollWindow);
  const adjustmentRange = periods.find(range => range.period === '2026-10');
  const taxRoster = data.employees.filter(employee => employee.id === 'EMP-0102' || employee.id === 'EMP-0248');
  const payrollTaxAdjustments = data.payrollTaxAdjustments.length || !adjustmentRange ? data.payrollTaxAdjustments
    : taxRoster.map((employee, index) => ({ employeeId: employee.id, from: adjustmentRange.from, to: adjustmentRange.to,
      amount: 24000 + index * 3500, remark: 'Fictional withholding reconciliation' }));
  const payrollAdjustments = [...data.payrollAdjustments];
  for (const kind of ['allowance', 'deduction'] as const) {
    if (data.payrollAdjustments.some(entry => entry.kind === kind)) continue;
    roster.slice(0, 2).forEach((employee, index) => payrollAdjustments.push({
      id: `demo-payroll-${kind}-${employee.id}`, kind, typeId: typeFor(kind, index), employeeId: employee.id,
      month: '2026-10', amount: (kind === 'allowance' ? 35000 : 15000) + index * 5000, additionalAmount: 2500,
      createdAt, updatedAt,
    }));
  }
  const payrollBonuses = data.payrollBonuses.length ? data.payrollBonuses : buildPayrollBonusRecords(roster, '2026-09', updatedAt);
  const groups = samplePayrollGroups(roster, payrollBonuses, data.payrollInsuranceDeductions).filter(sample =>
    !data.payrollGroups.some(group => group.id === sample.id || (group.status === sample.status
      && group.status !== 'Draft' && group.rows.length > 0)));
  const existingBaht = data.organizationCurrencies.find(currency => currency.code === 'THB' || currency.id === 'THB');
  const baht: OrganizationCurrency = existingBaht ?? { id: 'THB', code: 'THB', name: 'Thai baht', homeCurrency: false, createdAt, updatedAt };
  return {
    ...data, employees, payrollDemoSamplesVersion: 1,
    payrollAllowanceTypes: allowanceTypes, payrollDeductionTypes: deductionTypes,
    payrollPayTypes: supplementCatalog(data.payrollPayTypes, [samplePayType]),
    payrollAdjustments, payrollTaxAdjustments, payrollBonuses,
    payrollGroups: [...data.payrollGroups, ...groups],
    organizationCurrencies: existingBaht ? data.organizationCurrencies : [...data.organizationCurrencies, baht],
    ssbRates: data.ssbRates.length ? data.ssbRates : [{
      id: 'demo-ssb-thb', currencyId: baht.id, mode: 'percentage', createdAt, updatedAt,
      bands: [
        { lowerLimit: 0, upperLimit: 15000, employee: 2, employer: 3 },
        { lowerLimit: 15001, upperLimit: 100000, employee: 2.5, employer: 3.5 },
      ],
    }],
  };
}

function withPayrollDemoDetails<T extends PayrollDemoSampleData>(data: T): T {
  if (data.payrollDemoDetailsVersion === 1) return withInitialPayrollSamples(data);
  const insuranceType = data.payrollInsuranceTypes.find(type => type.id === insuranceTypeId);
  const insuranceMonth = data.payrollDemoSamplesVersion === 1 ? '2026-12' : '2026-10';
  const demoInsurance: PayrollInsuranceDeduction[] = !insuranceType ? [] : ([
    { id: 'demo-payroll-insurance-employee', employeeId: staffIds[0], month: insuranceMonth, insuredPerson: 'Employee',
      payMethod: 'Constant Amount', amount: 12500, additionalAmount: 0 },
    { id: 'demo-payroll-insurance-spouse', employeeId: staffIds[0], month: insuranceMonth, insuredPerson: 'Spouse',
      payMethod: 'Percentage Of Basic Pay', amount: 0.3, additionalAmount: 1200 },
  ] satisfies Omit<PayrollInsuranceDeduction, 'typeId'>[]).filter(entry => data.employees.some(employee => employee.id === entry.employeeId))
    .map(entry => ({ ...entry, typeId: insuranceType.id, createdAt, updatedAt }));
  const payrollInsuranceDeductions = data.payrollInsuranceDeductions.length ? data.payrollInsuranceDeductions : demoInsurance;
  const setupMonth = ['2026-12', '2027-01', '2027-02'].find(month => !data.payrollBonuses.some(bonus => bonus.serviceMonth === month));
  const payrollBonusSetup = Object.keys(data.payrollBonusSetup).length || !setupMonth ? data.payrollBonusSetup : { [setupMonth]: false };
  const employeesById = new Map(data.employees.map(employee => [employee.id, employee]));
  const payrollGroups = data.payrollGroups.map(group => {
    if (group.status === 'Draft' || !['demo-payroll-2026-09', 'demo-payroll-2026-10'].includes(group.id)) return group;
    const daysInPeriod = Number(payrollGroupDateRange({ period: group.period }).to.slice(-2));
    return { ...group, rows: group.rows.map(row => ({
      ...row,
      actualPay: row.actualPay ?? row.salary,
      shiftCode: row.shiftCode ?? employeesById.get(row.employeeId)?.shift,
      offDays: row.offDays ?? (row.workingDays === undefined ? undefined : Math.max(0, daysInPeriod - row.workingDays)),
      employerProvidentFund: row.employerProvidentFund ?? (row.saving === undefined ? undefined : row.saving * 2),
      payrollAdjustment: row.payrollAdjustment ?? 0,
      unpaidLeaveWorkDays: row.unpaidLeaveWorkDays ?? row.unpaidLeaveDays,
    })) };
  });
  return withInitialPayrollSamples({
    ...data, payrollDemoDetailsVersion: 1, payrollInsuranceDeductions, payrollBonusSetup, payrollGroups,
    payrollAllowanceTypes: data.payrollAllowanceTypes.map(type => type.id === 'travel-allowance'
      && type.name === 'Travel Allowance' && !type.updatedAt ? {
        ...type, code: type.code ?? 'TRAVEL', allowanceAmount: type.allowanceAmount ?? 25000,
        createdAt: type.createdAt ?? createdAt, updatedAt,
      } : type),
    payrollInsuranceTypes: data.payrollInsuranceTypes.map(type => type.id === insuranceTypeId && !type.updatedAt
      ? { ...type, updatedAt } : type),
  });
}

function withInsuranceReportSample<T extends PayrollDemoSampleData>(data: T): T {
  if (data.payrollInsuranceReportSampleVersion === 1) return data;
  const month = '2026-08';
  const employee = data.employees.find(person => person.id === staffIds[0]);
  const life = data.payrollInsuranceTypes.find(type => type.id === insuranceTypeId && type.name === 'Life Insurance');
  const seeded = { ...data, payrollInsuranceReportSampleVersion: 1 as const };
  if (!employee || !life || !data.payrollGroups.some(group => group.id === 'demo-payroll-2026-09')
    || data.payrollGroups.some(group => group.period === month)) return seeded;
  const entries: PayrollInsuranceDeduction[] = [
    { id: 'demo-august-life-employee', typeId: life.id, employeeId: employee.id, month, insuredPerson: 'Employee',
      payMethod: 'Constant Amount', amount: 12500, additionalAmount: 0 },
    { id: 'demo-august-life-spouse', typeId: life.id, employeeId: employee.id, month, insuredPerson: 'Spouse',
      payMethod: 'Percentage Of Basic Pay', amount: 0.3, additionalAmount: 1200 },
  ];
  const [sample] = samplePayrollGroups([employee], [], entries, [month]);
  if (sample?.status !== 'Published') return seeded;
  const grade = data.employeeCodeRecords.grade.find(item => item.id === employee.gradeCodeId)?.name;
  const breakdown = calculatePayrollInsurance(entries, [life], employee.salary);
  return { ...seeded, payrollGroups: [...data.payrollGroups, {
    ...sample, id: 'demo-payroll-insurance-2026-08', name: 'August 2026 insurance sample payroll',
    rows: sample.rows.map(row => ({ ...row, grade, ...breakdown })),
  }] };
}

export function withPayrollDemoSamples<T extends PayrollDemoSampleData>(workspace: T): T {
  const details = withPayrollDemoDetails(workspace);
  const payrollGroups = details.payrollGroups.map(group => {
    if (group.status === 'Draft' || !sampleSscGroups.has(group.id)) return group;
    return { ...group, rows: group.rows.map(row => row.ssbNumber === undefined && sampleSscNumbers.has(row.employeeId)
      ? { ...row, ssbNumber: sampleSscNumbers.get(row.employeeId) } : row) };
  });
  const data = { ...details, payrollGroups };
  if (data.payrollComparisonSampleVersion === 1) return withInsuranceReportSample(data);
  const hasPriorYear = data.payrollGroups.some(group => group.period >= '2025-04' && group.period <= '2026-03');
  const hasDemoHistory = data.payrollGroups.some(group => group.id === 'demo-payroll-2026-09');
  const staff = data.employees.filter(person => staffIds.some(id => id === person.id));
  const samples = hasDemoHistory && !hasPriorYear ? samplePayrollGroups(staff, [], [], ['2026-03']) : [];
  return withInsuranceReportSample({ ...data, payrollComparisonSampleVersion: 1, payrollGroups: [...data.payrollGroups, ...samples] });
}
