import { employeeOptionName, type AttendanceShift, type Department, type Employee, type OrganizationUnitPath, type PayrollType } from './data';

export type OrganizationPosition = {
  name: string;
  employeeCount: number;
  employees: Employee[];
};

export type OrganizationSection = {
  name: string;
  employeeCount: number;
  positions: OrganizationPosition[];
};

export type OrganizationTeam = {
  name: string;
  employeeCount: number;
  sections: OrganizationSection[];
};

export type OrganizationDepartment = {
  name: string;
  employeeCount: number;
  teams: OrganizationTeam[];
};

export type OrganizationChartRow = {
  department: string;
  team: string;
  section: string;
  position: string;
  employeeId: string;
  employeeName: string;
  classType: Employee['classType'] | '';
  shift: Employee['shift'] | '';
  employee: Employee | null;
};

type SeedPlacement = { department: string; team: string; section: string };

// Fictional placements for the initial demo roster, not confirmed workbook data.
// The original department is part of the match so a transfer never invents a team.
const demoPlacements: Record<string, SeedPlacement> = {
  'EMP-0102': { department: 'HR Team', team: 'People Operations Team', section: 'HR Services Section' },
  'EMP-0248': { department: 'HR Team', team: 'People Operations Team', section: 'HR Services Section' },
  'EMP-0183': { department: 'Admin Team', team: 'Office Operations Team', section: 'Administration Section' },
  'EMP-0285': { department: 'Admin Team', team: 'Office Operations Team', section: 'Administration Section' },
  'EMP-0302': { department: 'Admin Team', team: 'Facilities Team', section: 'Housekeeping Section' },
  'EMP-0115': { department: 'Finance & Account Dept', team: 'Finance Operations Team', section: 'Accounts Section' },
  'EMP-0291': { department: 'Finance & Account Dept', team: 'Finance Operations Team', section: 'Accounts Section' },
  'EMP-0206': { department: 'Community Relation Dept', team: 'Community Engagement Team', section: 'Community Services Section' },
  'EMP-0221': { department: 'Locator Relation Team', team: 'Locator Services Team', section: 'Relations Section' },
  'EMP-0234': { department: 'Environment Section', team: 'Environmental Operations Team', section: 'Compliance Section' },
  'EMP-0256': { department: 'Power Section', team: 'Power Operations Team', section: 'Electrical Section' },
  'EMP-0268': { department: 'Water Section', team: 'Water Operations Team', section: 'Engineering Section' },
  'EMP-0301': { department: 'Water Section', team: 'Water Operations Team', section: 'Plant Operations Section' },
  'EMP-0279': { department: 'Zone Maintenance & Security Section', team: 'Site Services Team', section: 'Security Section' },
};

const compareNames = (left: string, right: string) => left.localeCompare(right, 'en', { numeric: true });
const departmentName = (employee: Employee) => employee.department.trim() ? employee.department : 'Unassigned department';
export const unassignedTeam = 'Unassigned team';
export const unassignedSection = 'Unassigned section';

function groups<T>(records: readonly T[], key: (record: T) => string): [string, T[]][] {
  const result = new Map<string, T[]>();
  for (const record of records) {
    const name = key(record);
    const members = result.get(name);
    if (members) members.push(record);
    else result.set(name, [record]);
  }
  return [...result.entries()].sort(([left], [right]) => compareNames(left, right));
}

export function employeeOrganizationPath(employee: Employee): OrganizationUnitPath {
  if (employee.organizationAssignment?.department === employee.department) return employee.organizationAssignment;
  const seed = Object.prototype.hasOwnProperty.call(demoPlacements, employee.id)
    ? demoPlacements[employee.id]
    : undefined;
  return seed?.department === employee.department ? seed : { department: employee.department };
}

export function organizationPlacement(employee: Employee) {
  const { team, section } = employeeOrganizationPath(employee);
  return {
    employee,
    team: team ?? unassignedTeam,
    section: section ?? unassignedSection,
    position: employee.role.trim() || 'Unassigned position',
  };
}

