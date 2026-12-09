import { ChevronDown } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Pie, PieChart, XAxis, YAxis } from 'recharts';
import { Pagination, usePagination } from '../components/pagination';
import { ChartContainer, ChartTooltip } from '../components/ui/chart';
import { formatDate, isCalendarDate, payrollGroupDateRange, type FinancialYear } from '../data';
import { leaveDaysInRange } from '../leavePolicy';
import { useStore } from '../store';

type Visibility = {
  workforce: boolean;
  leave: boolean;
  hires: boolean;
  termination: boolean;
  promotion: boolean;
  demotion: boolean;
  transfer: boolean;
  travel: boolean;
};

type Metric = { label: string; value: number };
type ActivityRow = { id: string; employee: string; detail: string; date: string; endDate?: string };
type Activity = { title: string; rows: ActivityRow[]; detailLabel: string; dateLabel: string; travel?: boolean };

const monthFormat = { month: 'long', year: 'numeric' } as const;
const fullDateFormat = { day: 'numeric', month: 'short', year: 'numeric' } as const;
const chartColors = {
  value: { label: 'Count', color: '#176b57' },
  secondary: { label: 'Secondary', color: '#806199' },
};
const manpowerColors = ['#176b57', '#806199', '#b16e46', '#4b7f8b', '#749062', '#9e795c', '#57718b', '#a75662'];
const tooltipStyle = { border: '1px solid #dce6df', borderRadius: 8, color: '#304d42', fontSize: 12 };

function reportingYear(asOf: string, configured: FinancialYear | null) {
  if (configured && configured.startDate <= asOf && configured.endDate >= asOf) return configured;
  const year = Number(asOf.slice(0, 4)) - Number(asOf.slice(5, 7) < '04');
  return { startDate: `${year}-04-01`, endDate: `${year + 1}-03-31` };
}

