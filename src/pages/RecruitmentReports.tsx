import { useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '../components/ui/button';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { DateRangePicker, type DateRangeValue } from '../components/ui/date-time-picker';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { EmptyState } from '../components/ui';
import { Pagination, usePagination } from '../components/pagination';
import { downloadCsv } from '../lib/utils';
import { DEMO_DATE, type Employee, type EmployeeClassType } from '../data';
import { calculateRecruitmentMovement, getCandidateStage, type RecruitmentCandidate, type RecruitmentData } from '../recruitment';
import { labelOptions, RecruitmentBadge, RecruitmentLookup, shortRecruitmentDate } from './RecruitmentDialogs';

type ReportProps = { data: RecruitmentData; employees: readonly Employee[]; departments: readonly string[]; classTypes: readonly EmployeeClassType[] };
const allDepartments = { value: '', label: 'All departments' };
const monthNames = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' });
const monthAndYear = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const months = Array.from({ length: 12 }, (_, month) => ({ value: String(month + 1), label: monthNames.format(new Date(Date.UTC(2026, month, 1))) }));
const percent = new Intl.NumberFormat('en-GB', { style: 'percent', maximumFractionDigits: 2 });
const formatPercent = (value: number | null) => value === null ? 'No records' : percent.format(value);
const monthBounds = (year: number, month: number) => ({ from: new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10), to: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10) });
const within = (date: string, period?: DateRangeValue) => !period || (date >= period.from && date <= period.to);
const recruitmentSamplePeriod = monthBounds(Number(DEMO_DATE.slice(0, 4)), Number(DEMO_DATE.slice(5, 7)));

function yearsFor(employees: readonly Employee[], data: RecruitmentData) {
  const current = Number(DEMO_DATE.slice(0, 4));
  const years = new Set([current - 2, current - 1, current, current + 1]);
  const dates = [
    ...employees.flatMap(item => [item.joined, item.employmentEndedOn]),
    ...data.requisitions.map(item => item.requestDate),
    ...data.candidates.flatMap(item => [item.appliedOn, ...Object.values(item.assessments).map(result => result.date)]),
  ];
  for (const date of dates) {
    const year = Number(date?.slice(0, 4));
    if (year >= 1900 && year <= 2200) years.add(year);
  }
  return [...years].sort((a, b) => b - a).map(String);
}

function Export({ filename, rows, disabled }: { filename: string; rows: (string | number)[][]; disabled?: boolean }) {
  return <Button type="button" variant="outline" disabled={disabled} onClick={() => downloadCsv(filename, rows)}><Download size={15} aria-hidden />Export CSV</Button>;
}

