import { employeeCodeCatalogs } from './employeeCodeSetup';

export type ManagementLink = { label: string; path: string; searchLabel?: string };
type ManagementSection = { title: string; links: ManagementLink[] };

const destination = (label: string, path: string, searchLabel?: string): ManagementLink => ({ label, path, searchLabel });

export const organizationDepartmentsPath = 'organization/departments';
export const employeeProfileChangesPath = 'employees/profile-changes';

export const organizationManagement: ManagementSection[] = [
  { title: 'Code Setup', links: [
    destination('Currency', 'organization/currencies'),
    destination('Exchange Rate Multi', 'organization/exchange-rates'),
  ] },
  { title: 'Organization Chart', links: [
    destination('Organization Chart Entry', 'organization'),
    destination('Departments', organizationDepartmentsPath),
    destination('Teams', 'organization/teams'), destination('Sections', 'organization/sections'),
  ] },
  { title: 'Year End Process', links: [destination('Year End', 'organization/year-end')] },
  { title: 'Organization Report', links: [
    destination('Organization Listing', 'organization/listing'), destination('Organization chart', 'organization/hierarchy'),
    destination('Monthly report', 'organization/monthly'),
  ] },
  { title: 'Staff Strength Report', links: [
    destination('By Organization', 'organization/strength/organization', 'Staff strength by organization'),
    destination('By Month Year', 'organization/strength/month', 'Staff strength by month and year'),
  ] },
];

export const staffMovementTypes = [
  { id: 'promotion', label: 'Promotion' },
  { id: 'salary-change', label: 'Salary Change' },
  { id: 'demotion', label: 'Demotion' },
  { id: 'designation-change', label: 'Designation Change' },
  { id: 'transfer', label: 'Transfer' },
  { id: 'termination', label: 'Termination/Resignation' },
] as const;

export const employeeManagement: ManagementSection[] = [
  { title: 'Code Setup', links: employeeCodeCatalogs.map(({ slug, name }) => destination(name, `employees/code-setup/${slug}`)) },
  { title: 'Staff Information', links: [
    destination('Staff basic info', 'employees', 'Staff Basic Information'),
    destination('Staff information updates', employeeProfileChangesPath),
  ] },
  { title: 'Staff Movement', links: staffMovementTypes.map(({ label, id }) => destination(label, `employees/movement/${id}`)) },
  { title: 'Staff Operation', links: [
    destination('Award', 'employees/award'), destination('Disciplinary', 'employees/disciplinary'),
    destination('Training', 'employees/training'), destination('Travel', 'employees/travel'),
    destination('Company assets', 'employees/assets'), destination('Activities', 'employees/activities'),
    destination('Staff Welfare', 'employees/staff-welfare'), destination('Medical checkups', 'employees/medical'),
    destination('Contract alerts', 'employees/contracts'),
  ] },
  { title: 'Staff Report', links: [
    destination('Personal Information Listing', 'employees/staff-report/personal'),
    destination('By General Rule', 'employees/reports', 'Employee reports by general rule'),
    destination('Award Listing', 'employees/staff-report/award'),
    destination('Disciplinary Listing', 'employees/staff-report/disciplinary'),
    destination('Working Experience Listing', 'employees/staff-report/work-experience'),
    destination('Service History', 'employees/staff-report/service'),
    destination('Staff Movement History', 'employees/movement-report'),
    destination('Property Listing', 'employees/staff-report/property'),
    destination('Employee Birthday List', 'employees/staff-report/birthdays'),
    destination('New Staff Listing', 'employees/staff-report/new-staff'),
    destination('Staff Travel', 'employees/staff-report/travel'),
    destination('Staff Detail Information', 'employees/staff-report/detail'),
    destination('Contract Alert Report', 'employees/staff-report/contract-alerts'),
  ] },
  { title: 'Staff Movement Report', links: [
    destination('Salary Change', 'employees/movement-report/salary-change', 'Salary Change Report'),
    destination('Transfer', 'employees/movement-report/transfer', 'Transfer Report'),
    destination('Demotion Staff', 'employees/movement-report/demotion'),
    destination('Staff Termination', 'employees/movement-report/termination'),
    destination('Staff Termination By Order No', 'employees/movement-report/termination-order'),
  ] },
  { title: 'Staff Promotion Report', links: [
    destination('By Staff No', 'employees/promotion-report/staff', 'Promotion Report By Staff No'),
    destination('By Order No', 'employees/promotion-report/order', 'Promotion Report By Order No'),
    destination('By Organization', 'employees/promotion-report/organization', 'Promotion Report By Organization'),
  ] },
  { title: 'Staff Training Report', links: [
    destination('By Year', 'employees/training-report/year', 'Training Report By Year'),
    destination('By Organization', 'employees/training-report/organization', 'Training Report By Organization'),
  ] },
];
