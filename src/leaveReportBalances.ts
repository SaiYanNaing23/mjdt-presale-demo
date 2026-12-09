import type { Employee, LeaveRequest, LeaveTypePolicy } from './data';
import { getLeaveBalance, getLeaveTypeSetup, leaveDaysInRange, leaveRequestMatchesType } from './leavePolicy';
import type { OrganizationReportDocument } from './organizationReportExport';

const staffOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export function buildLeaveBalanceReport(
  report: 'leave-balance' | 'leave-summary',
  employees: readonly Employee[],
  leaves: readonly LeaveRequest[],
  leaveTypes: readonly LeaveTypePolicy[],
  { from, to, leaveTypeId }: { from: string; to: string; leaveTypeId?: string },
): OrganizationReportDocument['tables'][number] {
  const approvedByStaff = new Map<string, LeaveRequest[]>();
  for (const request of leaves) {
    if (request.status !== 'Approved' || request.from > to) continue;
    const staffLeaves = approvedByStaff.get(request.employeeId) ?? [];
    staffLeaves.push(request);
    approvedByStaff.set(request.employeeId, staffLeaves);
  }

  const year = Number(to.slice(0, 4));
  const staff = [...employees].sort((left, right) => staffOrder.compare(left.department, right.department)
    || staffOrder.compare(left.staffNo || left.id, right.staffNo || right.id));
  const selectedTypes = leaveTypeId ? leaveTypes.filter(type => type.id === leaveTypeId) : leaveTypes;

  function measure(employee: Employee, type: LeaveTypePolicy) {
    const staffLeaves = approvedByStaff.get(employee.id) ?? [];
    const balance = getLeaveBalance(employee, type, year, staffLeaves, to);
    const taken = staffLeaves.reduce((days, request) => leaveRequestMatchesType(request, type)
      ? days + leaveDaysInRange(request, from, to) : days, 0);
    const entitled = balance.allowance === null ? 'Unlimited' : balance.allowance + balance.carryoverUsed + balance.carryoverRemaining;
    return { entitled, taken, remaining: balance.available ?? 'Unlimited' };
  }

  if (report === 'leave-balance') {
    return {
      columns: ['Staff No', 'Staff Name', 'Department', 'Position', 'Leave Balance(Remaining Days)', 'Leave Taken Day'],
      rows: staff.flatMap(employee => selectedTypes.map(type => {
        const { remaining, taken } = measure(employee, type);
        return [employee.staffNo || employee.id, employee.name, employee.department, employee.role, remaining, taken];
      })),
    };
  }

  const reportsMultipleDepartments = new Set(staff.map(employee => employee.department)).size > 1;
  const typeColumns = selectedTypes.flatMap(type => {
    const { description } = getLeaveTypeSetup(type);
    return [`${description} · Entitled`, `${description} · Taken`, `${description} · Balance`];
  });
  return {
    columns: ['Staff No', 'Staff Name', ...(reportsMultipleDepartments ? ['Department'] : []), ...typeColumns],
    rows: selectedTypes.length ? staff.map(employee => [
      employee.staffNo || employee.id, employee.name, ...(reportsMultipleDepartments ? [employee.department] : []),
      ...selectedTypes.flatMap(type => {
        const { entitled, taken, remaining } = measure(employee, type);
        return [entitled, taken, remaining];
      }),
    ]) : [],
  };
}
