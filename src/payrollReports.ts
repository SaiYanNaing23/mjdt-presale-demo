import { formatDate, payrollGroupDateRange, type Employee, type EmployeeBankAccount, type FinancialYear, type PayrollGeneratedRow, type PayrollGroup } from './data';
import type { OrganizationReportDocument } from './organizationReportExport';
import { defaultPayrollPayType } from './payrollProcess';
import { comparePayrollDepartmentOrder } from './payrollDepartmentOrder';

export const payrollReportOptions = [
  { value: 'detail', label: 'Payroll Detail', period: 'month', payFilters: true },
  { value: 'summary', label: 'Payroll Summary', period: 'month', payFilters: true },
  { value: 'history', label: 'Payroll History', period: 'history', payFilters: true },
  { value: 'history-summary', label: 'Payroll History Summary', period: 'history', payFilters: true },
  { value: 'financial-year', label: 'Payroll Report By Financial Year', period: 'year' },
  { value: 'financial-year-comparison', label: 'Payroll Report Comparison By Financial Year', period: 'comparison' },
  { value: 'allowance-detail', label: 'Allowance Detail(By Payroll Month)', period: 'month' },
  { value: 'deduction-detail', label: 'Deduction Detail Listing', period: 'month' },
  { value: 'insurance-deduction', label: 'Insurance Deduction Listing', period: 'months' },
  { value: 'monthly-tax', label: 'Monthly Tax Report', period: 'months' },
  { value: 'tax-financial-year', label: 'Tax Report By Financial Year', period: 'year' },
  { value: 'tax-listing', label: 'Tax Listing', period: 'history' },
  { value: 'ssc-listing', label: 'SSC Listing', period: 'history' },
  { value: 'bank-payroll', label: 'Bank Information For Payroll', period: 'month' },
  { value: 'payslip', label: 'Payslip', period: 'month' },
  { value: 'payslip-whole-year', label: 'Payslip For Whole Year', period: 'months', payFilters: true },
] as const;

export type PayrollReportOption = typeof payrollReportOptions[number];
export const payrollReportPath = (id: PayrollReportOption['value']) => `payroll/reports/${id}`;
const payrollReportPaths = new Set([...payrollReportOptions.map(({ value }) => payrollReportPath(value)), 'payroll/tax', 'payroll/bank']);
export const isPayrollReportPath = (path: string) => payrollReportPaths.has(path);
export const payrollHistoryFields = [
  'StaffNo', 'StaffName', 'Department', 'Position', 'ShiftCode', 'BasicPay', 'ActualPay', 'Currency', 'WorkingDay',
  'OffDay', 'Allowance', 'Bonus', 'Overtime', 'Deduction', 'AttendanceDeduction', 'LeaveDeduction',
  'Loan', 'Insurance', 'GrossPay', 'Tax', 'SSC', 'SSCForEmployer', 'ProvidentFund', 'ProvidentFundForEmployer',
  'NetPay', 'Adjustment', 'PayType',
] as const;
export type PayrollHistoryField = typeof payrollHistoryFields[number];
type ReportTable = OrganizationReportDocument['tables'][number];
type Cell = ReportTable['rows'][number][number];
type Amount = number | null | undefined;

export type PayrollReportRow = PayrollGeneratedRow & {
  employee?: Employee;
  staffNo: string;
  currency: string;
  payType: string;
  from: string;
  to: string;
  period: string;
};

export function payrollReportRows(groups: readonly PayrollGroup[], employees: readonly Employee[], history: boolean) {
  const people = new Map(employees.map(employee => [employee.id, employee]));
  return groups.flatMap(group => {
    if (group.status === 'Draft' || (history && group.status !== 'Published')) return [];
    const { from, to } = payrollGroupDateRange(group);
    return group.rows.map((row): PayrollReportRow => {
      const employee = people.get(row.employeeId);
      const payType = row.payType || group.payType;
      return {
        ...row, employee, from, to, period: group.period,
        staffNo: row.staffNo || employee?.staffNo || row.employeeId,
        currency: row.currency || 'MMK',
        payType: !payType || payType === 'Permanent' ? defaultPayrollPayType.name : payType,
      };
    });
  }).sort((left, right) => left.staffNo.localeCompare(right.staffNo, undefined, { numeric: true }) || left.to.localeCompare(right.to));
}

