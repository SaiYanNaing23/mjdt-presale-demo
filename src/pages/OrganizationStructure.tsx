import { useId, useState, type FormEvent } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import { OrganizationReportHeader, OrganizationReportTable } from '../components/OrganizationReport';
import { Pagination, usePagination } from '../components/pagination';
import { Button, EmptyState } from '../components/ui';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { formatDate, type OrganizationUnitDraft } from '../data';
import { organizationChartLink } from '../navigation';
import { buildOrganizationChart, organizationChartReportTable } from '../organizationChart';
import { groupIdsForDepartment, primaryCompanyId, type OrganizationCompany, type OrganizationGroup } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { currentMovementDate } from '../staffMovement';
import { useStore } from '../store';

type OrganizationRegisterRow = { department: string; cells: (string | number)[] };

function useReportCompany(groups: readonly OrganizationGroup[]) {
  const companies = groups.filter(group => group.kind === 'company');
  const [companyId, setCompanyId] = useState('');
  return { companies, company: companies.find(item => item.id === companyId) ?? companies[0], setCompanyId };
}

function CompanyFilter({ companies, company, onChange }: {
  companies: readonly OrganizationCompany[]; company?: OrganizationCompany; onChange: (id: string) => void;
}) {
  const id = useId();
  if (companies.length < 2) return null;
  return <SearchableComboboxField id={id} label="Company" className="w-full sm:max-w-xs" required value={company?.id ?? ''}
    options={companies.map(item => ({ value: item.id, label: item.description }))} onValueChange={onChange} />;
}

function ReportFilterActions({ disabled, onCancel }: { disabled: boolean; onCancel: () => void }) {
  return <div className="flex flex-wrap gap-2">
    <Button type="submit" disabled={disabled}>Preview</Button>
    <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
  </div>;
}

const reportDate = () => formatDate(currentMovementDate(), { day: '2-digit', month: '2-digit', year: 'numeric' });

