import { useState, type FormEvent } from 'react';
import { OrganizationReportHeader, OrganizationReportTable } from '../components/OrganizationReport';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { employeeOptionName, formatDate, isCalendarDate } from '../data';
import { sortByStaffNumber } from '../lib/staff-order';
import { companyForDepartment } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { currentMovementDate } from '../staffMovement';
import { useStore } from '../store';

const title = 'Staff Information Listing By General Rule';
const headings = ['Staff No', 'Staff Name', 'Post', 'Race', 'Department', 'Date of Birth'];
const reportDateFormat = { day: 'numeric', month: 'short', year: 'numeric' } as const;
const identityRules = [{ value: 'eq', label: 'Equal' }, { value: 'ne', label: 'Not equal' }];
const ageRules = [
  { ...identityRules[0], matches: (age: number, limit: number) => age === limit },
  { ...identityRules[1], matches: (age: number, limit: number) => age !== limit },
  { value: 'gt', label: 'Greater than', matches: (age: number, limit: number) => age > limit },
  { value: 'lt', label: 'Less than', matches: (age: number, limit: number) => age < limit },
  { value: 'gte', label: 'Greater than or equal to', matches: (age: number, limit: number) => age >= limit },
  { value: 'lte', label: 'Less than or equal to', matches: (age: number, limit: number) => age <= limit },
];

function ageAt(dateOfBirth: string | undefined, date: string) {
  if (!isCalendarDate(dateOfBirth) || !isCalendarDate(date) || dateOfBirth > date) return undefined;
  const years = Number(date.slice(0, 4)) - Number(dateOfBirth.slice(0, 4));
  return years - Number(date.slice(5) < dateOfBirth.slice(5));
}

function matchesIdentity(actual: string | undefined, selected: string, rule: string) {
  return !selected || Boolean(actual && (rule === 'ne' ? actual !== selected : actual === selected));
}