export const payrollReportDate = (value: string) => formatDate(value, { day: '2-digit', month: '2-digit', year: 'numeric' });
export const payrollMonthName = (value: string) => formatDate(`${value}-01`, { month: 'long', year: 'numeric' });

const cell = (value: Amount, missing: Cell = 'Not recorded'): Cell => value === null ? 'Needs review' : value ?? missing;
export const hasRecordedSscContribution = (row: PayrollGeneratedRow) => typeof row.ssbEmployee === 'number' || typeof row.ssbEmployer === 'number';
const reportedGross = (row: PayrollReportRow): Amount => row.grossPay === null ? null : row.grossPay - row.deduction;
const netBeforeSaving = (row: PayrollReportRow): Amount => row.netPay === null ? null : row.netPay + (row.saving ?? 0);
const deductionTotal = (row: PayrollReportRow): Amount => row.lateDeduction === null || row.unpaidLeaveDeduction === null
  ? null : row.deduction;
const regularDeduction = (row: PayrollReportRow) => row.deductionItems?.reduce((sum, item) => sum + item.amount, 0)
  ?? row.deduction - (row.lateDeduction ?? 0) - (row.unpaidLeaveDeduction ?? 0) - (row.loan ?? 0);

function allowanceAmount(row: PayrollReportRow, pattern: RegExp) {
  return row.allowanceItems?.reduce((sum, item) => sum + (pattern.test(item.name) ? item.amount : 0), 0);
}

const mjtdAmountColumns = [
  'Basic Pay', 'Actual Pay', 'Allowance (Transportation)', 'Allowance (Travel)', 'Retroactive pay for allowance (Travel)',
  'Allowance (Shift Leader)', 'Remuneration Allowance', 'Enchashment for earn leave', 'Overtime',
  'Bonus (Myanmar New Year /Evalulation)', 'Retroactive pay for OT+Basic Pay', 'Income Tax', 'SSB', 'Deduction', 'Insurance', 'Net Salary (Kyats)',
];

function mjtdAmounts(row: PayrollReportRow): Cell[] {
  return [
    row.salary, row.actualPay ?? row.salary, cell(allowanceAmount(row, /transport|professional/i)),
    cell(allowanceAmount(row, /^(?!.*retroactive).*travel/i)),
    cell(allowanceAmount(row, /retroactive.*travel|travel.*retroactive/i)),
    cell(allowanceAmount(row, /shift (?:lead|level)/i)), cell(allowanceAmount(row, /remuneration/i)),
    cell(allowanceAmount(row, /encashment|enchashment|earn(?:ed)? leave/i)), cell(row.overtimePay),
    cell(row.bonus, 0), cell(allowanceAmount(row, /retroactive.*(?:\bot\b|overtime|basic pay)/i)),
    cell(row.incomeTax), cell(row.ssbEmployee), cell(deductionTotal(row)), cell(row.insurance, 0), cell(row.netPay),
  ];
}

function groupReportRows(rows: readonly PayrollReportRow[], key: (row: PayrollReportRow) => string) {
  const groups = new Map<string, PayrollReportRow[]>();
  for (const row of rows) {
    const label = key(row);
    const members = groups.get(label);
    if (members) members.push(row);
    else groups.set(label, [row]);
  }
  return groups;
}

function aggregateAmounts(rows: readonly Cell[][], columns: number, requireAll: readonly number[] = []) {
  return Array.from({ length: columns }, (_, index) => {
    const cells = rows.map(row => row[index]);
    const values = cells.filter(value => typeof value === 'number');
    const unavailable = cells.includes('Needs review') ? 'Needs review' : 'Not recorded';
    if (!rows.length) return 'No payroll';
    if (!values.length || (requireAll.includes(index) && values.length < rows.length)) return unavailable;
    return values.reduce((total, value) => total + value, 0);
  });
}