export function OrganizationStructurePage({ level }: { level: 'teams' | 'sections' }) {
  const { organization, organizationGroups, employees, settings } = useStore();
  const { companies, company, setCompanyId } = useReportCompany(organizationGroups);
  const [department, setDepartment] = useState('');
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState(false);
  const departmentFilterId = useId();
  const sectionRegister = level === 'sections';
  const title = sectionRegister ? 'Sections' : 'Teams';
  const columns = sectionRegister
    ? ['Section', 'Team', 'Department', 'Positions', 'Employees']
    : ['Team', 'Department', 'Sections', 'Employees'];
  const companyUnits = company ? organization.filter(unit => groupIdsForDepartment(organizationGroups, unit).includes(company.id)) : [];
  const departmentNames = new Set(companyUnits.map(unit => unit.name));
  const chart = buildOrganizationChart(companyUnits, employees.filter(employee => departmentNames.has(employee.department)));
  const departmentOptions = [
    { label: 'All departments', value: '' },
    ...chart.map(item => ({ label: item.name, value: item.name })),
  ];
  const search = query.trim().toLowerCase();
  const rows = chart.filter(item => !department || item.name === department).flatMap(item =>
    item.teams.flatMap<OrganizationRegisterRow>(team => sectionRegister
      ? team.sections.map(section => ({
        department: item.name,
        cells: [section.name, team.name, item.name, section.positions.length, section.employeeCount],
      }))
      : [{
        department: item.name,
        cells: [team.name, item.name, team.sections.length, team.employeeCount],
      }])
  ).filter(row => row.cells.join(' ').toLowerCase().includes(search));
  const paging = usePagination(rows, JSON.stringify([level, company?.id, department, search]));
  const report: OrganizationReportDocument = {
    ...organizationReportBrand(company, settings), filename: `organization-${level}`, title,
    details: [['Date', reportDate()], ['Department', department || 'All departments'], ...(query.trim() ? [['Search', query.trim()] as [string, string]] : [])],
    tables: [{ columns, rows: rows.map(row => row.cells) }],
  };

  function cancel() {
    setCompanyId(''); setDepartment(''); setQuery(''); setPreview(false);
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{title}</h1></div>
    <form className="panel toolbar flex-wrap items-end" aria-label={`${title} filters`}
      onSubmit={(event: FormEvent) => { event.preventDefault(); setPreview(true); }}>
      <CompanyFilter companies={companies} company={company} onChange={id => { setCompanyId(id); setDepartment(''); setPreview(false); }} />
        <SearchableComboboxField id={departmentFilterId} label="Department" options={departmentOptions}
          value={department} onValueChange={value => { setDepartment(value); setPreview(false); }} className="w-full sm:max-w-xs" />
        <label className="register-search">
          <Search size={16} aria-hidden="true" />
          <input className="input" type="search" aria-label={`Search ${level}`} placeholder={`Search ${level}…`}
            value={query} onChange={event => { setQuery(event.target.value); setPreview(false); }} />
        </label>
      <ReportFilterActions disabled={!company} onCancel={cancel} />
    </form>
    {preview && company && <section className="panel mt-4" aria-label={`${title} register`}>
      <OrganizationReportHeader report={report} />
      {rows.length ? <div className="table-wrap" role="region" aria-label={`${title} table`} tabIndex={0}>
        <table className="data-table">
          <thead><tr>
            {columns.map(column => <th key={column} scope="col">{column}</th>)}
            <th scope="col">Organization chart</th>
          </tr></thead>
          <tbody>
            {paging.items.map(row => <tr key={JSON.stringify(row.cells.slice(0, sectionRegister ? 3 : 2))}>
              {row.cells.map((cell, index) => <td key={columns[index]}>
                {index === 0 ? <span className="font-bold text-ink">{cell}</span> : cell}
              </td>)}
              <td><a className="text-button" href={organizationChartLink(row.department)}
                aria-label={`View organization chart for ${row.department}`}>
                View chart <ArrowUpRight size={15} aria-hidden="true" />
              </a></td>
            </tr>)}
          </tbody>
        </table>
      </div> : <EmptyState title={`No ${level} found`} description="Try another department or search." />}
      <Pagination {...paging} />
    </section>}
  </>;
}

const listingOrders = [
  { value: 'hierarchy', label: 'Hierarchy' },
  { value: 'department', label: 'Department A–Z' },
  { value: 'employee', label: 'Employee A–Z' },
];

const contactColumns = ['Code', 'Description', 'Phone No', 'Auto Dial', 'Address'];
const contactOrders = [{ value: 'hierarchy', label: 'Hierarchy' },
  ...contactColumns.map((label, index) => ({ value: String(index), label }))];

export function OrganizationListingPage() {
  return <>
    <div className="page-heading"><h1 className="page-title">Organization Listing</h1></div>
    <Tabs defaultValue="units">
      <TabsList aria-label="Organization listings" className="h-auto flex-wrap justify-start">
        <TabsTrigger value="units">Organization units</TabsTrigger>
        <TabsTrigger value="staff">Staff hierarchy</TabsTrigger>
      </TabsList>
      <TabsContent value="units"><OrganizationUnitListing /></TabsContent>
      <TabsContent value="staff"><OrganizationStaffListing /></TabsContent>
    </Tabs>
  </>;
}

function OrganizationUnitListing() {
  const { organization, organizationGroups, settings } = useStore();
  const { companies, company, setCompanyId } = useReportCompany(organizationGroups);
  const [department, setDepartment] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('hierarchy');
  const [preview, setPreview] = useState(false);
  const id = useId();
  const search = query.trim().toLowerCase();
  const companyUnits = company ? organization.filter(unit => groupIdsForDepartment(organizationGroups, unit).includes(company.id)) : [];
  const selectedDepartment = companyUnits.find(unit => unit.name === department);
  function row(unit: OrganizationUnitDraft, parents: string[], groupId?: string) {
    return { key: groupId ? `group:${groupId}` : JSON.stringify([...parents, unit.name]), depth: parents.length,
      cells: [unit.name, unit.description || unit.descriptionMyanmar || '', unit.phone ?? '', unit.extension ?? '', unit.address ?? ''] };
  }
  function departmentRows(parentId: string, parents: string[]) {
    return companyUnits.filter(unit => (unit.parentId ?? primaryCompanyId) === parentId
      && (!selectedDepartment || unit.name === selectedDepartment.name)).flatMap(department => {
      const departmentPath = [...parents, department.name];
      return [row(department, parents), ...(department.teams ?? []).flatMap(team => [
        row(team, departmentPath), ...(team.sections ?? []).map(section => row(section, [...departmentPath, team.name])),
      ])];
    });
  }
  const rows = (company ? [row(company, [], company.id),
    ...organizationGroups.flatMap(branch => branch.kind === 'branch' && branch.parentId === company.id
      && (!selectedDepartment || selectedDepartment.parentId === branch.id)
      ? [row(branch, [company.id], branch.id), ...departmentRows(branch.id, [company.id, branch.id])] : []),
    ...departmentRows(company.id, [company.id]),
  ] : []).filter(item => item.cells.join(' ').toLowerCase().includes(search));
  if (sort !== 'hierarchy') {
    const index = Number(sort);
    rows.sort((left, right) => left.cells[index].localeCompare(right.cells[index], undefined, { numeric: true }));
  }
  const paging = usePagination(rows, JSON.stringify([company?.id, department, search, sort]));
  const report: OrganizationReportDocument = {
    ...organizationReportBrand(company, settings), filename: 'organization-listing', title: 'Organization Listing',
    details: [['Date', reportDate()],
      ...(selectedDepartment ? [['Department', selectedDepartment.name] as const] : []),
      ...(query.trim() ? [['Search', query.trim()] as const] : [])],
    tables: [{ columns: contactColumns, rows: rows.map(item => item.cells) }],
  };

  function cancel() {
    setCompanyId(''); setDepartment(''); setQuery(''); setSort('hierarchy'); setPreview(false);
  }

  return <>
    <form className="panel toolbar flex-wrap items-end" aria-label="Organization listing filters"
      onSubmit={event => { event.preventDefault(); setPreview(true); }}>
      <CompanyFilter companies={companies} company={company}
        onChange={value => { setCompanyId(value); setDepartment(''); setPreview(false); }} />
      <SearchableComboboxField id={`${id}-department`} label="Department" className="w-full sm:max-w-xs"
        options={[{ value: '', label: 'All departments' }, ...companyUnits.map(unit => ({ value: unit.name, label: unit.name }))]}
        value={selectedDepartment?.name ?? ''} onValueChange={value => { setDepartment(value); setPreview(false); }} />
      <SearchableComboboxField id={`${id}-sort`} label="Sort by" options={contactOrders} value={sort}
        onValueChange={value => { setSort(value || 'hierarchy'); setPreview(false); }} className="w-full sm:max-w-44" />
      <label className="register-search">
        <Search size={16} aria-hidden="true" />
        <input className="input" type="search" aria-label="Search organization units" placeholder="Search organization units…"
          value={query} onChange={event => { setQuery(event.target.value); setPreview(false); }} />
      </label>
      <ReportFilterActions disabled={!company} onCancel={cancel} />
    </form>
    {preview && company && <section className="panel mt-4" aria-label="Organization units">
      <OrganizationReportHeader report={report} />
      {rows.length ? <div className="table-wrap" role="region" aria-label="Organization unit table" tabIndex={0}>
        <table className="data-table">
          <thead><tr>{contactColumns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
          <tbody>{paging.items.map(item => <tr key={item.key}>
            <th scope="row"><span className="block font-semibold" style={{ paddingInlineStart: `${item.depth * 0.6}rem` }}>{item.cells[0]}</span></th>
            {item.cells.slice(1).map((value, index) => <td key={contactColumns[index + 1]} className="whitespace-pre-wrap">{value || 'Not recorded'}</td>)}
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState title="No matching organization units" description="Try another search." />}
      <Pagination {...paging} />
    </section>}
  </>;
}

function OrganizationStaffListing() {
  const { organization, organizationGroups, employees, employeeClassTypes, attendanceShifts, settings } = useStore();
  const { companies, company, setCompanyId } = useReportCompany(organizationGroups);
  const [department, setDepartment] = useState('');
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState('hierarchy');
  const [preview, setPreview] = useState(false);
  const id = useId();
  const search = query.trim().toLowerCase();
  const companyUnits = company ? organization.filter(unit => groupIdsForDepartment(organizationGroups, unit).includes(company.id)) : [];
  const departmentNames = new Set(companyUnits.map(unit => unit.name));
  const chart = buildOrganizationChart(companyUnits, employees.filter(employee => departmentNames.has(employee.department)));
  const departmentOptions = [
    { label: 'All departments', value: '' },
    ...chart.map(item => ({ label: item.name, value: item.name })),
  ];
  const hierarchy = organizationChartReportTable(chart.filter(item => !department || item.name === department), employeeClassTypes, attendanceShifts);
  const rows = hierarchy.rows.filter(row => row.join(' ').toLowerCase().includes(search));
  if (order === 'department' || order === 'employee') {
    const index = order === 'department' ? 0 : 5;
    rows.sort((left, right) => left[index].localeCompare(right[index], 'en', { numeric: true }));
  }
  const paging = usePagination(rows, JSON.stringify([company?.id, department, search, order]));
  const report: OrganizationReportDocument = {
    ...organizationReportBrand(company, settings), filename: 'organization-staff-hierarchy', title: 'Staff hierarchy',
    details: [['Date', reportDate()], ['Department', department || 'All departments']], tables: [{ columns: hierarchy.columns, rows }],
  };

  function cancel() {
    setCompanyId(''); setDepartment(''); setQuery(''); setOrder('hierarchy'); setPreview(false);
  }

  return <>
    <form className="panel toolbar flex-wrap items-end" aria-label="Staff hierarchy filters"
      onSubmit={event => { event.preventDefault(); setPreview(true); }}>
      <CompanyFilter companies={companies} company={company} onChange={value => { setCompanyId(value); setDepartment(''); setPreview(false); }} />
        <SearchableComboboxField id={`${id}-department`} label="Department" options={departmentOptions}
          value={department} onValueChange={value => { setDepartment(value); setPreview(false); }} className="w-full sm:max-w-xs" />
        <SearchableComboboxField id={`${id}-order`} label="Sort by" options={listingOrders}
          value={order} onValueChange={value => { setOrder(value || 'hierarchy'); setPreview(false); }} className="w-full sm:max-w-44" />
        <label className="register-search"><Search size={16} aria-hidden="true" />
          <input className="input" type="search" aria-label="Search organization listing" placeholder="Search listing…"
            value={query} onChange={event => { setQuery(event.target.value); setPreview(false); }} />
        </label>
      <ReportFilterActions disabled={!company} onCancel={cancel} />
    </form>
    {preview && company && <section className="panel mt-4" aria-label="Staff hierarchy">
      <OrganizationReportHeader report={report} />
      {rows.length ? <OrganizationReportTable label="Organization listing table" table={{ columns: hierarchy.columns, rows: paging.items }} />
        : <EmptyState title="No organization records" description="Try another department or search." />}
      <Pagination {...paging} />
    </section>}
  </>;
}
