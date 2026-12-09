import { useId, useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { OrganizationReportHeader, OrganizationReportTable } from '../components/OrganizationReport';
import { EmptyState } from '../components/ui';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { employeeAssets, employeeEducationRecords, employeeOptionName, formatDate, isCalendarDate, money, type Employee } from '../data';
import { staffOperationDefinitions, type StaffOperationDefinition } from '../employeeStaffOperations';
import { getEmploymentStatus } from '../leavePolicy';
import { employeeProfilePath } from '../navigation';
import { companyForDepartment } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { currentMovementDate, type StaffMovement } from '../staffMovement';
import { useStore } from '../store';
import { sortByStaffNumber, staffNumberInRange, staffNumberRangeError } from '../lib/staff-order';
import { employeeCatalogChoices } from './EmployeeCatalogField';

const definitions = {
  personal: { title: 'Personal Information Listing', headings: ['Date of birth', 'Gender', 'Race', 'Religion', 'Marital status'] },
  property: { title: 'Property Listing', headings: ['Property type', 'Company asset', 'Asset tag', 'Issued date', 'Returned date', 'Status'] },
  birthdays: { title: 'Employee Birthday List', headings: ['Date of birth'] },
  'new-staff': { title: 'New Staff Listing', headings: ['Position', 'Grade', 'Joining date', 'Employment status'] },
  detail: { title: 'Staff Detail Information', headings: ['Position', 'Grade', 'Employee class', 'Employment status', 'Joining date',
    'Date of birth', 'Birthplace', 'NRC No.', 'Gender', 'Marital status', 'Race', 'Religion', 'Nationality', 'Work email', 'Phone', 'Contact address'] },
  'training-year': { title: 'Training Report By Year', headings: ['Year', 'Position', 'Course', 'Course Outline', 'Training type', 'Status', 'Training date', 'Training hours'] },
  'training-organization': { title: 'Training Report By Organization', headings: ['Position', 'Course', 'Course Outline', 'Training type', 'Status', 'Training date', 'Training hours'] },
} as const;

type ReportView = keyof typeof definitions;
type ReportCell = { display: string; csv: string } | string;
type ReportRow = { id: string; employee: Employee; cells: ReportCell[]; period?: string; trainingType?: string };
type ReportTable = OrganizationReportDocument['tables'][number];

const dateOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
const validDate = (value?: string) => value && isCalendarDate(value) ? value : '';
const dateCell = (value?: string): ReportCell => {
  const date = validDate(value);
  return { display: date ? formatDate(date, dateOptions) : 'Not recorded', csv: date };
};
const status = (employee: Employee) => employee.employmentEndedOn ? 'Terminated' : getEmploymentStatus(employee);
const monthOptions = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1).padStart(2, '0'),
  label: new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, index, 1))),
}));
const readCell = (cell: ReportCell) => typeof cell === 'string' ? cell : cell.display;
const csvCell = (cell: ReportCell) => typeof cell === 'string' ? cell : cell.csv;
const staffNumber = (employee: Pick<Employee, 'id' | 'staffNo'>) => employee.staffNo?.trim() || employee.id;

type ServiceAssignment = StaffMovement['after'];
type ServicePeriod = { assignment: ServiceAssignment; from: string; to: string };

function servicePeriods(employee: Employee, records: readonly StaffMovement[], showSalary: boolean, today: string) {
  const joined = validDate(employee.joined);
  const endDate = validDate(employee.employmentEndedOn);
  const ended = endDate >= joined && endDate <= today ? endDate : '';
  const current = { department: employee.department, role: employee.role, salary: employee.salary };
  // History is newest-first in the store. Keep write order inside each effective date.
  const history = records.filter(record => record.employeeId === employee.id && record.date >= joined && record.date <= (ended || today))
    .reverse().sort((left, right) => left.date.localeCompare(right.date));
  const assignments = new Map(history.map(record => [record.date, record.after]));
  const same = (left: ServiceAssignment, right: ServiceAssignment) => left.department === right.department && left.role === right.role
    && (!showSalary || left.salary === right.salary);
  let assignment = history[0]?.before ?? current;
  let from = joined;
  const periods: ServicePeriod[] = [];
  for (const [date, next] of assignments) {
    if (same(assignment, next)) continue;
    if (from && from < date) periods.push({ assignment, from, to: date });
    assignment = next;
    from = date;
  }
  periods.push({ assignment: current, from: same(assignment, current) ? from : '', to: ended });
  return periods;
}