export function payrollFinancialYearComparison(rows: readonly PayrollReportRow[], years: readonly FinancialYear[]): ReportTable {
  const departments = [...groupReportRows(rows, row => row.department)]
    .sort(([left], [right]) => comparePayrollDepartmentOrder(left, right));
  const columns = ['Department', 'Financial Year', 'Currency', 'Basic Pay', 'Actual Pay', 'Net Pay'];
  return { columns, rows: departments.flatMap(([name, staff]) => years.flatMap(year => {
    const payroll = staff.filter(row => row.to >= year.startDate && row.to <= year.endDate);
    const label = `${payrollReportDate(year.startDate)} – ${payrollReportDate(year.endDate)}`;
    return [...groupReportRows(payroll, row => row.currency)].map(([currency, entries]) => [name, label, currency,
      ...aggregateAmounts(entries.map(row => [row.salary, row.actualPay ?? row.salary, cell(row.netPay)]), 3, [2]),
    ]);
  })) };
}

const historySummaryColumns = ['Basic Pay', 'Actual Pay', 'Allowance', 'Overtime', 'Bonus', 'Deduction', 'Leave Deduction', 'Attendance Deduction',
  'Loan', 'Insurance', 'Gross Pay', 'Tax', 'SSC', 'Adjustment', 'Net Pay', 'Saving', 'Total Net Pay'];

function historySummaryAmounts(row: PayrollReportRow): Cell[] {
  return [
    row.salary, row.actualPay ?? row.salary, row.allowance, cell(row.overtimePay), cell(row.bonus, 0), regularDeduction(row), cell(row.unpaidLeaveDeduction), cell(row.lateDeduction),
    cell(row.loan, 0), cell(row.insurance, 0), cell(reportedGross(row)), cell(row.incomeTax), cell(row.ssbEmployee),
    cell(row.payrollAdjustment), cell(netBeforeSaving(row)), cell(row.saving, 0), cell(row.netPay),
  ];
}

function historyFieldsFor(row: PayrollReportRow): Record<PayrollHistoryField, Cell> {
  return {
    StaffNo: row.staffNo, StaffName: row.name, Department: row.department, Position: row.role,
    ShiftCode: row.shiftCode || 'Not recorded', BasicPay: row.salary, ActualPay: row.actualPay ?? row.salary, Currency: row.currency,
    WorkingDay: cell(row.workingDays), OffDay: cell(row.offDays),
    Allowance: row.allowance, Bonus: cell(row.bonus, 0), Overtime: cell(row.overtimePay), Deduction: regularDeduction(row),
    AttendanceDeduction: cell(row.lateDeduction), LeaveDeduction: cell(row.unpaidLeaveDeduction),
    Loan: cell(row.loan, 0), Insurance: cell(row.insurance, 0), GrossPay: cell(reportedGross(row)), Tax: cell(row.incomeTax),
    SSC: cell(row.ssbEmployee), SSCForEmployer: cell(row.ssbEmployer), ProvidentFund: cell(row.saving, 0),
    ProvidentFundForEmployer: cell(row.employerProvidentFund),
    NetPay: cell(netBeforeSaving(row)), Adjustment: cell(row.payrollAdjustment), PayType: row.payType,
  };
}