/** Preserve configured department order, then append any unmatched live departments. */
export function buildOrganizationChart(
  departments: readonly (string | Department)[],
  employees: readonly Employee[],
): OrganizationDepartment[] {
  // One placement per staff ID; the first record wins if duplicate IDs are supplied.
  const byId = new Map<string, Employee>();
  for (const employee of employees) {
    if (!byId.has(employee.id)) byId.set(employee.id, employee);
  }
  const roster = [...byId.values()];
  const records = new Map(departments.map(item => typeof item === 'string' ? [item, undefined] : [item.name, item]));
  const names = [...records.keys()].filter(name => name.trim());
  const configured = new Set(names);
  const unmatched = [...new Set(roster.map(departmentName))]
    .filter(name => !configured.has(name))
    .sort(compareNames);

  return [...names, ...unmatched].map(name => {
    const staff = roster.filter(employee => departmentName(employee) === name).map(organizationPlacement);
    const configuredTeams = records.get(name)?.teams ?? [];
    const teamsWithStaff = new Map(groups(staff, record => record.team));
    const teamNames = [...new Set([...configuredTeams.map(item => item.name), ...teamsWithStaff.keys()])].sort(compareNames);
    const teams = teamNames.map(teamName => {
      const teamStaff = teamsWithStaff.get(teamName) ?? [];
      const configuredSections = configuredTeams.find(item => item.name === teamName)?.sections ?? [];
      const sectionsWithStaff = new Map(groups(teamStaff, record => record.section));
      const sectionNames = [...new Set([...configuredSections.map(item => item.name), ...sectionsWithStaff.keys()])].sort(compareNames);
      return {
        name: teamName,
        employeeCount: teamStaff.length,
        sections: sectionNames.map(sectionName => {
          const sectionStaff = sectionsWithStaff.get(sectionName) ?? [];
          return {
            name: sectionName,
            employeeCount: sectionStaff.length,
            positions: groups(sectionStaff, record => record.position).map(([positionName, positionStaff]) => ({
              name: positionName,
              employeeCount: positionStaff.length,
              employees: positionStaff.map(record => record.employee).sort((left, right) =>
                compareNames(left.name, right.name) || compareNames(left.id, right.id)),
            })),
          };
        }),
      };
    });
    return { name, employeeCount: staff.length, teams };
  });
}

/** One row per employee, or one empty row for a department without staff. */
export function organizationChartRows(chart: readonly OrganizationDepartment[]): OrganizationChartRow[] {
  return chart.flatMap<OrganizationChartRow>(department => {
    if (!department.employeeCount) return [{
      department: department.name, team: '', section: '', position: '',
      employeeId: '', employeeName: '', classType: '', shift: '', employee: null,
    }];
    return department.teams.flatMap(team => team.sections.flatMap(section =>
      section.positions.flatMap(position => position.employees.map(employee => ({
        department: department.name,
        team: team.name,
        section: section.name,
        position: position.name,
        employeeId: employee.id,
        employeeName: employee.name,
        classType: employee.classType,
        shift: employee.shift,
        employee,
      })))));
  });
}

export function organizationChartReportTable(chart: readonly OrganizationDepartment[], classTypes: readonly PayrollType[], shifts: readonly AttendanceShift[]) {
  return {
    columns: ['Department', 'Team', 'Section', 'Position', 'Employee ID', 'Employee', 'Class', 'Shift'],
    rows: organizationChartRows(chart).map(row => [
      row.department, row.team, row.section, row.position,
      row.employeeId, row.employeeName, employeeOptionName(row.classType, classTypes), employeeOptionName(row.shift, shifts),
    ]),
  };
}

export function employeeClassCounts(employees: readonly Employee[], classTypes: readonly PayrollType[]) {
  const counts = new Map<string, number>();
  for (const employee of employees) {
    counts.set(employee.classType, (counts.get(employee.classType) ?? 0) + 1);
  }
  return classTypes.map(type => counts.get(type.id) ?? 0);
}