function ServiceHistoryReport() {
  const { employees, staffMovements, organization, organizationGroups, settings, canViewStaffSalary } = useStore();
  const [selected, setSelected] = useState('');
  const [applied, setApplied] = useState('');
  const [error, setError] = useState('');
  const id = useId();
  const employee = employees.find(item => item.id === applied);
  const sampleMovement = staffMovements.find(record => record.id.startsWith('demo-movement-')
    && employees.some(person => person.id === record.employeeId));
  const sampleEmployee = employees.find(person => person.id === sampleMovement?.employeeId);
  const today = currentMovementDate();
  const title = 'Service History';
  const headings = ['Start date', 'End date', 'Department', 'Position', ...(canViewStaffSalary ? ['Basic pay (MMK)'] : [])];
  const displayDate = (value: string) => value ? formatDate(value, dateOptions) : '';
  const rows = employee ? servicePeriods(employee, staffMovements, canViewStaffSalary, today).map(({ assignment, from, to }) =>
    [displayDate(from) || 'Start date pending', displayDate(to) || 'Ongoing', assignment.department, assignment.role,
      ...(canViewStaffSalary ? [assignment.salary] : [])]) : [];
  const company = employee && companyForDepartment(organizationGroups, organization.find(item => item.name === employee.department));
  const report: OrganizationReportDocument | undefined = employee && {
    ...organizationReportBrand(company, settings), title, filename: `service-history-${employee.staffNo || employee.id}`,
    details: [['Staff no.', employee.staffNo || employee.id], ['Employee', employee.name], ['Report date', displayDate(today)]],
    tables: [{ columns: headings, rows }],
  };
  const paging = usePagination(rows, applied);

  function change(value: string) {
    setSelected(value);
    setApplied('');
    setError('');
  }

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!employees.some(item => item.id === selected)) return setError('Choose a staff member.');
    setError('');
    setApplied(selected);
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{title}</h1></div>
    <form className="panel toolbar flex-wrap items-end" aria-label="Service history filters" onSubmit={preview} noValidate>
      <SearchableComboboxField id={id} label="Staff no." value={selected} onValueChange={change} required
        options={sortByStaffNumber(employees).map(item => ({ value: item.id, label: `${item.name} · ${item.staffNo || item.id}` }))} className="w-full sm:max-w-xs" />
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Preview</Button>
        <Button type="button" variant="outline" onClick={() => change('')}>Clear filters</Button>
      </div>
      {error && <p role="alert" className="basis-full text-sm text-red-700">{error}</p>}
    </form>
    {sampleEmployee && <div className="mt-3"><DemoFilterHint onApply={() => change(sampleEmployee.id)}>
      {sampleEmployee.name} · {sampleEmployee.staffNo || sampleEmployee.id}
    </DemoFilterHint></div>}
    {report && <section className="panel mt-4" aria-label="Service history preview">
      <OrganizationReportHeader report={report} />
      <OrganizationReportTable label="Service history table" table={{ columns: headings,
        rows: paging.items.map(row => row.map(value => typeof value === 'number' ? money(value) : value)) }} />
      <Pagination {...paging} />
    </section>}
  </>;
}

type StaffDetailSource = Pick<ReturnType<typeof useStore>, 'staffMovements' | 'staffOperations' | 'trainingRecords'
  | 'employeeCodeRecords' | 'payrollAllowanceTypes' | 'canViewStaffSalary'>;