function RecruitmentSummary({ data, employees }: Pick<ReportProps, 'data' | 'employees'>) {
  const [year, setYear] = useState(DEMO_DATE.slice(0, 4));
  const [month, setMonth] = useState(String(Number(DEMO_DATE.slice(5, 7))));
  const period = monthBounds(Number(year), Number(month));
  const fiscalStart = Number(month) < 4 ? Number(year) - 1 : Number(year);
  const annual = { from: monthBounds(fiscalStart, 4).from, to: monthBounds(fiscalStart + 1, 3).to };
  const movement = calculateRecruitmentMovement(employees, annual.from, annual.to);
  const average = (movement.opening + movement.ending) / 2;
  const openingDepartures = movement.departures.filter(employee => employee.joined < annual.from).length;
  const linkedEmployees = new Set(data.candidates.flatMap(candidate => candidate.employeeId ? [candidate.employeeId] : []));
  const interviewPasses = (step: keyof RecruitmentCandidate['assessments']) => {
    const completed = data.candidates.flatMap(candidate => {
      const result = candidate.assessments[step];
      return result && within(result.date, period) ? [result] : [];
    });
    return formatPercent(completed.length ? completed.filter(result => result.outcome === 'Pass').length / completed.length : null);
  };
  const monthLabel = monthAndYear.format(new Date(`${period.from}T00:00:00Z`));
  const cards = [
    { title: 'Monthly recruitment summary', period: monthLabel, rows: [
      ['Requisitions submitted', data.requisitions.filter(item => within(item.requestDate, period)).length],
      ['Applicants', data.candidates.filter(item => within(item.appliedOn, period)).length],
      ['Onboarded', employees.filter(item => linkedEmployees.has(item.id) && within(item.joined, period)).length],
    ] },
    { title: 'Interview pass funnel', period: monthLabel, rows: [
      ['First interview pass', interviewPasses('first')], ['Second interview pass', interviewPasses('second')], ['Medical clearance', interviewPasses('medical')],
    ] },
    { title: 'Annual turnover rate', period: `FY ${fiscalStart}–${fiscalStart + 1}`, rows: [
      ['Turnover', formatPercent(average ? movement.departures.length / average : null)],
      ['Retention', formatPercent(movement.opening ? (movement.opening - openingDepartures) / movement.opening : null)],
    ] },
  ];

  return <div className="space-y-4">
    <div className="flex flex-wrap gap-3 rounded-xl border border-line bg-surface p-4">
      <RecruitmentLookup label="Month" options={months} value={month} onValueChange={value => { if (value) setMonth(value); }} className="w-full sm:w-44" />
      <RecruitmentLookup label="Year" options={labelOptions(yearsFor(employees, data))} value={year} onValueChange={value => { if (value) setYear(value); }} className="w-full sm:w-36" />
    </div>
    <div className="grid gap-4 lg:grid-cols-3">
      {cards.map(card => <section key={card.title} className="panel min-w-0 space-y-3 p-4">
        <div><h2 className="text-base font-bold">{card.title}</h2><p className="text-xs text-ink/65">{card.period}</p></div>
        <dl className="space-y-2 border-t border-line pt-3 text-sm">
          {card.rows.map(([label, value]) => <div key={label} className="flex items-baseline justify-between gap-3">
            <dt>{label}</dt><dd className="font-bold tabular-nums text-brand">{value}</dd>
          </div>)}
        </dl>
      </section>)}
    </div>
  </div>;
}