function taxForFinancialYear(rows: readonly PayrollReportRow[], graph: boolean): ReportTable[] {
  const currencies = [...groupReportRows(rows, row => row.currency)];
  const taxTotal = (staff: readonly PayrollReportRow[]) => aggregateAmounts(staff.map(row => [cell(row.incomeTax)]), 1, [0])[0];
  const staffColumns = ['Staff No', 'Full Name', 'Department'];
  if (!currencies.length) return [{ columns: graph ? ['Payroll Month', 'Tax'] : [...staffColumns, 'Total'], rows: [] }];
  return currencies.map(([currency, entries]) => {
    const title = currencies.length > 1 ? `Tax (${currency})` : undefined;
    const months = [...groupReportRows(entries, row => row.period)].sort(([left], [right]) => left.localeCompare(right));
    if (graph) return { title, columns: ['Payroll Month', 'Tax'], rows: months.map(([month, staff]) => [payrollMonthName(month), taxTotal(staff)]) };
    return {
      title,
      columns: [...staffColumns, ...months.map(([month]) => payrollMonthName(month)), 'Total'],
      rows: [...[...groupReportRows(entries, row => row.employeeId).values()].map(staff => {
        const latest = staff[staff.length - 1];
        return [latest.staffNo, latest.name, latest.department,
          ...months.map(([month]) => taxTotal(staff.filter(row => row.period === month))), taxTotal(staff)];
      }), ['Total', ' ', ' ', ...months.map(([, staff]) => taxTotal(staff)), taxTotal(entries)]],
    };
  });
}

function wholeYearPayslips(rows: readonly PayrollReportRow[]): ReportTable[] {
  const identityColumns = ['From Date', 'To Date', 'Position', 'Department', 'Shift', 'Currency'];
  const amountColumns = ['Basic Pay', 'Actual Pay', 'Working Days', 'Allowance', 'Bonus', 'Overtime', 'Deduction',
    'Attendance Deduction', 'Leave Deduction', 'Loan', 'Insurance', 'Gross Pay', 'Tax', 'SSC', 'Net Pay', 'Provident Fund', 'Total Net Pay'];
  const columns = [...identityColumns, ...amountColumns];
  if (!rows.length) return [{ columns, rows: [] }];
  return [...groupReportRows(rows, row => row.employeeId).values()].flatMap(staff => {
    const currencies = [...groupReportRows(staff, row => row.currency)];
    return currencies.map(([currency, entries]) => {
      const amounts = entries.map(row => [row.salary, row.actualPay ?? row.salary, cell(row.workingDays), row.allowance,
        cell(row.bonus, 0), cell(row.overtimePay), regularDeduction(row), cell(row.lateDeduction), cell(row.unpaidLeaveDeduction),
        cell(row.loan, 0), cell(row.insurance, 0), cell(reportedGross(row)), cell(row.incomeTax), cell(row.ssbEmployee),
        cell(row.netPay), cell(row.saving, 0), cell(netBeforeSaving(row))]);
      const latest = entries[entries.length - 1];
      return {
        title: `${latest.name} · ${latest.staffNo}${currencies.length > 1 ? ` · ${currency}` : ''}`,
        columns,
        rows: [...entries.map((row, index) => [payrollReportDate(row.from), payrollReportDate(row.to), row.role, row.department,
          row.shiftCode || 'Not recorded', row.currency, ...amounts[index]]),
        ['Total', ...identityColumns.slice(1).map(() => ' '), ...aggregateAmounts(amounts, amountColumns.length, [2, 5, 7, 8, 11, 12, 13, 14, 16])]],
      };
    });
  });
}

function sscListing(rows: readonly PayrollReportRow[]): ReportTable[] {
  const columns = ['Staff No', 'Staff Name', 'Department', 'Position', 'SSC No', 'Gross Pay', 'Employee', 'Employer', 'Total Contribution'];
  const currencies = [...groupReportRows(rows.filter(hasRecordedSscContribution), row => row.currency)];
  if (!currencies.length) return [{ columns, rows: [] }];
  return currencies.map(([currency, entries]) => {
    const amounts = entries.map(row => [cell(row.grossPay), cell(row.ssbEmployee), cell(row.ssbEmployer),
      typeof row.ssbEmployee === 'number' && typeof row.ssbEmployer === 'number' ? row.ssbEmployee + row.ssbEmployer : 'Not recorded']);
    return {
      title: currency,
      columns,
      rows: [...entries.map((row, index) => [row.staffNo, row.name, row.department, row.role, row.ssbNumber || 'Not recorded', ...amounts[index]]),
        ['Total', ' ', ' ', ' ', ' ', ...aggregateAmounts(amounts, 4, [0, 1, 2, 3])]],
    };
  });
}

