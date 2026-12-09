import { useState, type FormEvent } from 'react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { OrganizationReportHeader, OrganizationReportTable } from '../components/OrganizationReport';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { DEMO_DATE, formatDate, isCalendarDate } from '../data';
import { buildLeaveBalanceReport } from '../leaveReportBalances';
import { buildLeaveDetailReport } from '../leaveReportDetail';
import { getLeaveTypeSetup, leaveRequestMatchesType } from '../leavePolicy';
import { companyForDepartment } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { demoPayrollWindow, payrollPeriods } from '../payrollProcess';
import { useStore } from '../store';
import { sortByStaffNumber } from '../lib/staff-order';

const reports = [
  { value: 'daily-leave', label: 'Daily Leave Report', title: 'Daily Leave Report' },
  { value: 'leave-by-staff', label: 'By Staff No.', title: 'Leave Taken By Staff No' },
  { value: 'leave-by-department', label: 'By Department', title: 'Leave Information By Leave Type' },
  { value: 'leave-balance', label: 'Leave Balance Listing', title: 'Leave Balance Listing' },
  { value: 'leave-summary', label: 'Leave Summary List', title: 'Leave Summary List' },
  { value: 'monthly-leave', label: 'Monthly Leave Report', title: 'Monthly Leave Report' },
] as const;

type Report = typeof reports[number];
type Filters = { companyId: string; department: string; from: string; to: string; month: string; leaveTypeId: string;
  staffStatus: 'active' | 'terminated'; fromStaffId: string; toStaffId: string; year: string };

const allDepartments = '__all-departments__';
const staffOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const day = (date: string) => formatDate(date, { day: '2-digit', month: '2-digit', year: 'numeric' });
const financialYear = Number(DEMO_DATE.slice(0, 4)) - (DEMO_DATE.slice(5, 10) < '04-01' ? 1 : 0);
const demoYear = { startDate: `${financialYear}-04-01`, endDate: `${financialYear + 1}-03-31` };

export function LeaveReportsPage({ query }: { query: URLSearchParams }) {
  const report = reports.find(item => item.value === query.get('report')) ?? reports[0];
  const company = query.get('company') ?? '';
  const department = query.get('department') ?? '';
  const from = query.get('from') ?? '';
  const to = query.get('to') ?? '';
  return <LeaveReport key={JSON.stringify([report.value, company, department, from, to])} report={report}
    companyId={company} department={department} from={from} to={to} />;
}