function staffDetailTables(employee: Employee, data: StaffDetailSource): ReportTable[] {
  const { staffMovements, staffOperations, trainingRecords, employeeCodeRecords, payrollAllowanceTypes, canViewStaffSalary } = data;
  const date = (value?: string) => {
    const normalized = validDate(value);
    return normalized ? formatDate(normalized, dateOptions) : '';
  };
  const serviceHistory = servicePeriods(employee, staffMovements, canViewStaffSalary, currentMovementDate()).map(({ assignment, from, to }) => [
    date(from) || 'Start date pending', date(to) || 'Ongoing', assignment.department, assignment.role,
    ...(canViewStaffSalary ? [assignment.salary] : []),
  ]);

  function operationTable(register: 'work-experience' | 'award' | 'disciplinary' | 'travel', title: string): ReportTable {
    const definition: StaffOperationDefinition = staffOperationDefinitions[register];
    const fields = definition.fields.filter(field => canViewStaffSalary || (field.name !== 'basicPay' && field.name !== 'amount'));
    return { title, columns: fields.map(field => field.label),
      rows: staffOperations.filter(record => record.employeeId === employee.id && record.register === register).map(record => fields.map(field => {
        const value = record.details[field.name];
        if (!value) return '';
        if (field.catalog) {
          const catalog = field.catalog === 'payroll-allowance' ? payrollAllowanceTypes : employeeCodeRecords[field.catalog];
          return catalog.find(item => item.id === value)?.name ?? 'Unavailable';
        }
        if (field.type === 'date') return date(value);
        if (field.type === 'number') return Number(value);
        return value;
      })),
    };
  }

  return [
    { title: 'Family information', columns: ['Name', 'Occupation', 'Relationship', 'Date of birth'],
      rows: (employee.familyMembers ?? []).map(member => [member.name,
        employeeCodeRecords.occupation.find(item => item.id === member.occupationId)?.name ?? '',
        member.relationship, date(member.dateOfBirth)]) },
    { title: 'Service history', columns: ['Start date', 'End date', 'Department', 'Position', ...(canViewStaffSalary ? ['Basic pay (MMK)'] : [])],
      rows: serviceHistory },
    operationTable('work-experience', 'Work experience'),
    { title: 'Education and qualifications', columns: ['Qualification', 'Degree', 'Field of study', 'Institution', 'Graduation year'],
      rows: employeeEducationRecords(employee).map(record => [record.qualification, record.degree ?? '', record.fieldOfStudy,
        record.institution, record.graduationYear]) },
    operationTable('award', 'Awards'),
    operationTable('disciplinary', 'Disciplinary records'),
    { title: 'Training', columns: ['Course', 'Training type', 'Status', 'Training date', 'Training hours'],
      rows: trainingRecords.filter(record => record.employeeId === employee.id).map(record => [record.course,
        record.trainingType, record.status, date(record.date), record.hours ?? '']) },
    operationTable('travel', 'Travel'),
  ];
}