export function insuranceReportAmounts(row: PayrollGeneratedRow) {
  const items = Array.isArray(row.insuranceItems) ? row.insuranceItems.filter(item =>
    item && typeof item.typeId === 'string' && typeof item.amount === 'number' && Number.isFinite(item.amount)) : [];
  const detailedTotal = items.reduce((total, item) => total + item.amount, 0);
  if (items.length && (row.insurance === undefined || detailedTotal === row.insurance)) {
    const byType = new Map<string, { typeId: string; description: string; amount: number }>();
    for (const item of items) {
      const existing = byType.get(item.typeId);
      if (existing) existing.amount += item.amount;
      else byType.set(item.typeId, { typeId: item.typeId, description: item.typeName || item.typeCode || 'Insurance type unavailable', amount: item.amount });
    }
    return [...byType.values()];
  }
  return typeof row.insurance === 'number' && Number.isFinite(row.insurance) && row.insurance !== 0 ? [
    { typeId: '', description: 'Combined insurance deduction (breakdown unavailable)', amount: row.insurance },
  ] : [];
}

function insuranceDeductionListing(rows: readonly PayrollReportRow[], typeId?: string): ReportTable[] {
  const columns = ['Staff No', 'Staff Name', 'Position', 'Grade', 'Level Description', 'Insurance Type Description', 'Total Amount'];
  const groups = [...groupReportRows(rows, row => `${row.period}/${row.currency}`).values()]
    .sort(([left], [right]) => left.period.localeCompare(right.period) || left.currency.localeCompare(right.currency));
  const tables = groups.flatMap(group => {
    const lines = group.flatMap(row => insuranceReportAmounts(row).filter(amount => !typeId || amount.typeId === typeId)
      .map(amount => ({ row, ...amount })));
    if (!lines.length) return [];
    const [{ period, currency }] = group;
    return [{
      title: `${payrollMonthName(period)} · ${currency}`, columns,
      rows: [...lines.map(({ row, description, amount }) => [row.staffNo, row.name, row.role, row.grade || 'Not recorded',
        'Not recorded', description, amount]), ['Total', ' ', ' ', ' ', ' ', ' ', lines.reduce((total, line) => total + line.amount, 0)]],
    }];
  });
  return tables.length ? tables : [{ columns, rows: [] }];
}

function staffAllowanceOrDeduction(rows: readonly PayrollReportRow[], kind: 'allowance' | 'deduction',
  includeAttendance: boolean, includeLeave: boolean): ReportTable {
  const staffColumns = ['Staff No', 'Staff Name', 'Department'];
  if (kind === 'allowance') return {
    columns: [...staffColumns, 'Allowance Type', 'Amount', 'Attendance Day', 'Total Amount', 'Currency'],
    rows: rows.flatMap(row => (row.allowanceItems ?? [{ name: 'Monthly allowance', amount: row.allowance }])
      .filter(item => item.amount !== 0).map(item => [
        row.staffNo, row.name, row.department, item.name, item.amount, cell(row.workingDays), item.amount, row.currency,
      ])),
  };
  return {
    columns: [...staffColumns, 'Deduction Type Description', 'Total Amount', 'Currency'],
    rows: rows.flatMap(row => {
      const items = row.deductionItems ?? [{ name: 'Monthly deduction', amount: regularDeduction(row) }];
      const base = items.filter(item => item.amount !== 0).map(item => [
        row.staffNo, row.name, row.department, item.name, item.amount, row.currency,
      ]);
      if (includeAttendance && row.lateDeduction) base.push([
        row.staffNo, row.name, row.department, 'Attendance Deduction', row.lateDeduction, row.currency,
      ]);
      if (includeLeave && row.unpaidLeaveDeduction) base.push([
        row.staffNo, row.name, row.department, 'Leave Deduction', row.unpaidLeaveDeduction, row.currency,
      ]);
      if (row.insurance) base.push([row.staffNo, row.name, row.department, 'Insurance Deduction', row.insurance, row.currency]);
      return base;
    }),
  };
}