function LeaveReport({ report, companyId, department, from, to }: {
  report: Report; companyId: string; department: string; from: string; to: string;
}) {
  const { employees, leaves, leaveTypes, organization, organizationGroups, settings, financialYear, payrollPeriodWindow, organizationYearEndReviews } = useStore();
  const companies = organizationGroups.filter(group => group.kind === 'company');
  const requestedDepartment = organization.find(unit => unit.name === department);
  const departmentCompany = requestedDepartment && companyForDepartment(organizationGroups, requestedDepartment);
  const initialCompany = companies.find(company => company.id === companyId) ?? departmentCompany ?? companies[0];
  const currentYear = financialYear ?? demoYear;
  const yearOptions = [...new Map([currentYear, ...organizationYearEndReviews].map(year => [
    `${year.startDate}/${year.endDate}`, { ...year, label: `${day(year.startDate)} – ${day(year.endDate)}` },
  ])).entries()].map(([value, year]) => ({ value, ...year }));
  const blank: Filters = { companyId: initialCompany?.id ?? '', department: '',
    from: DEMO_DATE, to: DEMO_DATE, month: '', leaveTypeId: '', staffStatus: 'active', fromStaffId: '', toStaffId: '', year: yearOptions[0].value };
  const [filters, setFilters] = useState<Filters>(() => ({ ...blank,
    department: department === allDepartments || (requestedDepartment && departmentCompany?.id === initialCompany?.id) ? department : '',
    from: isCalendarDate(from) ? from : blank.from, to: isCalendarDate(to) ? to : isCalendarDate(from) ? from : blank.to,
  }));
  const [preview, setPreview] = useState<OrganizationReportDocument | null>(null);
  const [error, setError] = useState('');
  const daily = report.value === 'daily-leave';
  const byStaff = report.value === 'leave-by-staff';
  const byDepartment = report.value === 'leave-by-department';
  const balance = report.value === 'leave-balance';
  const summary = report.value === 'leave-summary';
  const monthly = report.value === 'monthly-leave';
  const monthlyPeriods = monthly ? payrollPeriods(payrollPeriodWindow ?? demoPayrollWindow).map(period => ({
    ...period, value: period.period, label: formatDate(period.to, { month: 'long', year: 'numeric' }),
  })) : [];
  const selectedMonth = monthlyPeriods.find(period => period.value === filters.month);
  const company = companies.find(item => item.id === filters.companyId);
  const departments = organization.filter(unit => company && companyForDepartment(organizationGroups, unit)?.id === company.id);
  const departmentNames = new Set(departments.map(unit => unit.name));
  const selectedYear = yearOptions.find(year => year.value === filters.year);
  const staff = employees.filter(person => departmentNames.has(person.department)
    && (byStaff || filters.department === allDepartments || person.department === filters.department)
    && (!byStaff || Boolean(person.employmentEndedOn) === (filters.staffStatus === 'terminated')));
  const staffNo = (person: typeof staff[number]) => person.staffNo || person.id;
  const staffOptions = sortByStaffNumber(staff).map(person => ({ value: person.id, label: `${person.name} · ${staffNo(person)}` }));
  const typeOptions = leaveTypes.map(type => ({ value: type.id, label: getLeaveTypeSetup(type).description }));
  const table = preview?.tables[0];
  const paging = usePagination(table?.rows ?? [], '', 20);
  const departmentStaff = employees.filter(person => departmentNames.has(person.department));
  const companyStaffIds = new Set(departmentStaff.map(person => person.id));
  const sampleRequests = leaves.filter(request => request.status === 'Approved' && companyStaffIds.has(request.employeeId)
    && request.from <= currentYear.endDate && request.to >= currentYear.startDate
    && leaveTypes.some(type => leaveRequestMatchesType(request, type)));
  const sampleRequest = sampleRequests.find(request => request.from <= DEMO_DATE && request.to >= DEMO_DATE) ?? sampleRequests[0];
  const samplePerson = departmentStaff.find(person => person.id === sampleRequest?.employeeId);
  const sampleType = sampleRequest && leaveTypes.find(type => leaveRequestMatchesType(sampleRequest, type));
  const sampleMonth = monthlyPeriods.find(period => period.from <= (sampleRequest?.to ?? '') && period.to >= (sampleRequest?.from ?? ''));

  function change(patch: Partial<Filters>) {
    setFilters(current => ({ ...current, ...patch }));
    setPreview(null);
    setError('');
    paging.setPage(1);
  }

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!company) return setError('Choose a company.');
    if (!byStaff && filters.department !== allDepartments && !departmentNames.has(filters.department)) return setError('Choose a department.');
    const type = leaveTypes.find(item => item.id === filters.leaveTypeId);
    if ((byDepartment || balance) && !type) return setError('Choose a leave type.');
    if (summary && !selectedYear) return setError('Choose a financial year.');
    if (monthly && !selectedMonth) return setError('Choose a payroll month.');

    const first = staff.find(person => person.id === filters.fromStaffId);
    const last = staff.find(person => person.id === filters.toStaffId);
    if ((byStaff || (summary && (filters.fromStaffId || filters.toStaffId))) && (!first || !last)) {
      return setError('Choose both From Staff No and To Staff No.');
    }
    if (first && last && staffOrder.compare(staffNo(first), staffNo(last)) > 0) {
      return setError('To Staff No must be on or after From Staff No.');
    }

    const period = summary ? selectedYear ?? currentYear : currentYear;
    const start = daily || byDepartment || monthly ? filters.from : period.startDate;
    const balanceDate = [period.startDate, DEMO_DATE, period.endDate].sort()[1];
    const end = daily ? start : byDepartment || monthly ? filters.to : balance ? balanceDate : period.endDate;
    if (!isCalendarDate(start) || !isCalendarDate(end) || end < start) return setError('Choose a valid date range.');
    const reportStaff = staff.filter(person => (!first || staffOrder.compare(staffNo(person), staffNo(first)) >= 0)
      && (!last || staffOrder.compare(staffNo(person), staffNo(last)) <= 0));
    const interval = { from: start, to: end, leaveTypeId: type?.id };
    let result: OrganizationReportDocument['tables'][number];
    if (daily || byStaff) {
      result = buildLeaveDetailReport(report.value, reportStaff, leaves, leaveTypes, interval);
    } else if (balance || summary) {
      result = buildLeaveBalanceReport(report.value, reportStaff, leaves, leaveTypes, interval);
    } else {
      const people = new Map(reportStaff.map(person => [person.id, person]));
      const approval = { Approved: 'A', Rejected: 'R', Pending: 'P' };
      const rows = leaves.filter(leave => people.has(leave.employeeId) && leave.from <= end && leave.to >= start
        && (!type || leaveRequestMatchesType(leave, type))).flatMap(leave => {
        const person = people.get(leave.employeeId);
        return person ? [[staffNo(person), person.name, person.role, approval[leave.status], day(leave.from), day(leave.to), leave.days.toFixed(2)]] : [];
      });
      rows.sort((left, right) => staffOrder.compare(left[0], right[0]));
      result = { columns: ['Staff No', 'Staff Name', 'Position', 'Is Approve', 'From Date', 'To Date', 'No Of Day'], rows };
    }

    const details: [string, string][] = [];
    if (!byStaff) details.push(['Department', filters.department === allDepartments ? 'All departments' : filters.department]);
    if (daily) details.push(['Date', day(start)]);
    if (selectedMonth) details.push(['Payroll Month', selectedMonth.label]);
    if (byDepartment || monthly) details.push(['From Date', day(start)], ['To Date', day(end)]);
    if (type) details.push(['Leave Type', getLeaveTypeSetup(type).description]);
    if (byStaff) details.push(['Leave Information For', filters.staffStatus === 'active' ? 'Active Staff' : 'Termination Staff']);
    if (balance || summary || byStaff) details.push(['Financial Year', `${day(period.startDate)} – ${day(period.endDate)}`]);
    if (balance) details.push(['As of', day(end)]);
    if (summary) details.push(['Balance basis', 'Calendar-year leave policy at the end of the selected financial year']);
    if (first && last) details.push(['From Staff No', staffNo(first)], ['To Staff No', staffNo(last)]);
    if (!balance && !summary) details.push(['Is Approve', 'A = Approve · R = Reject · P = Pending']);
    setPreview({ ...organizationReportBrand(company, settings), title: report.title, filename: `${report.value}-${start}${end !== start ? `-${end}` : ''}`,
      details, tables: [result] });
    setError('');
    paging.setPage(1);
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{report.title}</h1></div>
    <form onSubmit={run} className="panel grid gap-4 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3" aria-label="Leave report filters">
      {sampleRequest && samplePerson && sampleType && (!monthly || sampleMonth) && <div className="sm:col-span-2 xl:col-span-3">
        <DemoFilterHint onApply={() => change({
          department: byDepartment ? samplePerson.department : allDepartments,
          from: sampleMonth?.from ?? sampleRequest.from, to: sampleMonth?.to ?? sampleRequest.to, month: sampleMonth?.value ?? '',
          leaveTypeId: byDepartment || balance ? sampleType.id : '',
          fromStaffId: byStaff ? samplePerson.id : '', toStaffId: byStaff ? samplePerson.id : '',
          staffStatus: samplePerson.employmentEndedOn ? 'terminated' : 'active', year: yearOptions[0].value,
        })}>
          {sampleMonth?.label ?? (daily ? day(sampleRequest.from) : byDepartment ? `${day(sampleRequest.from)} – ${day(sampleRequest.to)}` : yearOptions[0].label)}
          {byStaff ? ` · ${samplePerson.name}` : byDepartment ? ` · ${samplePerson.department}` : ''}
          {(byDepartment || balance) && ` · ${getLeaveTypeSetup(sampleType).description}`}
        </DemoFilterHint>
      </div>}
      <SearchableComboboxField id="leave-report-kind" label="Report" options={reports} value={report.value}
        onValueChange={value => { if (value) window.location.hash = `/leave/reports?${new URLSearchParams({ report: value })}`; }} />
      {companies.length > 1 && <SearchableComboboxField id="leave-report-company" label="Company" required
        options={companies.map(item => ({ value: item.id, label: item.description }))} value={filters.companyId}
        onValueChange={companyId => change({ companyId, department: '', fromStaffId: '', toStaffId: '' })} />}
      {!byStaff && <SearchableComboboxField id="leave-report-department" label="Department" value={filters.department} required
        options={[{ value: allDepartments, label: 'All departments' }, ...departments.map(unit => ({ value: unit.name, label: unit.name }))]}
        onValueChange={department => change({ department, fromStaffId: '', toStaffId: '' })} />}
      {monthly && <SearchableComboboxField id="leave-report-month" label="Payroll Month" required options={monthlyPeriods}
        value={filters.month} onValueChange={month => {
          const period = monthlyPeriods.find(item => item.value === month);
          change(period ? { month, from: period.from, to: period.to } : { month: '' });
        }} />}
      {(daily || byDepartment || monthly) && <DatePicker label={daily ? 'Date' : 'From Date'} required value={filters.from}
        onValueChange={from => change({ from })} />}
      {(byDepartment || monthly) && <DatePicker label="To Date" value={filters.to} required min={filters.from || undefined} onValueChange={to => change({ to })} />}
      {(daily || byDepartment || balance || monthly) && <SearchableComboboxField id="leave-report-type" label="Leave Type" required={byDepartment || balance}
        options={daily || monthly ? [{ value: '', label: 'All leave types' }, ...typeOptions] : typeOptions} value={filters.leaveTypeId}
        onValueChange={leaveTypeId => change({ leaveTypeId })} />}
      {byStaff && <SearchableComboboxField id="leave-report-staff-status" label="Leave Information For" required
        options={[{ value: 'active', label: 'Active Staff' }, { value: 'terminated', label: 'Termination Staff' }]} value={filters.staffStatus}
        onValueChange={value => change({ staffStatus: value === 'terminated' ? value : 'active', fromStaffId: '', toStaffId: '' })} />}
      {(byStaff || summary) && <>
        <SearchableComboboxField id="leave-report-staff-from" label="From Staff No" required={byStaff} options={staffOptions}
          value={filters.fromStaffId} onValueChange={fromStaffId => change({ fromStaffId })} />
        <SearchableComboboxField id="leave-report-staff-to" label="To Staff No" required={byStaff} options={staffOptions}
          value={filters.toStaffId} onValueChange={toStaffId => change({ toStaffId })} />
      </>}
      {summary && <SearchableComboboxField id="leave-report-year" label="Financial Year" required options={yearOptions}
        value={filters.year} onValueChange={year => change({ year })} />}
      {error && <p className="text-sm text-red-700 sm:col-span-2 xl:col-span-3" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-3">
        <Button type="submit">Preview</Button>
        <Button type="button" variant="outline" onClick={() => change(blank)}>Cancel</Button>
      </div>
    </form>
    {preview && table && <section className="panel mt-4 min-w-0" aria-label="Leave report preview">
      <OrganizationReportHeader report={preview} />
      <OrganizationReportTable table={{ ...table, rows: paging.items }} label={report.title} />
      <Pagination {...paging} />
    </section>}
  </>;
}
