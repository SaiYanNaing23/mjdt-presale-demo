import { useId, useMemo, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { ListTree, Minus, Network, Plus, Printer } from 'lucide-react';
import { Button } from '../components/ui';
import { OrganizationDiagram } from '../components/OrganizationDiagram';
import { OrganizationReportHeader } from '../components/OrganizationReport';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { buildOrganizationChart, organizationChartReportTable, type OrganizationDepartment } from '../organizationChart';
import { companyForDepartment } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { organizationChartLink, type OrganizationChartView } from '../navigation';
import { useStore } from '../store';
import '../organizationChart.css';

function subscribeToLocation(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

function chartQuery() {
  return window.location.hash.split('?')[1] ?? '';
}

const allDepartments = 'all-departments';
const departmentOption = (name: string) => `department:${name}`;
const employeeCountLabel = (count: number) => `${count} ${count === 1 ? 'employee' : 'employees'}`;
const minimumZoom = 40;
const maximumZoom = 160;
const zoomStep = 10;

type ChartNodeProps = {
  level: 'Company' | 'Department' | 'Team' | 'Section' | 'Position' | 'Employee';
  name: string;
  detail?: string;
  children?: ReactNode;
};

function ChartNode({ level, name, detail, children }: ChartNodeProps) {
  return <li data-level={level.toLowerCase()}>
    <span className="org-chart-node">
      <small className="org-chart-level">{level}</small>
      <strong className="org-chart-name">{name}</strong>
      {detail && <small className="org-chart-meta">{detail}</small>}
    </span>
    {children && <ul>{children}</ul>}
  </li>;
}

function OrganizationTree({ departments, company, logo }: {
  departments: readonly OrganizationDepartment[];
  company: string;
  logo?: string;
}) {
  return <>
    <div className="org-chart-print-heading hidden print:block">
      {logo && <img src={logo} alt="Company logo" className="org-chart-company-logo" />}
      <h2>{company} · Organization chart report</h2>
    </div>
    <ul className="org-chart-branches">
      <ChartNode level="Company" name={company} detail={employeeCountLabel(departments.reduce((count, department) => count + department.employeeCount, 0))}>
        {departments.length > 0 && departments.map(department => <ChartNode key={department.name} level="Department" name={department.name}
          detail={employeeCountLabel(department.employeeCount)}>
          {department.teams.length > 0 && department.teams.map(team =>
            <ChartNode key={team.name} level="Team" name={team.name}>
              {team.sections.map(section =>
                <ChartNode key={section.name} level="Section" name={section.name}>
                  {section.positions.map(position =>
                    <ChartNode key={position.name} level="Position" name={position.name}>
                      {position.employees.map(employee =>
                        <ChartNode key={employee.id} level="Employee" name={employee.name} detail={employee.id} />
                      )}
                    </ChartNode>
                  )}
                </ChartNode>
              )}
            </ChartNode>
          )}
        </ChartNode>)}
      </ChartNode>
    </ul>
  </>;
}

export function OrganizationChartPage() {
  const query = new URLSearchParams(useSyncExternalStore(subscribeToLocation, chartQuery));
  const view: OrganizationChartView = query.get('view') === 'tree' ? 'tree' : 'chart';
  const requestedDepartment = query.get('department') ?? '';
  const requestedCompany = query.get('company') ?? '';
  return <OrganizationChartReport key={JSON.stringify([requestedCompany, requestedDepartment])}
    requestedCompany={requestedCompany} requestedDepartment={requestedDepartment} view={view} />;
}

function OrganizationChartReport({ requestedCompany, requestedDepartment, view }: {
  requestedCompany: string; requestedDepartment: string; view: OrganizationChartView;
}) {
  const { organization, organizationGroups, employees, employeeClassTypes, attendanceShifts, settings } = useStore();
  const companies = organizationGroups.filter(group => group.kind === 'company');
  const requestedScope = requestedDepartment ? departmentOption(requestedDepartment) : requestedCompany ? allDepartments : '';
  const appliedCompany = requestedCompany ? companies.find(item => item.id === requestedCompany)
    : companyForDepartment(organizationGroups, organization.find(unit => unit.name === requestedDepartment));
  const [companyId, setCompanyId] = useState(appliedCompany?.id ?? '');
  const [draftDepartment, setDraftDepartment] = useState(requestedScope);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(100);
  const id = useId();
  const company = companies.find(item => item.id === companyId) ?? companies[0];
  const chart = useMemo(() => {
    const unitsByName = new Map(organization.map(unit => [unit.name, unit]));
    return buildOrganizationChart(organization, employees).filter(department =>
      companyForDepartment(organizationGroups, unitsByName.get(department.name))?.id === company?.id);
  }, [organization, organizationGroups, employees, company?.id]);
  const department = chart.find(item => departmentOption(item.name) === draftDepartment);
  const showAll = draftDepartment === allDepartments;
  const showReport = Boolean(appliedCompany && company?.id === appliedCompany.id && draftDepartment === requestedScope && (showAll || department));
  const browseCompany = Boolean(company && view === 'chart' && !requestedScope && !draftDepartment);
  const wholeCompany = showAll || browseCompany;
  const departments = useMemo(() => wholeCompany ? chart : department ? [department] : [], [wholeCompany, chart, department]);
  const scopeLabel = wholeCompany ? 'All departments' : department?.name ?? '';
  const brand = organizationReportBrand(company, settings);
  const hasEmployees = departments.some(unit => unit.employeeCount > 0);
  const report: OrganizationReportDocument | undefined = showReport ? {
    ...brand,
    filename: `organization-chart-${showAll ? brand.companyName : scopeLabel}`,
    title: 'Organization chart report',
    details: [['Department', scopeLabel]],
    tables: [organizationChartReportTable(departments, employeeClassTypes, attendanceShifts)],
  } : undefined;

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!company) return setError('Choose a company.');
    if (!showAll && !department) return setError('Choose a department.');
    setError('');
    window.location.hash = organizationChartLink(department?.name, view, showAll ? company.id : '');
  }

  function cancel() {
    setDraftDepartment('');
    setError('');
    window.location.hash = organizationChartLink('', view);
  }

  return <>
    <div className="org-chart-controls org-chart-toolbar">
      <div className="page-heading org-chart-heading">
        <h1 className="page-title">Organization chart report</h1>
      </div>
      <form className="panel toolbar org-chart-filters" aria-label="Organization chart filters" onSubmit={preview}>
        {companies.length > 1 && <SearchableComboboxField id={`${id}-company`} label="Company" className="org-chart-filter"
          options={companies.map(item => ({ value: item.id, label: item.description }))} value={company?.id ?? ''} required
          onValueChange={value => { setCompanyId(value); setDraftDepartment(''); setError(''); }} />}
        <SearchableComboboxField id={`${id}-department`} label="Report department" className="org-chart-filter"
          options={[{ value: allDepartments, label: 'All departments' }, ...chart.map(item => ({ value: departmentOption(item.name), label: item.name }))]}
          value={draftDepartment} required
          onValueChange={value => { setDraftDepartment(value); setError(''); }} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={!company}>Preview</Button>
          <Button type="button" variant="outline" onClick={cancel}>Cancel</Button>
        </div>
        <div className="org-chart-view-switch" role="group" aria-label="Chart view">
          {([['chart', 'Org chart', Network], ['tree', 'Tree', ListTree]] as const).map(([mode, label, Icon]) =>
            <button key={mode} type="button" aria-pressed={view === mode}
              onClick={() => { if (view !== mode) window.location.hash = organizationChartLink(requestedDepartment, mode, requestedCompany); }}>
              <Icon size={15} aria-hidden="true" />{label}
            </button>
          )}
        </div>
        {view === 'chart' && (showReport || browseCompany) && <div className="inline-flex min-w-0 items-center gap-1" role="group" aria-label="Chart zoom">
          <Button type="button" variant="outline" size="icon" aria-label="Zoom out" title="Zoom out" disabled={zoom <= minimumZoom}
            onClick={() => setZoom(current => Math.max(minimumZoom, current - zoomStep))}><Minus size={16} aria-hidden="true" /></Button>
          <Button type="button" variant="outline" className="min-w-[4.25rem] tabular-nums" aria-label="Reset zoom" title="Reset zoom"
            onClick={() => setZoom(100)}><span aria-live="polite">{zoom}%</span></Button>
          <Button type="button" variant="outline" size="icon" aria-label="Zoom in" title="Zoom in" disabled={zoom >= maximumZoom}
            onClick={() => setZoom(current => Math.min(maximumZoom, current + zoomStep))}><Plus size={16} aria-hidden="true" /></Button>
        </div>}
        {error && <p className="basis-full text-sm text-red-700" role="alert">{error}</p>}
      </form>
    </div>
    {report && <div className="panel mb-4">
      <OrganizationReportHeader report={report}>
        <Button type="button" variant="outline" onClick={() => window.print()}><Printer size={16} aria-hidden="true" />Print report</Button>
      </OrganizationReportHeader>
    </div>}
    {(report || browseCompany) && <section className={`org-chart-report ${view === 'tree' ? 'org-chart-tree' : 'org-chart-diagram'}`}
      aria-label={`Organization chart for ${scopeLabel}`}>
      {view === 'chart'
        ? <OrganizationDiagram key={company?.id} departments={departments} scale={zoom / 100} company={brand.companyName} logo={brand.logo}
          defaultCompanyOpen={Boolean(department)} />
        : <OrganizationTree departments={departments} company={brand.companyName} logo={brand.logo} />}
      {!departments.length ? <p className="org-chart-empty">No departments available.</p>
        : !hasEmployees && <p className="org-chart-empty">{wholeCompany ? 'No employees assigned to these departments.' : 'No employees assigned to this department.'}</p>}
    </section>}
    {!report && !browseCompany && !chart.length && <p className="org-chart-empty">No departments available.</p>}
  </>;
}