export type PayrollReportTableOptions = {
  includeAttendance: boolean;
  includeLeave: boolean;
  showStaffName: boolean;
  historyFields: readonly PayrollHistoryField[];
  historyPayslip: boolean;
  taxYearGraph?: boolean;
  insuranceType?: string;
  bankDetails: (row: PayrollReportRow) => { account: EmployeeBankAccount; branch: string } | undefined;
};

export function payrollReportTables(report: Exclude<PayrollReportOption['value'], 'financial-year-comparison'>, rows: readonly PayrollReportRow[],
  options: PayrollReportTableOptions): ReportTable[] {
  switch (report) {
    case 'detail': {
      const departments = [...groupReportRows(rows, row => row.department)];
      const columns = ['Sr No', 'Staff No', 'Staff Name', 'Position', ...mjtdAmountColumns];
      if (!departments.length) return [{ columns, rows: [] }];
      let sequence = 0;
      return departments.map(([department, staff]) => ({
        title: department, columns,
        rows: staff.map(row => [++sequence, row.staffNo, row.name, row.role, ...mjtdAmounts(row)]),
      }));
    }
    case 'summary': {
      const grouped = [...groupReportRows(rows, row => row.department)].sort(([left], [right]) => comparePayrollDepartmentOrder(left, right));
      return [{
        columns: ['No', 'Staff Count', 'Department', ...mjtdAmountColumns],
        rows: grouped.map(([department, staff], index) => [
          index + 1, new Set(staff.map(row => row.employeeId)).size, department,
          ...aggregateAmounts(staff.map(mjtdAmounts), mjtdAmountColumns.length, [8, 11, 13, 15]),
        ]),
      }];
    }
    case 'history': {
      const columns = payrollHistoryFields.filter(field => options.historyFields.includes(field));
      const tableRow = (row: PayrollReportRow) => {
        const values = historyFieldsFor(row);
        return columns.map(column => values[column]);
      };
      if (options.historyPayslip && rows.length) return rows.map(row => ({
        title: `${row.name} · ${row.staffNo}`, columns, rows: [tableRow(row)],
      }));
      return [{ columns, rows: rows.map(tableRow) }];
    }
    case 'history-summary': {
      const grouped = [...groupReportRows(rows, row => row.department)];
      return [{
        columns: ['Department', 'Staff Count', ...historySummaryColumns],
        rows: grouped.map(([department, staff]) => [
          department, new Set(staff.map(row => row.employeeId)).size,
          ...aggregateAmounts(staff.map(historySummaryAmounts), historySummaryColumns.length, [3, 10, 11, 14, 16]),
        ]),
      }];
    }
    case 'financial-year': {
      const periods = [...new Set(rows.map(row => row.period))].sort();
      const people = [...groupReportRows(rows, row => row.employeeId).values()];
      return [{
        columns: ['Staff No', 'Staff Name', 'Department', 'Basic Pay', 'Actual Pay', ...periods.map(payrollMonthName), 'Total'],
        rows: people.map(staff => [
          staff[0].staffNo, staff[0].name, staff[0].department, staff.reduce((total, row) => total + row.salary, 0),
          staff.reduce((total, row) => total + (row.actualPay ?? row.salary), 0),
          ...periods.map(period => aggregateAmounts(staff.filter(row => row.period === period).map(row => [cell(row.netPay)]), 1, [0])[0]),
          aggregateAmounts(staff.map(row => [cell(row.netPay)]), 1, [0])[0],
        ]),
      }];
    }
    case 'allowance-detail':
      return [staffAllowanceOrDeduction(rows, 'allowance', false, false)];
    case 'deduction-detail':
      return [staffAllowanceOrDeduction(rows, 'deduction', options.includeAttendance, options.includeLeave)];
    case 'insurance-deduction':
      return insuranceDeductionListing(rows, options.insuranceType);
    case 'monthly-tax':
      return [{
        columns: ['No', 'Employee Name', 'Position', 'NRC-No', 'Employee Address', 'End Date of Period covered by Payment (DD-MM-YYYY)',
          'Salary for Period', 'Allowances Claimed By Employee', 'Amount With Held', 'Remark'],
        rows: rows.map((row, index) => {
          const information = row.employee?.staffInformation;
          const address = information?.currentAddress ?? information?.address ?? information?.permanentAddress;
          return [index + 1, row.name, row.role, row.employee?.nrcNumber || 'Not recorded',
            typeof address === 'string' && address ? address : 'Not recorded',
            payrollReportDate(row.to).replaceAll('/', '-'), cell(row.grossPay), cell(row.insuranceRelief), cell(row.incomeTax),
            row.taxAdjusted ? 'Withholding adjusted' : 'No adjustment'];
        }),
      }];
    case 'tax-financial-year':
      return taxForFinancialYear(rows, options.taxYearGraph === true);
    case 'tax-listing':
      return [{
        columns: ['Staff No', 'Staff Name', 'Position', 'Gross Pay', 'Tax'],
        rows: rows.map(row => [row.staffNo, row.name, row.role, cell(reportedGross(row)), cell(row.incomeTax)]),
      }];
    case 'ssc-listing':
      return sscListing(rows);
    case 'bank-payroll': {
      const staffColumn = options.showStaffName ? ['Staff No'] : [];
      return [{
        columns: ['Sr No', ...staffColumn, 'Name', 'Branch', 'NRC', 'Account', 'Amount', 'Email', 'Phone No.'],
        rows: rows.flatMap(row => {
          const bank = options.bankDetails(row);
          if (!bank || row.netPay === null) return [];
          return [[0, ...(options.showStaffName ? [row.staffNo] : []), row.name, bank.branch || 'Not recorded',
            row.employee?.nrcNumber || 'Not recorded', bank.account.accountReference, row.netPay,
            row.employee?.email || 'Not recorded', row.employee?.phone || 'Not recorded']];
        }).map((row, index) => [index + 1, ...row.slice(1)]),
      }];
    }
    case 'payslip': {
      const columns = ['No', 'Description', 'Amount'];
      if (!rows.length) return [{ columns, rows: [] }];
      return rows.map(row => {
        const [salary, actualPay, transportation, travel, retroactiveTravel, shiftLeader, remuneration, earnedLeave,
          overtime, bonus, retroactivePay, tax, socialSecurity, deduction, insurance, total] = mjtdAmounts(row);
        const leaderAllowance = aggregateAmounts([[shiftLeader], [remuneration]], 1)[0];
        const parts = [
          ['Basic Pay', salary], ['Actual Pay', actualPay], ['Professional/Transpotation Allowance', transportation], ['Travel Allowance', travel],
          ['Overtime', overtime], ['Enchashment for earn leave', earnedLeave], ['Bonus (Myanmar New Year /Evalulation)', bonus],
          ['Allowance(Shift Leader+Remuneration)', leaderAllowance], ['Retroactive pay for allowance (Travel)', retroactiveTravel],
          ['Retroactive pay for OT+Basic Pay', retroactivePay], ['Income Tax', tax], ['SSB', socialSecurity], ['Deduction', deduction],
          ['Insurance', insurance],
        ];
        return {
          title: `${row.name} · ${row.staffNo} · ${payrollMonthName(row.period)}`,
          columns, rows: [...parts.map(([description, amount], index) => [index + 1, description, amount]), [parts.length + 1, 'Total', total]],
        };
      });
    }
    case 'payslip-whole-year':
      return wholeYearPayslips(rows);
  }
}
