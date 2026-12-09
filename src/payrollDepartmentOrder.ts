export const payrollDepartmentOrder = [
  'Admin Team', 'HR Team', 'Housekeeping Team', 'Community Relation Dept', 'Locator Relation Team',
  'Sales and Marketing Team', 'Finance & Account Dept', 'Operations Department', 'Construction Team',
  'Maintenance Team', 'Environment Section', 'Power Section', 'Water Section',
  'Plantation & Security Section', 'Plantation Section', 'Security Section',
] as const;

const departmentKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();
const aliasByKey: Readonly<Record<string, string>> = {
  'operations dept': 'Operations Department',
  'operation dept': 'Operations Department',
  'operation department': 'Operations Department',
  'sales & marketing team': 'Sales and Marketing Team',
  'constructio team': 'Construction Team',
};
const departmentRanks = new Map<string, number>(payrollDepartmentOrder.map((name, index) => [name, index]));
const canonicalByKey = new Map(payrollDepartmentOrder.map(name => [departmentKey(name), name]));

export function payrollDepartmentName(name: string): string {
  const key = departmentKey(name);
  return canonicalByKey.get(key) ?? aliasByKey[key] ?? name;
}

export function comparePayrollDepartmentOrder(left: string, right: string) {
  const rank = (name: string) => departmentRanks.get(payrollDepartmentName(name)) ?? Number.MAX_SAFE_INTEGER;
  return rank(left) - rank(right) || left.localeCompare(right);
}

// In the demo, reporting units under Operations are stored as selectable departments.
export function isOperationsReportingUnit(name: string) {
  return ['Zone Maintenance & Security Section', ...payrollDepartmentOrder.slice(7)].includes(payrollDepartmentName(name));
}
