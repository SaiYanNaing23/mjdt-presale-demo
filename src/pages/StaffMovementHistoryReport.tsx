import { useId, useState, type FormEvent } from 'react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { OrganizationReportHeader, OrganizationReportTable } from '../components/OrganizationReport';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { formatDate, money } from '../data';
import { compareStaffNumbers } from '../lib/staff-order';
import { companyForDepartment, groupIdsForDepartment, type OrganizationCompany } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { staffMovementTypes } from '../peopleManagement';
import { currentMovementDate, type StaffMovement } from '../staffMovement';
import { useStore } from '../store';

const movementTitles = Object.fromEntries(staffMovementTypes.map(({ id, label }) => [id, label]));
const dateText = (value: string) => formatDate(value, { day: 'numeric', month: 'short', year: 'numeric' });

type OrganizationOption = {
  value: string;
  label: string;
  departments: ReadonlySet<string>;
  company?: OrganizationCompany;
};

export function StaffMovementHistoryReport() {
  const { employees, organization, organizationGroups, settings, staffMovements, canViewStaffSalary } = useStore();
  const [selected, setSelected] = useState('');
  const [applied, setApplied] = useState('');
  const [error, setError] = useState('');
  const fieldId = useId();
  const title = 'Staff Movement History';

  const options: OrganizationOption[] = [
    ...organizationGroups.map(group => ({
      value: `group:${group.id}`,
      label: `${group.description} · ${group.kind === 'company' ? 'Company' : 'Branch'}`,
      departments: new Set(organization.filter(department => groupIdsForDepartment(organizationGroups, department)
        .includes(group.id)).map(department => department.name)),
      company: group.kind === 'company' ? group : companyForDepartment(organizationGroups, { parentId: group.id }),
    })),
    ...organization.map(department => ({
      value: `department:${department.name}`,
      label: department.name,
      departments: new Set([department.name]),
      company: companyForDepartment(organizationGroups, department),
    })),
  ];
  const scope = options.find(option => option.value === applied);
  const employeesById = new Map(employees.map(employee => [employee.id, employee]));
  const staffNo = (movement: StaffMovement) =>
    employeesById.get(movement.employeeId)?.staffNo?.trim() || movement.staffNo?.trim() || movement.employeeId;
  const rows = scope ? staffMovements.filter(({ before, after }) =>
    scope.departments.has(before.department) || scope.departments.has(after.department))
    .sort((left, right) => compareStaffNumbers(staffNo(left), staffNo(right))
      || compareStaffNumbers(left.order, right.order) || left.date.localeCompare(right.date))
    .map(movement => [
      staffNo(movement),
      employeesById.get(movement.employeeId)?.name ?? movement.employeeName ?? '',
      movement.order,
      movement.before.role,
      movement.after.role,
      movement.before.department,
      movement.after.department,
      ...(canViewStaffSalary ? [movement.before.salary, movement.after.salary] : []),
      movementTitles[movement.kind],
      dateText(movement.date),
    ]) : [];
  const columns = [
    'Staff No', 'Staff Name', 'Order No', 'Old Position', 'New Position', 'Old Department', 'New Department',
    ...(canViewStaffSalary ? ['Old Basic Pay', 'New Basic Pay'] : []), 'Title', 'Effective Date',
  ];
  const report: OrganizationReportDocument | undefined = scope && {
    ...organizationReportBrand(scope.company, settings),
    title,
    filename: 'staff-movement-history',
    details: [['Organization', scope.label], ['Report date', dateText(currentMovementDate())]],
    tables: [{ columns, rows }],
  };
  const pagination = usePagination(rows, applied);
  const sample = staffMovements.find(movement => movement.id.startsWith('demo-movement-')
    && options.some(option => option.value === `department:${movement.after.department}`));
  const sampleOrganization = sample && options.find(option => option.value === `department:${sample.after.department}`);

  function change(value: string) {
    setSelected(value);
    setApplied('');
    setError('');
  }

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!options.some(option => option.value === selected)) return setError('Choose an organization.');
    setError('');
    setApplied(selected);
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{title}</h1></div>
    <form className="panel toolbar flex-wrap items-end" aria-label="Staff Movement History filters" onSubmit={preview} noValidate>
      <SearchableComboboxField id={fieldId} label="Organization" required className="w-full sm:max-w-xs"
        value={selected} options={options} onValueChange={change} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Preview</Button>
        <Button type="button" variant="outline" onClick={() => change('')}>Clear filters</Button>
      </div>
      {error && <p role="alert" className="basis-full text-sm text-red-700">{error}</p>}
    </form>
    {sample && sampleOrganization && <div className="mt-3">
      <DemoFilterHint onApply={() => change(sampleOrganization.value)}>{sampleOrganization.label} · {sample.order}</DemoFilterHint>
    </div>}
    {report && <section className="panel mt-4" aria-label="Staff Movement History preview">
      <OrganizationReportHeader report={report} />
      <OrganizationReportTable label="Staff Movement History table" table={{ columns,
        rows: pagination.items.map(row => row.map(value => typeof value === 'number' ? money(value) : value)) }} />
      <Pagination {...pagination} />
    </section>}
  </>;
}
