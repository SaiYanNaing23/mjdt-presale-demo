import { useState, type FormEvent } from 'react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { OrganizationReportHeader, OrganizationReportTable } from '../components/OrganizationReport';
import { Pagination, usePagination } from '../components/pagination';
import { Button, EmptyState } from '../components/ui';
import { ChartContainer, ChartTooltip } from '../components/ui/chart';
import { Checkbox } from '../components/ui/checkbox';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { DEMO_DATE, employeeBankAccount, isCalendarDate, payrollGroupDateRange, type FinancialYear } from '../data';
import { canAccessWorkspacePath } from '../navigation';
import { companyForDepartment } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { defaultPayrollPayType, payrollPeriods } from '../payrollProcess';
import { hasRecordedSscContribution, insuranceReportAmounts, payrollFinancialYearComparison, payrollHistoryFields, payrollMonthName, payrollReportDate,
  payrollReportOptions, payrollReportPath, payrollReportRows, payrollReportTables,
  type PayrollHistoryField, type PayrollReportOption, type PayrollReportRow } from '../payrollReports';
import { useStore } from '../store';
import { sortByStaffNumber } from '../lib/staff-order';

type Filters = {
  company: string; department: string; month: string; toMonth: string; payrollDate: string; year: string;
  currency: string; payType: string; staffFrom: string; staffTo: string; bank: string; branch: string;
  insuranceType: string; position: string; grade: string;
  format: string; showStaffName: boolean; includeAttendance: boolean; includeLeave: boolean;
  historyFields: readonly PayrollHistoryField[];
  comparisonYears: readonly string[];
};

const all = '__all__';
const demoFinancialYear = yearForMonth(DEMO_DATE.slice(0, 7));
const staffOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const chartConfig = { total: { label: 'Net Pay', color: 'var(--overview-accent, #176b57)' } };

function yearForMonth(month: string): FinancialYear {
  const year = Number(month.slice(0, 4)) - Number(month.slice(5, 7) < '04');
  return { startDate: `${year}-04-01`, endDate: `${year + 1}-03-31` };
}