function InterviewStatus({ data, departments, openCandidate }: Pick<ReportProps, 'data' | 'departments'> & { openCandidate: (candidate: RecruitmentCandidate) => void }) {
  const [department, setDepartment] = useState('');
  const [period, setPeriod] = useState<DateRangeValue>();
  const requests = new Map(data.requisitions.map(item => [item.id, item]));
  const formatOutcome = (assessment: RecruitmentCandidate['assessments']['first']) => assessment?.outcome ?? 'Pending';
  const formatScore = (assessment: RecruitmentCandidate['assessments']['first']) => assessment?.score === undefined
    ? assessment ? 'Not recorded' : 'Pending' : String(assessment.score);
  const candidates = [...data.candidates].reverse().flatMap(candidate => {
    const request = requests.get(candidate.requisitionId);
    if (!request || (department && request.department !== department) || !within(candidate.appliedOn, period)) return [];
    const { first, second, medical } = candidate.assessments;
    const values = [candidate.id, candidate.name, request.department, request.position, candidate.source, candidate.appliedOn,
      formatOutcome(first), formatScore(first), formatOutcome(second), formatScore(second), formatOutcome(medical), getCandidateStage(candidate)];
    return [{ candidate, values }];
  });
  const paging = usePagination(candidates, `${department}:${period?.from}:${period?.to}`, 8);
  const headers = ['Candidate no.', 'Candidate', 'Department', 'Position', 'Source', 'Applied on', 'First interview', 'First score', 'Second interview', 'Second score', 'Medical check', 'Stage'];
  const options = [...new Set([...departments, ...data.requisitions.map(item => item.department)])];
  const hasSampleApplications = data.candidates.some(candidate => candidate.id.startsWith('CAN-DEMO-') && within(candidate.appliedOn, recruitmentSamplePeriod));

  return <section className="panel min-w-0">
    {hasSampleApplications && <div className="px-4 pt-4">
      <DemoFilterHint onApply={() => { setDepartment(''); setPeriod(recruitmentSamplePeriod); }} actionLabel="Use sample dates">
        {shortRecruitmentDate(recruitmentSamplePeriod.from)} to {shortRecruitmentDate(recruitmentSamplePeriod.to)}
      </DemoFilterHint>
    </div>}
    <div className="flex flex-wrap items-end gap-3 p-4">
      <RecruitmentLookup label="Department" options={[allDepartments, ...labelOptions(options)]} value={department} onValueChange={setDepartment} className="w-full sm:w-56" />
      <div className="field w-full sm:w-56"><span>Application dates</span><DateRangePicker label="Application date range" value={period} onValueChange={setPeriod} /></div>
      <Export filename="interview-status.csv" rows={[headers, ...candidates.map(item => item.values)]} disabled={!candidates.length} />
    </div>
    <div className="table-wrap" role="region" aria-label="Interview status report data" tabIndex={0}>
      <table className="data-table min-w-[65rem]" aria-label="Interview status report">
        <thead><tr>{headers.map(header => <th key={header} scope="col">{header}</th>)}<th scope="col" className="text-right">Actions</th></tr></thead>
        <tbody>{paging.items.map(({ candidate, values }) => <tr key={candidate.id}>
          {values.map((value, index) => <td key={headers[index]}>{headers[index] === 'Stage' ? <RecruitmentBadge status={value} /> : headers[index] === 'Applied on' ? shortRecruitmentDate(value) : value}</td>)}
          <td className="text-right"><Button variant="outline" size="sm" type="button" aria-label={`View candidate ${candidate.name}`} onClick={() => openCandidate(candidate)}>View profile</Button></td>
        </tr>)}</tbody>
      </table>
    </div>
    {!candidates.length && <EmptyState title="No candidates match this report" description="Adjust the department or application dates." />}
    <Pagination {...paging} />
  </section>;
}