export function EmployeeGeneralRuleReport() {
  const { employees, employeeRaces, organization, organizationGroups, settings } = useStore();
  const companies = organizationGroups.filter(group => group.kind === 'company');
  const defaultFilters = { company: companies[0]?.id ?? '', department: '', query: '', post: '', postRule: 'eq',
    race: '', raceRule: 'eq', age: '', ageRule: 'eq', ageDate: currentMovementDate() };
  const [filters, setFilters] = useState(defaultFilters);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');
  const company = companies.find(item => item.id === filters.company) ?? companies[0];
  const departments = organization.filter(unit => !company || companyForDepartment(organizationGroups, unit)?.id === company.id);
  const companyDepartments = new Set(departments.map(unit => unit.name));
  const staff = sortByStaffNumber(employees.filter(employee => !company || companyDepartments.has(employee.department)));
  const postOptions = [{ value: '', label: 'All posts' }, ...[...new Set(staff.map(employee => employee.role))].sort()
    .map(value => ({ value, label: value }))];
  const raceOptions = [{ value: '', label: 'All races' },
    ...employeeRaces.map(option => ({ value: option.id, label: option.name }))];
  const search = filters.query.trim().toLowerCase();
  const ageRule = ageRules.find(rule => rule.value === filters.ageRule) ?? ageRules[0];
  const rows = staff.flatMap(employee => {
    if (filters.department && employee.department !== filters.department) return [];
    if (!matchesIdentity(employee.role, filters.post, filters.postRule) || !matchesIdentity(employee.race, filters.race, filters.raceRule)) return [];
    if (filters.age) {
      const age = ageAt(employee.dateOfBirth, filters.ageDate);
      if (age === undefined || !ageRule.matches(age, Number(filters.age))) return [];
    }
    const data = [employee.staffNo?.trim() || employee.id, employee.name, employee.role,
      employeeOptionName(employee.race ?? '', employeeRaces), employee.department,
      isCalendarDate(employee.dateOfBirth) ? formatDate(employee.dateOfBirth, reportDateFormat) : ''];
    return data.some(value => value.toLowerCase().includes(search)) ? [data] : [];
  });
  const paging = usePagination(rows, JSON.stringify(filters));
  const report: OrganizationReportDocument = {
    ...organizationReportBrand(company, settings), title, filename: 'staff-information-general-rule',
    details: [
      ['Department', filters.department || 'All departments'],
      ...(filters.post ? [['Post', `${identityRules.find(rule => rule.value === filters.postRule)?.label} ${filters.post}`] as const] : []),
      ...(filters.race ? [['Race', `${identityRules.find(rule => rule.value === filters.raceRule)?.label} ${employeeOptionName(filters.race, employeeRaces)}`] as const] : []),
      ...(filters.age && isCalendarDate(filters.ageDate) ? [['Age', `${ageRule.label} ${filters.age}`],
        ['Age as of', formatDate(filters.ageDate, reportDateFormat)]] as const : []),
    ],
    tables: [{ columns: headings, rows }],
  };

  function change(next: typeof filters) {
    setFilters(next);
    setError('');
    setPreview(false);
  }

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (filters.age && (!/^\d+$/.test(filters.age) || !Number.isSafeInteger(Number(filters.age)))) return setError('Enter age in whole years.');
    if (filters.age && !isCalendarDate(filters.ageDate)) return setError('Choose the date to use for the age comparison.');
    setError('');
    setPreview(true);
    paging.setPage(1);
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{title}</h1></div>
    <form className="panel grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={`${title} filters`} onSubmit={run} noValidate>
      {companies.length > 1 && <SearchableComboboxField id="staff-general-company" label="Company" value={company?.id ?? ''}
        options={companies.map(item => ({ value: item.id, label: item.description }))}
        onValueChange={value => change({ ...filters, company: value || defaultFilters.company, department: '', post: '' })} />}
      <SearchableComboboxField id="staff-general-department" label="Department" value={filters.department}
        options={[{ value: '', label: 'All departments' }, ...departments.map(unit => ({ value: unit.name, label: unit.name }))]}
        onValueChange={department => change({ ...filters, department })} />
      <label className="field min-w-0">Search report
        <Input type="search" value={filters.query} onChange={event => change({ ...filters, query: event.currentTarget.value })} />
      </label>
      <fieldset className="grid min-w-0 gap-2 rounded-md border border-line px-3 pb-3">
        <legend className="px-1 text-sm font-semibold">Post</legend>
        <SearchableComboboxField id="staff-general-post-rule" label="Post rule" value={filters.postRule}
          options={identityRules} onValueChange={value => change({ ...filters, postRule: value || 'eq' })} />
        <SearchableComboboxField id="staff-general-post" label="Post" value={filters.post}
          options={postOptions} onValueChange={post => change({ ...filters, post })} />
      </fieldset>
      <fieldset className="grid min-w-0 gap-2 rounded-md border border-line px-3 pb-3">
        <legend className="px-1 text-sm font-semibold">Race</legend>
        <SearchableComboboxField id="staff-general-race-rule" label="Race rule" value={filters.raceRule}
          options={identityRules} onValueChange={value => change({ ...filters, raceRule: value || 'eq' })} />
        <SearchableComboboxField id="staff-general-race" label="Race" value={filters.race}
          options={raceOptions} onValueChange={race => change({ ...filters, race })} />
      </fieldset>
      <fieldset className="grid min-w-0 gap-2 rounded-md border border-line px-3 pb-3">
        <legend className="px-1 text-sm font-semibold">Age</legend>
        <SearchableComboboxField id="staff-general-age-rule" label="Age rule" value={filters.ageRule}
          options={ageRules} onValueChange={value => change({ ...filters, ageRule: value || 'eq' })} />
        <label className="field min-w-0">Age in years
          <Input type="number" min={0} step={1} value={filters.age} onChange={event => change({ ...filters, age: event.currentTarget.value })} />
        </label>
        <DatePicker label="Age as of" value={filters.ageDate} onValueChange={ageDate => change({ ...filters, ageDate })} />
      </fieldset>
      {error && <p role="alert" className="text-sm text-danger sm:col-span-full">{error}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-full">
        <Button type="submit">Preview</Button>
        <Button type="button" variant="outline" onClick={() => change(defaultFilters)}>Clear filters</Button>
      </div>
    </form>
    {preview && <section className="panel mt-4 min-w-0" aria-label={`${title} preview`}>
      <OrganizationReportHeader report={report} />
      <OrganizationReportTable label={`${title} table`} table={{ columns: headings, rows: paging.items }} />
      <Pagination {...paging} />
    </section>}
  </>;
}