function monthlyCounts(dates: string[], year: FinancialYear, asOf: string) {
  const counts = new Map<string, number>();
  for (const date of dates) {
    if (!isCalendarDate(date) || date < year.startDate || date > asOf) continue;
    const month = date.slice(0, 7);
    counts.set(month, (counts.get(month) ?? 0) + 1);
  }
  const months: Metric[] = [];
  const cursor = new Date(`${year.startDate.slice(0, 7)}-01T00:00:00Z`);
  while (cursor.toISOString().slice(0, 7) <= year.endDate.slice(0, 7)) {
    const month = cursor.toISOString().slice(0, 7);
    months.push({ label: formatDate(`${month}-01`, { month: 'short', year: '2-digit' }), value: counts.get(month) ?? 0 });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

function ChartSummary({ title, data, category, unit }: { title: string; data: Metric[]; category: string; unit: string }) {
  return <details className="group border-t border-line">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-3 text-xs font-semibold text-brand hover:bg-brand-light/60">
      <span>View data<span className="sr-only"> for {title}</span></span>
      <ChevronDown size={14} className="shrink-0 group-open:rotate-180" aria-hidden="true" />
    </summary>
    <div className="table-wrap">
      <table className="data-table">
        <caption className="sr-only">{title} data</caption>
        <thead><tr><th scope="col">{category}</th><th scope="col" className="text-right">{unit}</th></tr></thead>
        <tbody>{data.map(item => <tr key={item.label}><td>{item.label}</td><td className="text-right tabular-nums">{item.value}</td></tr>)}</tbody>
      </table>
    </div>
  </details>;
}

function BarPanel({ title, caption, data, byDepartment = false }: { title: string; caption: string; data: Metric[]; byDepartment?: boolean }) {
  const unit = byDepartment ? 'Approved days' : 'Employees';
  return <section className="panel flex min-w-0 flex-col" aria-label={title}>
    <div className="panel-header"><h2 className="panel-title">{title}</h2><span className="text-right text-xs text-muted">{caption}</span></div>
    {data.length ? <>
      <div className="flex flex-1 items-center p-4 pt-0">
        <ChartContainer config={chartColors} className="w-full" style={{ height: byDepartment ? Math.max(176, data.length * 26 + 22) : 190 }}>
          {byDepartment ? <BarChart accessibilityLayer aria-label={title} layout="vertical" data={data} margin={{ right: 10 }}>
            <CartesianGrid horizontal={false} stroke="#e6eee8" />
            <XAxis type="number" stroke="#526a60" domain={[0, maximum => Math.max(maximum, 1)]}
              allowDecimals={data.some(item => !Number.isInteger(item.value))} />
            <YAxis type="category" dataKey="label" tickLine={false} width={106} stroke="#526a60"
              tickFormatter={(label: string) => label.length > 17 ? `${label.slice(0, 15)}…` : label} />
            <ChartTooltip isAnimationActive={false} contentStyle={tooltipStyle} />
            <Bar dataKey="value" name={unit} radius={[0, 4, 4, 0]} fill="var(--color-secondary)" maxBarSize={16} isAnimationActive={false} />
          </BarChart> : <BarChart accessibilityLayer aria-label={title} data={data} margin={{ right: 8 }}>
            <CartesianGrid vertical={false} stroke="#e6eee8" />
            <XAxis dataKey="label" tickLine={false} stroke="#526a60" minTickGap={9} />
            <YAxis allowDecimals={false} domain={[0, maximum => Math.max(maximum, 1)]} width={26} stroke="#526a60" />
            <ChartTooltip isAnimationActive={false} contentStyle={tooltipStyle} />
            <Bar dataKey="value" name={unit} radius={[4, 4, 0, 0]} fill="var(--color-value)" maxBarSize={28} isAnimationActive={false} />
          </BarChart>}
        </ChartContainer>
      </div>
      <ChartSummary title={title} data={data} category={byDepartment ? 'Department' : 'Month'} unit={unit} />
    </> : <p className="px-5 pb-5 text-sm text-muted">No departments to display.</p>}
  </section>;
}

function ManpowerPanel({ data, asOf }: { data: Metric[]; asOf: string }) {
  const title = 'Manpower Listing';
  const slices = data.map((item, index) => ({ ...item, fill: manpowerColors[index % manpowerColors.length] }));
  return <section className="panel flex h-full flex-col" aria-label={title}>
    <div className="panel-header"><h2 className="panel-title">{title}</h2><span className="text-right text-xs text-muted">{formatDate(asOf, fullDateFormat)}</span></div>
    {slices.length ? <>
      <div className="flex flex-1 flex-wrap items-center justify-center gap-x-4 px-5 pb-4">
        <ChartContainer config={chartColors} className="h-44 w-44 shrink-0">
          <PieChart accessibilityLayer aria-label={title}>
            <ChartTooltip isAnimationActive={false} contentStyle={tooltipStyle} />
            <Pie data={slices} dataKey="value" nameKey="label" outerRadius="95%" innerRadius="49%" stroke="#fff" strokeWidth={2} isAnimationActive={false} />
          </PieChart>
        </ChartContainer>
        <ul className="max-h-44 min-w-[145px] flex-1 space-y-1.5 overflow-y-auto text-xs text-muted" aria-label="Employee counts by department">
          {slices.map(item => <li className="flex items-start gap-1.5" key={item.label}>
            <span className="mt-1 size-2 shrink-0 rounded-full" style={{ backgroundColor: item.fill }} aria-hidden="true" />
            <span className="flex-1 break-words">{item.label}</span><span className="font-semibold tabular-nums text-ink">{item.value}</span>
          </li>)}
        </ul>
      </div>
      <ChartSummary title={title} data={data} category="Department" unit="Employees" />
    </> : <p className="px-5 pb-5 text-sm text-muted">No active employees to display.</p>}
  </section>;
}

function MonthlyActivity({ title, rows, detailLabel, dateLabel, travel = false }: Activity) {
  const paging = usePagination(rows, rows.map(row => row.id).join(','), 5);
  return <details className="group border-t border-line">
    <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3 text-sm font-semibold text-ink hover:bg-brand-light/60">
      <span className="flex-1">{title}</span><span className="count-pill">{rows.length}</span>
      <ChevronDown size={16} className="shrink-0 text-muted group-open:rotate-180" aria-hidden="true" />
    </summary>
    {rows.length ? <>
      <div className="table-wrap" role="region" aria-label={`${title} table`} tabIndex={0}>
        <table className="data-table" aria-label={title}>
          <thead><tr><th scope="col">Staff Name</th><th scope="col">{detailLabel}</th><th scope="col">{dateLabel}</th>
            {travel && <th scope="col">To Date</th>}</tr></thead>
          <tbody>{paging.items.map(row => <tr key={row.id}>
            <td>{row.employee}</td><td>{row.detail || 'No details recorded'}</td><td>{row.date ? formatDate(row.date, fullDateFormat) : 'Date not recorded'}</td>
            {travel && <td>{row.endDate ? formatDate(row.endDate, fullDateFormat) : 'End date not recorded'}</td>}
          </tr>)}</tbody>
        </table>
      </div>
      <Pagination {...paging} />
    </> : <p className="px-5 pb-4 text-sm text-muted">No records this month.</p>}
  </details>;
}

export default function ManagementDashboardActivity({ asOf, visible }: { asOf: string; visible: Visibility }) {
  const { employees, leaves, staffMovements, staffOperations, financialYear } = useStore();
  const year = reportingYear(asOf, financialYear);
  const month = payrollGroupDateRange({ period: asOf.slice(0, 7) });
  const withinMonth = (date: string) => isCalendarDate(date) && date >= month.from && date <= asOf;
  const employeeById = new Map(employees.map(employee => [employee.id, employee]));
  const separations = new Map(employees.flatMap(({ id, employmentEndedOn }) =>
    isCalendarDate(employmentEndedOn) ? [[id, employmentEndedOn] as const] : []));
  for (const movement of staffMovements) {
    if (movement.kind === 'termination' && employeeById.has(movement.employeeId) && !separations.has(movement.employeeId)) {
      separations.set(movement.employeeId, movement.date);
    }
  }

  const manpower = new Map<string, number>();
  for (const employee of employees) {
    const ended = separations.get(employee.id);
    if (employee.joined > asOf || (ended && ended <= asOf)) continue;
    manpower.set(employee.department, (manpower.get(employee.department) ?? 0) + 1);
  }
  const leaveByDepartment = new Map(employees.map(employee => [employee.department, 0]));
  if (visible.leave) {
    for (const leave of leaves) {
      const employee = employeeById.get(leave.employeeId);
      if (leave.status !== 'Approved' || !employee) continue;
      const days = leaveDaysInRange(leave, year.startDate, asOf);
      leaveByDepartment.set(employee.department, (leaveByDepartment.get(employee.department) ?? 0) + days);
    }
  }
  const departmentMetrics = (values: Map<string, number>) => [...values.entries()].sort(([left], [right]) => left.localeCompare(right))
    .map(([label, value]) => ({ label, value }));
  const hireRows = employees.filter(employee => withinMonth(employee.joined))
    .map(employee => ({ id: employee.id, employee: employee.name, detail: employee.department, date: employee.joined }));
  const separationRows = [...separations].filter(([, date]) => withinMonth(date)).flatMap(([employeeId, date]) => {
    const employee = employeeById.get(employeeId);
    return employee ? [{ id: employeeId, employee: employee.name, detail: employee.department, date }] : [];
  });
  const movementRows = (kind: 'promotion' | 'demotion' | 'transfer') => staffMovements.flatMap(movement => {
    const employee = employeeById.get(movement.employeeId);
    if (movement.kind !== kind || !employee || !withinMonth(movement.date)) return [];
    return [{ id: movement.id, employee: employee.name, detail: kind === 'transfer' ? movement.after.department : movement.after.role, date: movement.date }];
  });
  const travelRows = staffOperations.flatMap(record => {
    const employee = record.employeeId ? employeeById.get(record.employeeId) : undefined;
    const { from, to, destination } = record.details;
    if (record.register !== 'travel' || !employee || !isCalendarDate(to) || to < month.from || (from || to) > month.to) return [];
    return [{ id: record.id, employee: employee.name, detail: destination, date: from ?? '', endDate: to }];
  });
  const activity: Activity[] = [
    { show: visible.termination, title: 'Termination', rows: separationRows, detailLabel: 'Department', dateLabel: 'Termination Date' },
    { show: visible.promotion, title: 'Promotion', rows: movementRows('promotion'), detailLabel: 'New Position', dateLabel: 'Effective Date' },
    { show: visible.hires, title: 'New Staff', rows: hireRows, detailLabel: 'Department', dateLabel: 'Join Date' },
    { show: visible.demotion, title: 'Demotion', rows: movementRows('demotion'), detailLabel: 'New Position', dateLabel: 'Effective Date' },
    { show: visible.transfer, title: 'Transfer', rows: movementRows('transfer'), detailLabel: 'New Department', dateLabel: 'Effective Date' },
    { show: visible.travel, title: 'Staff Travel', rows: travelRows, detailLabel: 'Destination', dateLabel: 'From Date', travel: true },
  ].filter(item => item.show);
  const hasWorkforceCharts = visible.hires || visible.workforce || visible.termination;
  const hasMonthlyPanels = visible.leave || activity.length > 0;
  const yearLabel = `${formatDate(year.startDate, monthFormat)} – ${formatDate(year.endDate, monthFormat)}`;

  if (!hasWorkforceCharts && !hasMonthlyPanels) return null;
  return <div className="grid min-w-0 gap-4">
    {hasWorkforceCharts && <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-4">
      {visible.hires && <BarPanel title="New Staff" caption={yearLabel} data={monthlyCounts(employees.map(employee => employee.joined), year, asOf)} />}
      {visible.workforce && <ManpowerPanel data={departmentMetrics(manpower)} asOf={asOf} />}
      {visible.termination && <BarPanel title="Separation Staff" caption={yearLabel} data={monthlyCounts([...separations.values()], year, asOf)} />}
    </div>}
    {hasMonthlyPanels && <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,360px),1fr))] items-start gap-4">
      {visible.leave && <BarPanel title="Leave Taken By Department" caption={`Through ${formatDate(asOf, fullDateFormat)}`}
        data={departmentMetrics(leaveByDepartment)} byDepartment />}
      {activity.length > 0 && <section className="panel min-w-0" aria-label="Current Month Information">
        <div className="panel-header"><h2 className="panel-title">Current Month Information</h2><span className="text-xs text-muted">{formatDate(asOf, monthFormat)}</span></div>
        {activity.map(item => <MonthlyActivity key={item.title} {...item}
          rows={item.rows.sort((left, right) => (right.date || right.endDate || '').localeCompare(left.date || left.endDate || ''))} />)}
      </section>}
    </div>}
  </div>;
}
