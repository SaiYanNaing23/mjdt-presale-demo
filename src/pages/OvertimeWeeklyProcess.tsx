import { useState, type FormEvent } from 'react';
import { Play } from 'lucide-react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { OrganizationReportHeader, OrganizationReportTable } from '../components/OrganizationReport';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { DEMO_DATE, formatDate } from '../data';
import { sortByStaffNumber } from '../lib/staff-order';
import { companyForDepartment } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { weeklyOvertimeMonth, weeklyOvertimePeriods } from '../overtimeWeekly';
import { useStore } from '../store';

const monthFormat = { month: 'long', year: 'numeric' } as const;
const dateFormat = { day: '2-digit', month: 'short', year: 'numeric' } as const;
const monthName = (month: string) => formatDate(`${month}-01`, monthFormat);
const dayName = (date: string) => formatDate(date, dateFormat);
const everyDepartment = 'all-company-departments';
const columns = ['Staff No', 'Staff Name', 'Department', 'Class', 'Scheduled Hours', 'Recorded Hours', 'Approved Leave Hours',
  'Standard OT Hours', 'Calculated Weekly OT Hours', 'Approved Plan Hours', 'Approved Actual Hours'];

export function OvertimeWeeklyProcessPage() {
  const { employees, employeeClassTypes, organization, organizationGroups, overtimeSetup, overtimeWeekRuns,
    processOvertimeWeek, settings, isWorkspaceAdmin } = useStore();
  const companies = organizationGroups.filter(group => group.kind === 'company');
  const [companyId, setCompany] = useState(companies[0]?.id ?? '');
  const [department, setDepartment] = useState(everyDepartment);
  const [month, setMonth] = useState('');
  const [week, setWeek] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const periods = weeklyOvertimePeriods(overtimeSetup);
  const months = [...new Set(periods.map(weeklyOvertimeMonth))];
  const company = companies.find(item => item.id === companyId);
  const departments = organization.filter(unit => companyForDepartment(organizationGroups, unit)?.id === companyId);
  const periodOptions = periods.filter(item => weeklyOvertimeMonth(item) === month);
  const period = periodOptions.find(item => item.id === week);
  const selectedDepartment = department === everyDepartment ? '' : department;
  const sample = periods.find(item => item.periodStart <= DEMO_DATE && item.periodEnd >= DEMO_DATE);
  const staffByNumber = sortByStaffNumber(employees);
  const run = period && overtimeWeekRuns.find(item => item.companyId === companyId && item.department === selectedDepartment
    && item.periodId === period.id && item.month === month && item.from === period.periodStart && item.to === period.periodEnd);
  const staffRows = new Map(run?.rows.map(item => [item.employeeId, item]));
  const rows = staffByNumber.flatMap(employee => {
    const item = staffRows.get(employee.id);
    if (!item) return [];
    return [[employee.staffNo || employee.id, employee.name, employee.department,
      employeeClassTypes.find(option => option.id === employee.classType)?.name ?? (employee.classType || 'Class not assigned'),
      item.scheduled, item.worked ?? 0, item.leaveHours ?? 0, item.standard ?? 0, item.overStandard ?? 0, item.planned, item.actual]];
  });
  const paging = usePagination(rows, run?.id ?? '', 10);
  const table = { columns, rows };
  const report: OrganizationReportDocument | undefined = run && {
    ...organizationReportBrand(company, settings), title: 'OT Weekly Process Results',
    filename: `weekly-overtime-${run.from}-to-${run.to}`,
    details: [['Department', selectedDepartment || 'All departments'], ['Overtime Period Month', monthName(month)],
      ['Overtime Period Week', period?.name ?? 'Selected week'], ['From Date', dayName(run.from)], ['To Date', dayName(run.to)]],
    tables: [table],
  };

  function resetFeedback() {
    setError('');
    setNotice('');
    paging.setPage(1);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetFeedback();
    if (!company || !department) return setError('Choose a company and department.');
    if (!month || !period) return setError('Choose an overtime period month and week.');
    const result = processOvertimeWeek(companyId, selectedDepartment, period.id);
    if ('error' in result) setError(result.error);
    else setNotice(`Overtime processed for ${result.saved} ${result.saved === 1 ? 'employee' : 'employees'}.`);
  }

  return <>
    <div className="page-heading">
      <h1 className="page-title">OT Weekly Process</h1>
      {isWorkspaceAdmin && <Button asChild variant="outline">
        <a href="#/overtime/setup?tab=periods">Open Overtime Period Setup</a>
      </Button>}
    </div>
    <form className="panel grid items-end gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="OT Weekly Process filters" onSubmit={submit} noValidate>
      {sample && <div className="sm:col-span-full">
        <DemoFilterHint onApply={() => {
          resetFeedback(); setMonth(weeklyOvertimeMonth(sample)); setWeek(sample.id); setDepartment(everyDepartment);
          if (!companyId) setCompany(companies[0]?.id ?? '');
        }}>{monthName(weeklyOvertimeMonth(sample))} · {sample.name} · {dayName(sample.periodStart)} to {dayName(sample.periodEnd)}</DemoFilterHint>
      </div>}
      {!periods.length && <p className="rounded-lg border border-line p-3 text-sm sm:col-span-full">
        {isWorkspaceAdmin ? 'Add a month and at least one week in Overtime Period Setup to run this report.'
          : 'Ask a workspace administrator to add a month and at least one overtime week.'}
      </p>}
      <SearchableComboboxField id="weekly-process-company" label="Company" required value={companyId}
        options={companies.map(item => ({ value: item.id, label: item.description }))}
        onValueChange={value => { resetFeedback(); setCompany(value); setDepartment(everyDepartment); }} />
      <SearchableComboboxField id="weekly-process-department" label="Department" required value={department}
        options={[{ value: everyDepartment, label: 'All departments' }, ...departments.map(unit => ({ value: unit.name, label: unit.name }))]}
        onValueChange={value => { resetFeedback(); setDepartment(value); }} />
      <SearchableComboboxField id="weekly-process-month" label="Overtime Period Month" required disabled={!periods.length} value={month}
        options={months.map(value => ({ value, label: monthName(value) }))}
        placeholder={periods.length ? 'Search overtime months…' : 'No overtime periods configured'}
        onValueChange={value => { resetFeedback(); setMonth(value); setWeek(''); }} />
      <SearchableComboboxField id="weekly-process-week" label="Overtime Period Week" required disabled={!periodOptions.length} value={week}
        options={periodOptions.map(item => ({ value: item.id, label: item.name }))}
        placeholder={month ? 'Search weeks' : 'Choose a month first'} onValueChange={value => { resetFeedback(); setWeek(value); }} />
      <DatePicker label="From Date" disabled value={period?.periodStart ?? ''} />
      <DatePicker label="To Date" disabled value={period?.periodEnd ?? ''} />
      {error && <p className="text-sm text-danger sm:col-span-full" role="alert">{error}</p>}
      {notice && <p className="text-sm font-semibold text-brand sm:col-span-full" role="status">{notice}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-full">
        <Button type="submit" disabled={!periods.length}><Play size={16} />Process</Button>
        <Button type="button" variant="outline" onClick={() => { resetFeedback(); setDepartment(everyDepartment); setMonth(''); setWeek(''); }}>Cancel</Button>
      </div>
    </form>
    {report && <section className="panel mt-4 min-w-0" aria-label="OT Weekly Process results">
      <OrganizationReportHeader report={report} />
      <OrganizationReportTable table={{ ...table, rows: paging.items }} label="Weekly overtime results" />
      <Pagination {...paging} />
    </section>}
  </>;
}