function RegisterReport({ view }: { view: ReportView }) {
  const data = useStore();
  const { employees, departments, employeeCodeRecords, employeeRaces, employeeReligions, employeeClassTypes,
    trainingRecords, organization, organizationGroups, settings } = data;
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [period, setPeriod] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [staffId, setStaffId] = useState('');
  const [fromStaffId, setFromStaffId] = useState('');
  const [toStaffId, setToStaffId] = useState('');
  const [trainingType, setTrainingType] = useState('');
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');
  const { title, headings } = definitions[view];
  const isTraining = view === 'training-year' || view === 'training-organization';
  const isProperty = view === 'property';
  const employeesById = new Map(employees.map(employee => [employee.id, employee]));
  const staffOptions = view === 'detail' || isProperty ? sortByStaffNumber(employees.filter(employee => !department || employee.department === department))
    .map(employee => ({ value: employee.id, label: `${staffNumber(employee)} · ${employee.name}` })) : [];
  const fromStaff = employeesById.get(fromStaffId);
  const toStaff = employeesById.get(toStaffId);
  const fromStaffNo = fromStaff ? staffNumber(fromStaff) : '';
  const toStaffNo = toStaff ? staffNumber(toStaff) : '';
  const gradeName = (employee: Employee) => employeeCodeRecords.grade.find(item => item.id === employee.gradeCodeId)?.name ?? '';
  const contactAddress = (employee: Employee) => {
    const info = employee.staffInformation;
    const address = info?.address || info?.currentAddress || info?.permanentAddress;
    return typeof address === 'string' ? address : '';
  };

  function employeeCells(employee: Employee): ReportCell[] {
    switch (view) {
      case 'personal':
        return [dateCell(employee.dateOfBirth), employee.gender ?? '', employeeOptionName(employee.race ?? '', employeeRaces),
          employeeOptionName(employee.religion ?? '', employeeReligions), employee.maritalStatus ?? ''];
      case 'birthdays':
        return [dateCell(employee.dateOfBirth)];
      case 'new-staff':
        return [employee.role, gradeName(employee), dateCell(employee.joined), status(employee)];
      case 'detail':
        return [employee.role, gradeName(employee),
          employeeOptionName(employee.classType, employeeClassTypes), status(employee), dateCell(employee.joined),
          dateCell(employee.dateOfBirth), typeof employee.staffInformation?.birthplace === 'string' ? employee.staffInformation.birthplace : '',
          employee.nrcNumber ?? '', employee.gender ?? '', employee.maritalStatus ?? '',
          employeeOptionName(employee.race ?? '', employeeRaces), employeeOptionName(employee.religion ?? '', employeeReligions),
          employeeOptionName(employee.nationalityId ?? '', employeeCodeRecords.nationality), employee.email, employee.phone ?? '', contactAddress(employee)];
      default:
        return [];
    }
  }

  const rows: ReportRow[] = isTraining ? trainingRecords.flatMap(record => {
    const employee = employeesById.get(record.employeeId);
    if (!employee) return [];
    const year = validDate(record.date).slice(0, 4);
    const outline = employeeCodeRecords.course.find(course => course.id === record.courseId)?.courseOutline ?? '';
    return [{
      id: record.id, employee, period: year || 'unrecorded', trainingType: record.trainingType,
      cells: [...(view === 'training-year' ? [year || 'Not recorded'] : []), employee.role, record.course, outline,
        record.trainingType, record.status, dateCell(record.date), record.hours?.toString() ?? ''],
    }];
  }) : view === 'property' ? employees.flatMap(employee => employeeAssets(employee).map(record => ({
    id: `${employee.id}:${record.id}`, employee, cells: [
      employeeOptionName(record.propertyTypeId ?? '', employeeCodeRecords['property-type']), record.asset, record.assetTag,
      dateCell(record.issued), record.returned ? dateCell(record.returned) : { display: 'Still issued', csv: 'Still issued' },
      record.returned ? 'Returned' : 'Issued',
    ],
  }))) : employees.map(employee => ({
    id: employee.id, employee, cells: employeeCells(employee), period: validDate(employee.dateOfBirth).slice(5, 7),
  }));
  if (view === 'training-organization') rows.sort((a, b) => a.employee.department.localeCompare(b.employee.department)
    || a.employee.name.localeCompare(b.employee.name));
  if (view === 'training-year') rows.sort((a, b) => (Number(b.period) || 0) - (Number(a.period) || 0));
  if (view === 'new-staff') rows.sort((a, b) => b.employee.joined.localeCompare(a.employee.joined));
  if (view === 'birthdays') rows.sort((a, b) => (validDate(a.employee.dateOfBirth).slice(5) || '99')
    .localeCompare(validDate(b.employee.dateOfBirth).slice(5) || '99'));
  const years = [...new Set(rows.map(row => row.period).filter((item): item is string => Boolean(item)))];
  const yearOptions = years.map(value => ({ value, label: value === 'unrecorded' ? 'Not recorded' : value }));
  const commonValues = ({ employee }: ReportRow) => [staffNumber(employee), employee.name, employee.department];
  const search = query.trim().toLowerCase();
  const filtered = rows.filter(row => (!department || row.employee.department === department)
    && (!period || row.period === period)
    && (!staffId || row.employee.id === staffId)
    && (!isProperty || staffNumberInRange(staffNumber(row.employee), fromStaffNo, toStaffNo))
    && (!trainingType || row.trainingType === trainingType)
    && (!from || row.employee.joined >= from) && (!to || row.employee.joined <= to)
    && [row.employee.id, ...commonValues(row), ...row.cells.map(readCell), ...row.cells.map(csvCell)]
      .some(value => value.toLowerCase().includes(search)));
  const paging = usePagination(filtered, JSON.stringify([search, department, period, staffId, fromStaffId, toStaffId, trainingType, from, to]));
  const sampleTrainingYear = trainingRecords.find(record => record.id.startsWith('demo-training-') && validDate(record.date))?.date?.slice(0, 4);
  const sampleHire = rows.find(row => row.employee.id === 'EMP-0291' && validDate(row.employee.joined))?.employee;
  const sampleBirthday = rows.find(row => row.employee.id === 'EMP-0301' && validDate(row.employee.dateOfBirth));
  const sampleProperty = isProperty ? rows.find(row => row.employee.id === 'EMP-0248' && row.id.includes('demo-asset-')) : undefined;
  const selectedStaff = employeesById.get(staffId);
  const companyFor = (name?: string) => companyForDepartment(organizationGroups, organization.find(unit => unit.name === name));
  const propertyCompanies = isProperty ? new Set(filtered.map(row => companyFor(row.employee.department))) : null;
  const company = propertyCompanies?.size === 1 ? [...propertyCompanies][0] : companyFor(selectedStaff?.department ?? department);
  const staffDetails = view === 'detail' && selectedStaff && filtered.length ? staffDetailTables(selectedStaff, data) : [];
  const report: OrganizationReportDocument = {
    ...organizationReportBrand(company, settings), title, filename: `staff-${view}`,
    details: [
      ['Department', department || selectedStaff?.department || 'All departments'],
      ...(selectedStaff ? [['Staff No', selectedStaff.staffNo || selectedStaff.id] as const] : []),
      ...(fromStaffNo && toStaffNo ? [['From Staff No', fromStaffNo], ['To Staff No', toStaffNo]] as const : []),
      ...(from && to ? [['From Date', formatDate(from, dateOptions)], ['To Date', formatDate(to, dateOptions)]] as const : []),
      ...(period ? [['Period', (isTraining ? yearOptions : monthOptions).find(option => option.value === period)?.label ?? period] as const] : []),
      ...(trainingType ? [['Training type', trainingType] as const] : []),
    ],
    tables: [{ columns: ['Staff No', 'Staff Name', 'Department', ...headings],
      rows: filtered.map(row => [...commonValues(row), ...row.cells.map(csvCell)]) }, ...staffDetails],
  };

  function resetListFilters() {
    setQuery('');
    setDepartment('');
    setStaffId('');
    setFromStaffId('');
    setToStaffId('');
    setTrainingType('');
    setPeriod('');
    setFrom('');
    setTo('');
    setError('');
    setPreview(false);
  }

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const rangeError = isProperty ? staffNumberRangeError(fromStaffNo, toStaffNo, true) : null;
    if (rangeError) return setError(rangeError);
    if ((from || to) && (!isCalendarDate(from) || !isCalendarDate(to) || from > to)) {
      return setError('Choose a valid joining date range.');
    }
    setError('');
    setPreview(true);
    paging.setPage(1);
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{title}</h1></div>
    <section className="panel" aria-label={title}>
      <form className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={`${title} filters`} onSubmit={run} noValidate>
        <div className="field min-w-0">
          <label htmlFor="staff-report-search">Search report</label>
          <div className="register-search">
            <Search size={16} aria-hidden="true" />
            <Input id="staff-report-search" type="search" className="input pl-9" placeholder="Search records…" value={query}
              onChange={event => { setQuery(event.target.value); setPreview(false); }} />
          </div>
        </div>
        <SearchableComboboxField id="staff-report-department" label="Department" value={department}
          onValueChange={value => { setDepartment(value); setStaffId(''); setFromStaffId(''); setToStaffId(''); setError(''); setPreview(false); }}
          placeholder="All departments" options={departments.map(item => ({ value: item, label: item }))} />
        {view === 'detail' && <SearchableComboboxField id="staff-report-employee" label="Staff No" value={staffId}
          onValueChange={value => { setStaffId(value); setPreview(false); }} placeholder="All staff" options={staffOptions} />}
        {isProperty && <>
          <SearchableComboboxField id="property-report-from-staff" label="From Staff No" required value={fromStaffId}
            options={staffOptions} onValueChange={value => { setFromStaffId(value); setError(''); setPreview(false); }} />
          <SearchableComboboxField id="property-report-to-staff" label="To Staff No" required value={toStaffId}
            options={staffOptions} onValueChange={value => { setToStaffId(value); setError(''); setPreview(false); }} />
        </>}
        {view === 'detail' && <p className="text-sm text-muted lg:self-end">Select a staff member to include their linked records.</p>}
        {view === 'birthdays' && <SearchableComboboxField id="staff-report-birthday-month" label="Birth month"
          value={period} onValueChange={value => { setPeriod(value); setPreview(false); }} placeholder="All months" options={monthOptions} />}
        {view === 'training-year' && <SearchableComboboxField id="staff-training-year" label="Training year"
          value={period} onValueChange={value => { setPeriod(value); setPreview(false); }} placeholder="All years" options={yearOptions} />}
        {isTraining && <SearchableComboboxField id="staff-training-type" label="Training type" value={trainingType}
          onValueChange={value => { setTrainingType(value); setPreview(false); }}
          options={[{ value: '', label: 'All training types' }, ...employeeCatalogChoices(employeeCodeRecords['training-type'], 'name')]} />}
        {view === 'new-staff' && <>
          <DatePicker label="From Date" value={from} onValueChange={value => { setFrom(value); setPreview(false); }} />
          <DatePicker label="To Date" value={to} min={from || undefined} onValueChange={value => { setTo(value); setPreview(false); }} />
        </>}
        {error && <p className="text-sm text-danger sm:col-span-full" role="alert">{error}</p>}
        <div className="flex flex-wrap gap-2 sm:col-span-full">
          <Button type="submit">Preview</Button>
          <Button type="button" variant="outline" onClick={resetListFilters}>Clear filters</Button>
        </div>
      </form>
      {view === 'training-year' && sampleTrainingYear && <div className="px-4 py-3">
        <DemoFilterHint onApply={() => { resetListFilters(); setPeriod(sampleTrainingYear); }}>{sampleTrainingYear} · Staff training</DemoFilterHint>
      </div>}
      {view === 'new-staff' && sampleHire && <div className="px-4 py-3">
        <DemoFilterHint onApply={() => { resetListFilters(); setFrom(sampleHire.joined); setTo(sampleHire.joined); }}>
          {formatDate(sampleHire.joined, dateOptions)} · {sampleHire.name}
        </DemoFilterHint>
      </div>}
      {view === 'birthdays' && sampleBirthday?.period && <div className="px-4 py-3">
        <DemoFilterHint onApply={() => { resetListFilters(); setPeriod(sampleBirthday.period ?? ''); }}>
          {monthOptions.find(option => option.value === sampleBirthday.period)?.label} · {sampleBirthday.employee.name}
        </DemoFilterHint>
      </div>}
      {sampleProperty && <div className="px-4 py-3">
        <DemoFilterHint onApply={() => {
          resetListFilters();
          setFromStaffId(sampleProperty.employee.id);
          setToStaffId(sampleProperty.employee.id);
        }}>{sampleProperty.employee.name} · {staffNumber(sampleProperty.employee)}</DemoFilterHint>
      </div>}
    </section>
    {preview && <section className="panel mt-4 min-w-0" aria-label={`${title} preview`}>
      <OrganizationReportHeader report={report} />
      <div role="region" aria-label={`${title} table`} tabIndex={0}
        className="table-wrap focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
        <table className="data-table" aria-label={`${title} records`}>
          <thead><tr>{report.tables[0].columns.map(label =>
            <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{paging.items.map(({ id, employee, cells }) => <tr key={id}>
            <td>{staffNumber(employee)}</td>
            <td><a className="rounded-sm font-semibold text-brand underline underline-offset-2"
              href={`#/${employeeProfilePath(employee.id)}`}>{employee.name}</a></td>
            <td>{employee.department}</td>
            {cells.map((cell, index) => <td key={headings[index]}>{readCell(cell) || 'Not recorded'}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      {!filtered.length && <EmptyState title="No matching records" description="Try another search or filter." />}
      <Pagination {...paging} />
      {staffDetails.map(table => <OrganizationReportTable key={table.title} table={{ ...table, rows: table.rows.map(row => row.map((cell, index) =>
        typeof cell === 'number' && table.columns[index]?.includes('(MMK)') ? money(cell) : cell)) }} />)}
    </section>}
  </>;
}

export function EmployeeRegisterReportPage({ view }: { view: string }) {
  if (view === 'service') return <ServiceHistoryReport />;
  if (!Object.prototype.hasOwnProperty.call(definitions, view)) return <EmptyState title="Staff report unavailable"
    description="Open a report from Employees." />;
  return <RegisterReport key={view} view={view as ReportView} />;
}