function monthsInYear(year: FinancialYear) {
  const months: string[] = [];
  const cursor = new Date(`${year.startDate.slice(0, 7)}-01T00:00:00Z`);
  while (cursor.toISOString().slice(0, 10) <= year.endDate && months.length < 36) {
    months.push(cursor.toISOString().slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

function monthRange(rows: readonly PayrollReportRow[], month: string, periods: ReturnType<typeof payrollPeriods>) {
  if (!isCalendarDate(`${month}-01`)) return { from: '', to: '' };
  const periodRows = rows.filter(row => row.period === month);
  if (!periodRows.length) return periods.find(item => item.period === month) ?? payrollGroupDateRange({ period: month });
  const starts = periodRows.map(row => row.from).sort();
  const ends = periodRows.map(row => row.to).sort();
  return { from: starts[0], to: ends[ends.length - 1] };
}

export function PayrollReportsPage({ query }: { query: URLSearchParams }) {
  const { canViewStaffSalary, currentRole, currentUser, isWorkspaceAdmin } = useStore();
  const availableReports = payrollReportOptions.filter(option =>
    canAccessWorkspacePath(payrollReportPath(option.value), currentRole, isWorkspaceAdmin, currentUser?.employeeId));
  const report = payrollReportOptions.find(option => option.value === query.get('report')) ?? availableReports[0];
  if (!report || !availableReports.includes(report)) return <>
    <div className="page-heading"><h1 className="page-title">{report?.label ?? 'Payroll Reports'}</h1></div>
    <EmptyState title="Report access restricted" description="Your role does not have access to this payroll report." />
  </>;
  if (!canViewStaffSalary) return <>
    <div className="page-heading"><h1 className="page-title">{report.label}</h1></div>
    <EmptyState title="Salary information is hidden" description="Salary visibility is set in Manage Data Access Level." />
  </>;
  return <PayrollReport key={report.value} report={report} availableReports={availableReports} />;
}

function PayrollReport({ report, availableReports }: { report: PayrollReportOption; availableReports: readonly PayrollReportOption[] }) {
  const { employees, readPayrollReportGroups, payrollPeriodWindow, payrollPayTypes, organization, organizationGroups, settings, financialYear,
    organizationYearEndReviews, employeeCodeRecords, isPayrollEmployeeRestricted } = useStore();
  const companies = organizationGroups.filter(group => group.kind === 'company');
  const firstCompany = companies[0];
  const currentYear = financialYear ?? demoFinancialYear;
  const configuredPeriods = payrollPeriods(payrollPeriodWindow ?? currentYear);
  const yearId = (year: FinancialYear) => `${year.startDate}/${year.endDate}`;
  const comparisonReport = report.value === 'financial-year-comparison';
  const taxByYear = report.value === 'tax-financial-year';
  const wholeYearPayslip = report.value === 'payslip-whole-year';
  const insuranceReport = report.value === 'insurance-deduction';
  const historic = report.period === 'history' || report.value === 'payslip' || taxByYear || wholeYearPayslip || comparisonReport || insuranceReport;
  const generated = payrollReportRows(readPayrollReportGroups(payrollReportPath(report.value)), employees, historic);
  const availableYears = [...new Map([currentYear, ...organizationYearEndReviews,
    ...generated.map(row => yearForMonth(row.period))].map(year => [yearId(year), year])).entries()]
    .map(([value, year]) => ({ ...year, value, label: `${payrollReportDate(year.startDate)} – ${payrollReportDate(year.endDate)}` }));
  const blank: Filters = {
    company: firstCompany?.id ?? '', department: '', month: '', toMonth: '', payrollDate: '', year: yearId(currentYear),
    currency: all, payType: '', staffFrom: '', staffTo: '', bank: all, branch: all,
    insuranceType: all, position: all, grade: all,
    format: 'simple', showStaffName: false, includeAttendance: false, includeLeave: false, historyFields: [], comparisonYears: [],
  };
  const [filters, setFilters] = useState(blank);
  const [preview, setPreview] = useState<OrganizationReportDocument | null>(null);
  const [error, setError] = useState('');
  const year = availableYears.find(item => item.value === filters.year);
  const company = companies.find(item => item.id === filters.company);
  const departments = organization.filter(department => company
    ? companyForDepartment(organizationGroups, department)?.id === company.id
    : !companies.length);
  const departmentNames = new Set(departments.map(department => department.name));
  const scopedRows = generated.filter(row => departmentNames.has(row.department)
    && (filters.department === all || !filters.department || row.department === filters.department));
  const availableMonths = [...new Set(wholeYearPayslip && year ? monthsInYear(year) : [...monthsInYear(currentYear),
    ...configuredPeriods.map(item => item.period), ...scopedRows.map(row => row.period)])].sort().reverse();
  const monthOptions = availableMonths.map(value => ({ value, label: payrollMonthName(value) }));
  const dateOptions = [...new Map(scopedRows.map(({ from, to }) => [`${from}/${to}`, { from, to }])).entries()]
    .sort(([, left], [, right]) => right.to.localeCompare(left.to)).map(([value, range]) => ({
      ...range, value, label: `${payrollReportDate(range.from)} – ${payrollReportDate(range.to)}`,
    }));
  const staff = employees.filter(employee => !isPayrollEmployeeRestricted(employee) && departmentNames.has(employee.department)
    && (filters.department === all || !filters.department || employee.department === filters.department));
  const staffNo = (person: { id: string; staffNo?: string }) => person.staffNo || person.id;
  const rangeStaff = new Map<string, { id: string; staffNo?: string; name: string }>(staff.map(person => [person.id, person]));
  if (wholeYearPayslip) for (const row of scopedRows) {
    if (!rangeStaff.has(row.employeeId)) rangeStaff.set(row.employeeId, { id: row.employeeId, staffNo: row.staffNo, name: row.name });
  }
  const staffOptions = sortByStaffNumber([...rangeStaff.values()]).map(person => ({ value: person.id, label: `${staffNo(person)} · ${person.name}` }));
  const payTypes = [...new Set([...payrollPayTypes.map(item => item.name), ...generated.map(row => row.payType)])]
    .map(value => ({ value, label: value }));
  const insuranceRows = insuranceReport ? scopedRows.filter(row => insuranceReportAmounts(row).length) : [];
  const insuranceStaff = [...new Map(insuranceRows.map(row => [row.staffNo, { value: row.staffNo,
    label: `${row.staffNo} · ${row.name}` }])).values()].sort((left, right) => staffOrder.compare(left.value, right.value));
  const insuranceTypes = [...new Map(insuranceRows.flatMap(row => insuranceReportAmounts(row)
    .filter(item => item.typeId).map(item => [item.typeId, { value: item.typeId, label: item.description }] as const))).values()]
    .sort((left, right) => left.label.localeCompare(right.label));
  const insurancePositions = [...new Set(insuranceRows.map(row => row.role).filter(Boolean))].sort();
  const insuranceGrades = [...new Set(insuranceRows.flatMap(row => row.grade ? [row.grade] : []))].sort();
  const currencies = [...new Set(insuranceReport ? insuranceRows.map(row => row.currency)
    : ['MMK', ...generated.map(row => row.currency)])].map(value => ({ value, label: value }));
  const allowanceOrDeduction = report.value === 'deduction-detail';
  const bankReport = report.value === 'bank-payroll';
  const payslip = report.value === 'payslip';
  const monthRangeReport = report.period === 'months';
  const monthReport = report.period === 'month' || monthRangeReport;
  const historyDetail = report.value === 'history';
  const yearReport = report.period === 'year';
  const graph = yearReport && filters.format === 'graph';
  const historyPayslip = historyDetail && filters.format === 'payslip';
  const selectedRange = dateOptions.find(option => option.value === filters.payrollDate);
  const startRange = monthRange(scopedRows, filters.month, configuredPeriods);
  const endRange = monthRangeReport ? monthRange(scopedRows, filters.toMonth, configuredPeriods) : startRange;
  const branches = employeeCodeRecords['bank-branches'];

  function bankDetails(row: PayrollReportRow) {
    const account = row.employee && employeeBankAccount(row.employee);
    if (!account) return undefined;
    const branch = branches.find(item => item.id === account.branchId);
    return { account, branch: branch?.name ?? '' };
  }

  const bankOptions = [...new Set(staff.map(employee => employeeBankAccount(employee)?.bankName).filter(Boolean))].sort()
    .flatMap(value => value ? [{ value, label: value }] : []);
  const branchOptions = branches.filter(branch => staff.some(employee => {
    const account = employeeBankAccount(employee);
    return account?.branchId === branch.id && (filters.bank === all || account.bankName === filters.bank);
  })).map(branch => ({ value: branch.id, label: branch.name }));
  const sampleRows = generated.filter(row => {
    const unit = organization.find(department => department.name === row.department);
    if (!unit || bankReport && !bankDetails(row)) return false;
    if (payslip && row.payType !== defaultPayrollPayType.name) return false;
    if (report.value === 'ssc-listing') return hasRecordedSscContribution(row);
    if (insuranceReport) return insuranceReportAmounts(row).length > 0;
    if (report.value === 'allowance-detail') return row.allowance > 0;
    if (allowanceOrDeduction) return row.deduction > 0;
    return true;
  });
  const samplePeriod = insuranceReport ? '2026-08' : historic ? '2026-09' : '2026-10';
  const sample = sampleRows.find(row => row.period === samplePeriod) ?? sampleRows[0];
  const sampleDepartment = sample && organization.find(department => department.name === sample.department);
  const sampleCompany = sampleDepartment && companyForDepartment(organizationGroups, sampleDepartment);
  const sampleYear = sample && yearForMonth(sample.period);
  const samplePayslipMonths = wholeYearPayslip && sampleYear ? sampleRows.filter(row => row.to >= sampleYear.startDate && row.to <= sampleYear.endDate
    && row.payType === sample?.payType && companyForDepartment(organizationGroups, organization.find(unit => unit.name === row.department))?.id === sampleCompany?.id)
    .map(row => row.period).sort() : [];
  const sampleFirstMonth = samplePayslipMonths[0] ?? sample?.period;
  const sampleLastMonth = samplePayslipMonths[samplePayslipMonths.length - 1] ?? sample?.period;
  const comparisonYearChoices = [...availableYears].sort((left, right) => right.startDate.localeCompare(left.startDate));
  const sampleComparisonYears = comparisonYearChoices.filter(year => sampleRows.some(row => row.to >= year.startDate && row.to <= year.endDate
    && companyForDepartment(organizationGroups, organization.find(unit => unit.name === row.department))?.id === sampleCompany?.id)).slice(0, 2);

  function change(patch: Partial<Filters>) {
    setFilters(current => ({ ...current, ...patch }));
    setPreview(null);
    setError('');
  }

  function useSample() {
    if (!sample) return;
    change({
      ...blank, company: sampleCompany?.id ?? firstCompany?.id ?? '', department: all,
      month: sampleFirstMonth ?? sample.period, toMonth: sampleLastMonth ?? sample.period, payType: sample.payType,
      payrollDate: report.period === 'history' ? `${sample.from}/${sample.to}` : '',
      year: yearId(yearForMonth(sample.period)), includeAttendance: allowanceOrDeduction, includeLeave: allowanceOrDeduction,
      historyFields: ['StaffNo', 'StaffName', 'Department', 'Position', 'BasicPay', 'Allowance', 'Overtime', 'Tax', 'NetPay'],
      comparisonYears: sampleComparisonYears.map(item => item.value),
    });
  }

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!company && companies.length) return setError('Choose a company.');
    if (filters.department !== all && !departmentNames.has(filters.department)) return setError('Choose a department.');
    if (comparisonReport) {
      const years = comparisonYearChoices.filter(item => filters.comparisonYears.includes(item.value));
      if (!years.length) return setError('Choose at least one financial year.');
      const details: [string, string][] = [['Department', filters.department === all ? 'All departments' : filters.department],
        ['Financial Years', years.map(item => item.label).join(', ')]];
      const table = payrollFinancialYearComparison(scopedRows, years);
      setPreview({ ...organizationReportBrand(company, settings), title: report.label, details,
        filename: `payroll-financial-year-comparison-${years.map(item => item.startDate).join('-')}`, tables: [table] });
      setError('');
      return;
    }
    if ('payFilters' in report && !filters.payType) return setError('Choose a pay type.');
    if (historyDetail && !filters.historyFields.length) return setError('Choose at least one field to include in the report.');
    if ((yearReport || wholeYearPayslip) && !year) return setError('Choose a financial year.');
    if (wholeYearPayslip && ![filters.month, filters.toMonth].every(month => monthOptions.some(option => option.value === month))) {
      return setError('Choose payroll months in the selected financial year.');
    }
    if (report.period === 'history' && !selectedRange) return setError('Choose a payroll date.');
    const from = yearReport ? year?.startDate ?? '' : selectedRange?.from ?? startRange.from;
    const to = yearReport ? year?.endDate ?? '' : selectedRange?.to ?? endRange.to;
    if (!isCalendarDate(from) || !isCalendarDate(to) || from > to) return setError('Choose a valid payroll period.');
    const firstStaff = rangeStaff.get(filters.staffFrom);
    const lastStaff = rangeStaff.get(filters.staffTo);
    const firstStaffNo = insuranceReport ? filters.staffFrom : firstStaff ? staffNo(firstStaff) : '';
    const lastStaffNo = insuranceReport ? filters.staffTo : lastStaff ? staffNo(lastStaff) : '';
    if (firstStaffNo && lastStaffNo && staffOrder.compare(firstStaffNo, lastStaffNo) > 0) {
      return setError('To Staff No must be on or after From Staff No.');
    }

    const rows = scopedRows.filter(row => {
      if (selectedRange && (row.from !== from || row.to !== to)) return false;
      if (payslip && row.payType !== defaultPayrollPayType.name) return false;
      if (monthReport && !monthRangeReport && row.period !== filters.month) return false;
      if (!selectedRange && (row.to < from || row.to > to)) return false;
      if (insuranceReport && (row.period < filters.month || row.period > filters.toMonth
        || (filters.currency !== all && row.currency !== filters.currency)
        || (filters.position !== all && row.role !== filters.position)
        || (filters.grade !== all && row.grade !== filters.grade))) return false;
      if ('payFilters' in report && ((filters.currency !== all && filters.currency && row.currency !== filters.currency)
        || row.payType !== filters.payType)) return false;
      if (firstStaffNo && staffOrder.compare(row.staffNo, firstStaffNo) < 0) return false;
      if (lastStaffNo && staffOrder.compare(row.staffNo, lastStaffNo) > 0) return false;
      if (bankReport) {
        const account = bankDetails(row)?.account;
        return Boolean(account && (filters.bank === all || account.bankName === filters.bank)
          && (filters.branch === all || account.branchId === filters.branch));
      }
      return true;
    });
    const details: [string, string][] = [
      ['Department', filters.department === all ? 'All departments' : filters.department],
      ['From Date', payrollReportDate(from)], ['To Date', payrollReportDate(to)],
    ];
    if ('payFilters' in report) details.push(['Pay Type', filters.payType]);
    if (wholeYearPayslip) {
      if (year) details.push(['Financial Year', year.label]);
      details.push(['From Payroll Month', payrollMonthName(filters.month)], ['To Payroll Month', payrollMonthName(filters.toMonth)]);
      if (filters.currency !== all) details.push(['Currency', filters.currency]);
      if (firstStaff) details.push(['From Staff No', staffNo(firstStaff)]);
      if (lastStaff) details.push(['To Staff No', staffNo(lastStaff)]);
    }
    if (insuranceReport) {
      details.push(['From Month/Year', payrollMonthName(filters.month)], ['To Month/Year', payrollMonthName(filters.toMonth)]);
      if (filters.currency !== all) details.push(['Currency', filters.currency]);
      if (filters.position !== all) details.push(['Position', filters.position]);
      if (filters.grade !== all) details.push(['Grade', filters.grade]);
      const insuranceType = insuranceTypes.find(item => item.value === filters.insuranceType);
      if (insuranceType) details.push(['Insurance Type', insuranceType.label]);
      if (firstStaffNo) details.push(['From Staff No', firstStaffNo]);
      if (lastStaffNo) details.push(['To Staff No', lastStaffNo]);
    }
    if (bankReport && filters.bank !== all) details.push(['Bank Name', filters.bank]);
    if (bankReport && filters.branch !== all) details.push(['Branch Name', branchOptions.find(item => item.value === filters.branch)?.label ?? filters.branch]);
    const tables = payrollReportTables(report.value, rows, { ...filters, bankDetails, historyPayslip, taxYearGraph: taxByYear && graph,
      insuranceType: insuranceReport && filters.insuranceType !== all ? filters.insuranceType : undefined });
    if (graph && !taxByYear) {
      const totals = new Map<string, number>();
      for (const row of rows) if (row.netPay !== null) totals.set(row.period, (totals.get(row.period) ?? 0) + row.netPay);
      tables.splice(0, tables.length, {
        columns: ['Payroll Month', 'Net Pay'],
        rows: [...totals.entries()].sort(([left], [right]) => left.localeCompare(right))
          .map(([month, total]) => [payrollMonthName(month), total]),
      });
    }
    setPreview({ ...organizationReportBrand(company, settings), title: report.label,
      filename: `payroll-${report.value}-${from}-${to}`, details, tables });
    setError('');
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{report.label}</h1></div>
    <form onSubmit={run} className="panel grid gap-4 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3" aria-label="Payroll report filters">
      {sample && <div className="sm:col-span-2 xl:col-span-3">
        <DemoFilterHint onApply={useSample}>{comparisonReport ? sampleComparisonYears.map(item => item.label).join(', ') : yearReport
          ? `${payrollReportDate(yearForMonth(sample.period).startDate)} – ${payrollReportDate(yearForMonth(sample.period).endDate)}`
          : sampleFirstMonth && sampleLastMonth && sampleFirstMonth !== sampleLastMonth
            ? `${payrollMonthName(sampleFirstMonth)} – ${payrollMonthName(sampleLastMonth)}`
            : `${payrollMonthName(sample.period)} (${payrollReportDate(sample.from)} – ${payrollReportDate(sample.to)})`}{sampleCompany ? ` · ${sampleCompany.description}` : ''}</DemoFilterHint>
      </div>}
      <SearchableComboboxField id="payroll-report-kind" label="Report" options={availableReports} value={report.value}
        onValueChange={value => {
          const selection = availableReports.find(option => option.value === value);
          if (selection) window.location.hash = `/${payrollReportPath(selection.value)}`;
        }} />
      {companies.length > 1 && <SearchableComboboxField id="payroll-report-company" label="Company" required options={companies.map(item => ({
        value: item.id, label: item.description,
      }))} value={filters.company} onValueChange={company => change({ company, department: '', staffFrom: '', staffTo: '', payrollDate: '',
        ...(insuranceReport ? { insuranceType: all, position: all, grade: all, currency: all } : {}) })} />}
      <SearchableComboboxField id="payroll-report-department" label="Department" required
        options={[{ value: all, label: 'All departments' }, ...departments.map(unit => ({ value: unit.name, label: unit.name }))]}
        value={filters.department} onValueChange={department => change({ department, staffFrom: '', staffTo: '', payrollDate: '', bank: all, branch: all,
          ...(insuranceReport ? { insuranceType: all, position: all, grade: all, currency: all } : {}) })} />
      {(yearReport || wholeYearPayslip) && <SearchableComboboxField id="payroll-report-financial-year" label="Financial Year" required
        options={availableYears} value={filters.year} onValueChange={year => change({ year, month: '', toMonth: '' })} />}
      {monthReport && <>
        <SearchableComboboxField id="payroll-report-month" label={insuranceReport ? 'From Month/Year' : monthRangeReport ? 'From Payroll Month' : 'Payroll Month'} required
          options={monthOptions} value={filters.month} onValueChange={month => change({ month, toMonth: filters.toMonth < month ? '' : filters.toMonth })} />
        {monthRangeReport && <SearchableComboboxField id="payroll-report-to-month" label={insuranceReport ? 'To Month/Year' : 'To Payroll Month'} required
          options={monthOptions.filter(item => !filters.month || item.value >= filters.month)}
          value={filters.toMonth} onValueChange={toMonth => change({ toMonth })} />}
        <DatePicker label={payslip ? 'Start Date' : 'From Date'} value={startRange.from} disabled />
        <DatePicker label={payslip ? 'End Date' : 'To Date'} value={endRange.to} disabled />
      </>}
      {report.period === 'history' && <SearchableComboboxField id="payroll-report-date" label="Payroll Date" required
        options={dateOptions} value={filters.payrollDate} onValueChange={payrollDate => change({ payrollDate })} />}
      {comparisonReport && <fieldset className="min-w-0 rounded-md border border-line px-3 pb-3 sm:col-span-2 xl:col-span-3">
        <legend className="px-1 text-sm font-semibold">Financial years</legend>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {comparisonYearChoices.map(year => <label key={year.value} className="flex items-center gap-2 text-sm">
            <Checkbox checked={filters.comparisonYears.includes(year.value)} onCheckedChange={checked => change({
              comparisonYears: checked === true ? [...filters.comparisonYears, year.value] : filters.comparisonYears.filter(id => id !== year.value),
            })} />{year.label}
          </label>)}
        </div>
      </fieldset>}
      {('payFilters' in report || insuranceReport) && <SearchableComboboxField id="payroll-report-currency" label="Currency"
        options={[{ value: all, label: 'All currencies' }, ...currencies]} value={filters.currency}
        onValueChange={currency => change({ currency: currency || all })} />}
      {'payFilters' in report && <SearchableComboboxField id="payroll-report-pay-type" label="Pay Type" required options={payTypes}
        value={filters.payType} onValueChange={payType => change({ payType })} />}
      {insuranceReport && <>
        <SearchableComboboxField id="payroll-report-insurance-type" label="Insurance Type" options={[{ value: all, label: 'All insurance types' }, ...insuranceTypes]}
          value={filters.insuranceType} onValueChange={insuranceType => change({ insuranceType: insuranceType || all })} />
        <SearchableComboboxField id="payroll-report-position" label="Position" options={[{ value: all, label: 'All positions' },
          ...insurancePositions.map(value => ({ value, label: value }))]} value={filters.position} onValueChange={position => change({ position: position || all })} />
        <SearchableComboboxField id="payroll-report-grade" label="Grade" options={[{ value: all, label: 'All grades' },
          ...insuranceGrades.map(value => ({ value, label: value }))]} value={filters.grade} onValueChange={grade => change({ grade: grade || all })} />
      </>}
      {(yearReport || historyDetail) && <SearchableComboboxField id="payroll-report-format"
        label={historyDetail ? 'Choose Report Format as' : 'View By'} required
        options={yearReport ? [{ value: 'simple', label: 'Text' }, { value: 'graph', label: 'Graph' }]
          : [{ value: 'simple', label: 'Simple' }, { value: 'payslip', label: 'Payslip' }]}
        value={filters.format} onValueChange={format => change({ format })} />}
      {historyDetail && <fieldset className="min-w-0 rounded-md border border-line px-3 pb-4 sm:col-span-2 xl:col-span-3">
        <legend className="px-1 text-sm font-semibold">Select fields to include in the report</legend>
        <label className="my-2 flex items-center gap-2 text-sm font-semibold">
          <Checkbox checked={filters.historyFields.length === payrollHistoryFields.length ? true : filters.historyFields.length ? 'indeterminate' : false}
            onCheckedChange={checked => change({ historyFields: checked === true ? payrollHistoryFields : [] })} />Select all fields
        </label>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 xl:grid-cols-5">
          {payrollHistoryFields.map(field => <label key={field} className="flex min-w-0 items-start gap-2 text-sm">
            <Checkbox checked={filters.historyFields.includes(field)} onCheckedChange={checked => change({
              historyFields: checked === true ? [...filters.historyFields, field] : filters.historyFields.filter(item => item !== field),
            })} />
            <span className="min-w-0 break-all">{field}</span>
          </label>)}
        </div>
      </fieldset>}
      {monthRangeReport && <>
        <SearchableComboboxField id="payroll-report-staff-from" label="From Staff No" options={insuranceReport ? insuranceStaff : staffOptions}
          value={filters.staffFrom} onValueChange={staffFrom => change({ staffFrom })} />
        <SearchableComboboxField id="payroll-report-staff-to" label="To Staff No" options={insuranceReport ? insuranceStaff : staffOptions}
          value={filters.staffTo} onValueChange={staffTo => change({ staffTo })} />
      </>}
      {bankReport && <>
        <SearchableComboboxField id="payroll-report-bank" label="Bank Name" options={[{ value: all, label: 'All banks' }, ...bankOptions]}
          value={filters.bank} onValueChange={bank => change({ bank, branch: all })} />
        <SearchableComboboxField id="payroll-report-branch" label="Branch Name" options={[{ value: all, label: 'All branches' }, ...branchOptions]}
          value={filters.branch} onValueChange={branch => change({ branch })} />
        <label className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Checkbox checked={filters.showStaffName} onCheckedChange={value => change({ showStaffName: value === true })} />Show Staff Name
        </label>
      </>}
      {allowanceOrDeduction && <fieldset className="min-w-0 rounded-md border border-line px-3 pb-3 sm:col-span-2 xl:col-span-3">
        <legend className="px-1 text-sm font-semibold">Including This</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={filters.includeAttendance}
            onCheckedChange={value => change({ includeAttendance: value === true })} />Attendance Deduction</label>
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={filters.includeLeave}
            onCheckedChange={value => change({ includeLeave: value === true })} />Leave Deduction</label>
        </div>
      </fieldset>}
      {error && <p className="text-sm text-danger sm:col-span-2 xl:col-span-3" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-3">
        <Button type="submit">Preview</Button>
        <Button type="button" variant="outline" onClick={() => change(blank)}>Cancel</Button>
      </div>
    </form>
    {preview && <PayrollPreview report={preview} payslip={payslip || wholeYearPayslip || historyPayslip}
      graphLabel={graph ? taxByYear ? 'Tax' : 'Net Pay' : undefined} comparison={comparisonReport} />}
  </>;
}

function PayrollPreview({ report, payslip, graphLabel, comparison }: {
  report: OrganizationReportDocument; payslip: boolean; graphLabel?: string; comparison: boolean;
}) {
  const allRows = report.tables.flatMap((table, index) => table.rows.map(row => ({ index, row })));
  const rowPaging = usePagination(allRows, report.filename, 15);
  const slipPaging = usePagination(report.tables, report.filename, 1);
  const presented = payslip ? slipPaging.items : report.tables.flatMap((table, index) => {
    const rows = rowPaging.items.filter(item => item.index === index).map(item => item.row);
    return rows.length || !allRows.length ? [{ ...table, rows }] : [];
  });

  return <section className="panel mt-4 min-w-0" aria-label="Payroll report preview">
    <OrganizationReportHeader report={report} />
    {comparison && <ComparisonCharts table={report.tables[0]} />}
    {graphLabel && report.tables.map((table, index) => {
      const data = table.rows.flatMap(row => typeof row[1] === 'number' ? [{ month: row[0], total: row[1] }] : []);
      return data.length > 0 && <div className="min-w-0 p-4 sm:p-6" key={table.title ?? index}>
        {table.title && <h3 className="mb-3 text-sm font-bold">{table.title}</h3>}
        <ChartContainer config={{ total: { ...chartConfig.total, label: graphLabel } }} className="h-60 w-full">
          <BarChart accessibilityLayer aria-label={`${table.title ?? graphLabel} by Payroll Month`} data={data}>
            <CartesianGrid vertical={false} stroke="#e6eee8" />
            <XAxis dataKey="month" tickLine={false} minTickGap={10} />
            <YAxis tickLine={false} width={70} />
            <ChartTooltip isAnimationActive={false} />
            <Bar dataKey="total" name={graphLabel} fill="var(--color-total)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ChartContainer>
      </div>;
    })}
    {presented.map((table, index) => <OrganizationReportTable key={table.title ?? index} table={table} label={table.title ?? report.title} />)}
    <Pagination {...(payslip ? slipPaging : rowPaging)} />
  </section>;
}

function ComparisonCharts({ table }: { table?: OrganizationReportDocument['tables'][number] }) {
  const rows = table?.rows.filter(row => typeof row[5] === 'number') ?? [];
  const currencies = [...new Set(rows.map(row => String(row[2])))];
  return <>{currencies.map(currency => {
    const data = rows.filter(row => row[2] === currency).map(row => ({
      label: `${row[0]} · FY ${String(row[1]).slice(6, 10)}`, total: Number(row[5]),
    }));
    return <div key={currency} className="min-w-0 p-4 sm:p-6">
      <h3 className="mb-3 text-sm font-bold">Net Pay ({currency})</h3>
      <ChartContainer config={chartConfig} className="h-auto w-full" style={{ height: Math.max(168, data.length * 32 + 24) }}>
        <BarChart accessibilityLayer aria-label={`Net Pay by Department and Financial Year (${currency})`} layout="vertical" data={data}>
          <CartesianGrid horizontal={false} stroke="#e6eee8" />
          <XAxis type="number" tickLine={false} />
          <YAxis type="category" dataKey="label" width={115} tickLine={false} />
          <ChartTooltip isAnimationActive={false} />
          <Bar dataKey="total" name="Net Pay" fill="var(--color-total)" radius={[0, 4, 4, 0]} isAnimationActive={false} />
        </BarChart>
      </ChartContainer>
    </div>;
  })}</>;
}