function MonthlyRecruitment({ data, employees, departments, classTypes }: ReportProps) {
  const [year, setYear] = useState(DEMO_DATE.slice(0, 4));
  const [month, setMonth] = useState(String(Number(DEMO_DATE.slice(5, 7))));
  const [department, setDepartment] = useState('');
  const period = monthBounds(Number(year), Number(month));
  const scope = department ? [department] : departments;
  const columns = ['Department', 'Opening staff', 'New employees', 'Departures', 'Closing staff', 'Growth rate', 'Turnover rate', 'Candidates applied'];
  const movements = scope.map(name => {
    const movement = calculateRecruitmentMovement(employees.filter(item => item.department === name), period.from, period.to);
    const requestIds = new Set(data.requisitions.filter(item => item.department === name).map(item => item.id));
    const applied = data.candidates.filter(item => requestIds.has(item.requisitionId) && within(item.appliedOn, period)).length;
    return { name, movement, values: [name, movement.opening, movement.hired.length, movement.departures.length, movement.ending,
      formatPercent(movement.growth), formatPercent(movement.turnover), applied] };
  });
  const classNames = new Map(classTypes.map(item => [item.id, item.name]));
  const hires = movements.flatMap(item => item.movement.hired);
  const departures = movements.flatMap(item => item.movement.departures);
  const filterKey = `${department}:${period.from}`;
  const movementPaging = usePagination(movements, filterKey, 10);
  const hirePaging = usePagination(hires, filterKey, 8);
  const departurePaging = usePagination(departures, filterKey, 8);
  const details = [['New employees', hires, hirePaging], ['Departures', departures, departurePaging]] as const;
  const exported = [columns, ...movements.map(item => item.values), ...details.flatMap(([title, rows]) => [
    [], [title], ['Employee', 'ID', 'Position', 'Department', 'Class', 'Date'], ...rows.map(item => [item.name, item.id, item.role, item.department,
      classNames.get(item.classType) ?? item.classType, (title === 'New employees' ? item.joined : item.employmentEndedOn) ?? '']),
  ])];

  return <div className="space-y-4">
    <section className="panel min-w-0">
      <div className="flex flex-wrap items-end gap-3 p-4">
        <RecruitmentLookup label="Month" options={months} value={month} onValueChange={value => { if (value) setMonth(value); }} className="w-full sm:w-40" />
        <RecruitmentLookup label="Year" options={labelOptions(yearsFor(employees, data))} value={year} onValueChange={value => { if (value) setYear(value); }} className="w-full sm:w-36" />
        <RecruitmentLookup label="Department" options={[allDepartments, ...labelOptions(departments)]} value={department} onValueChange={setDepartment} className="w-full sm:w-56" />
        <Export filename={`recruitment-${period.from.slice(0, 7)}.csv`} rows={exported} disabled={!movements.length} />
      </div>
      <div className="table-wrap" role="region" aria-label="Monthly recruitment report data" tabIndex={0}>
        <table className="data-table min-w-[51rem]" aria-label="Monthly recruitment report">
          <thead><tr>{columns.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
          <tbody>{movementPaging.items.map(({ name, values }) => <tr key={name}>{values.map((value, index) => <td key={columns[index]}>{value}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <Pagination {...movementPaging} />
      <p className="px-4 py-3 text-xs text-ink/70">Monthly growth uses new employees divided by opening headcount. Turnover uses departures divided by opening headcount.</p>
    </section>
    {details.map(([title, rows, paging]) => <section key={title} className="panel min-w-0">
      <h2 className="px-4 py-3 text-sm font-bold">{title}</h2>
      {rows.length ? <div className="table-wrap" role="region" aria-label={`${title} details`} tabIndex={0}>
        <table className="data-table min-w-[39rem]" aria-label={title}>
          <thead><tr>{['Employee', 'Position', 'Department', 'Class', 'Date'].map(value => <th key={value} scope="col">{value}</th>)}</tr></thead>
          <tbody>{paging.items.map(item => <tr key={item.id}><td>{item.name} · {item.id}</td><td>{item.role}</td><td>{item.department}</td>
            <td>{classNames.get(item.classType) ?? item.classType}</td><td>{shortRecruitmentDate((title === 'New employees' ? item.joined : item.employmentEndedOn) ?? '')}</td></tr>)}</tbody>
        </table>
      </div> : <p className="px-4 pb-4 text-sm text-ink/65">None recorded during this period.</p>}
      <Pagination {...paging} />
    </section>)}
  </div>;
}

function WorkforceGrowth({ data, employees, departments, classTypes }: ReportProps) {
  const [year, setYear] = useState(DEMO_DATE.slice(0, 4));
  const [department, setDepartment] = useState('');
  const [classType, setClassType] = useState('');
  const scoped = department ? employees.filter(item => item.department === department) : employees;
  const monthlyStaff = classType ? scoped.filter(item => item.classType === classType) : scoped;
  const start = Number(year);
  const periods = Array.from({ length: 12 }, (_, index) => monthBounds(start, 4 + index));
  const monthlyHeaders = ['Month', 'Opening staff', 'New employees', 'Departures', 'Closing staff', 'Growth rate', 'Turnover rate'];
  const monthly = periods.map(period => {
    const result = calculateRecruitmentMovement(monthlyStaff, period.from, period.to);
    return { period, result, label: monthAndYear.format(new Date(`${period.from}T00:00:00Z`)) };
  });
  const monthlyRows = monthly.map(({ label, result }) => [label, result.opening, result.hired.length, result.departures.length, result.ending,
    formatPercent(result.growth), formatPercent(result.turnover)]);
  const byClass = [
    { name: 'All classes', members: scoped },
    ...classTypes.map(item => ({ name: item.name, members: scoped.filter(employee => employee.classType === item.id) })),
  ];
  const annualHeaders = ['Class', 'Opening staff', 'New employees', 'Departures', 'Closing staff', 'Recruitment rate', 'Turnover rate'];
  const annualRows = byClass.map(({ name, members }) => {
    const result = calculateRecruitmentMovement(members, periods[0].from, periods[11].to);
    const average = (result.opening + result.ending) / 2;
    return [name, result.opening, result.hired.length, result.departures.length, result.ending,
      formatPercent(average ? result.hired.length / average : null), formatPercent(average ? result.departures.length / average : null)];
  });

  return <div className="space-y-4">
    <section className="panel min-w-0">
      <div className="flex flex-wrap items-end gap-3 p-4">
        <RecruitmentLookup label="Fiscal year" options={yearsFor(employees, data).map(value => ({ value, label: `${value}–${Number(value) + 1}` }))}
          value={year} onValueChange={value => { if (value) setYear(value); }} className="w-full sm:w-48" />
        <RecruitmentLookup label="Department" options={[allDepartments, ...labelOptions(departments)]} value={department} onValueChange={setDepartment} className="w-full sm:w-56" />
        <RecruitmentLookup label="Monthly class" options={[{ value: '', label: 'All classes' }, ...classTypes.map(item => ({ value: item.id, label: item.name }))]}
          value={classType} onValueChange={setClassType} className="w-full sm:w-44" />
        <Export filename={`workforce-growth-${year}.csv`} rows={[monthlyHeaders, ...monthlyRows, [], annualHeaders, ...annualRows]} />
      </div>
      <div className="table-wrap" role="region" aria-label="Monthly workforce movement data" tabIndex={0}>
        <table className="data-table min-w-[45rem]" aria-label="Monthly workforce movement">
          <thead><tr>{monthlyHeaders.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
          <tbody>{monthlyRows.map(row => <tr key={row[0]}>{row.map((value, index) => <td key={monthlyHeaders[index]}>{value}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p className="px-4 py-3 text-xs text-ink/70">The workbook fiscal year runs from April to March. Monthly rates use opening headcount.</p>
    </section>
    <section className="panel min-w-0">
      <h2 className="px-4 py-3 text-sm font-bold">Fiscal-year summary by class</h2>
      <div className="table-wrap" role="region" aria-label="Fiscal-year summary data" tabIndex={0}>
        <table className="data-table min-w-[45rem]" aria-label="Fiscal-year summary by class">
          <thead><tr>{annualHeaders.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
          <tbody>{annualRows.map(row => <tr key={row[0]}>{row.map((value, index) => <td key={annualHeaders[index]}>{value}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p className="px-4 py-3 text-xs text-ink/70">Annual recruitment and turnover rates use average opening and closing headcount.</p>
    </section>
  </div>;
}

export function RecruitmentReports({ openCandidate, ...props }: ReportProps & { openCandidate: (candidate: RecruitmentCandidate) => void }) {
  return <Tabs defaultValue="summary" className="min-w-0">
    <TabsList aria-label="Recruitment reports" className="mb-2 h-auto max-w-full flex-wrap justify-start gap-1">
      <TabsTrigger value="summary">Summary</TabsTrigger>
      <TabsTrigger value="interview-status">Interview status</TabsTrigger>
      <TabsTrigger value="monthly-recruitment">Monthly recruitment</TabsTrigger>
      <TabsTrigger value="workforce-growth">Growth &amp; turnover</TabsTrigger>
    </TabsList>
    <TabsContent value="summary"><RecruitmentSummary data={props.data} employees={props.employees} /></TabsContent>
    <TabsContent value="interview-status"><InterviewStatus data={props.data} departments={props.departments} openCandidate={openCandidate} /></TabsContent>
    <TabsContent value="monthly-recruitment"><MonthlyRecruitment {...props} /></TabsContent>
    <TabsContent value="workforce-growth"><WorkforceGrowth {...props} /></TabsContent>
  </Tabs>;
}
