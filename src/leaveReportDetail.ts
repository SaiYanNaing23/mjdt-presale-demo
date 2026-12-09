import { formatDate, type Employee, type LeaveRequest, type LeaveTypePolicy } from './data';
import { getLeaveTypeSetup, leaveRequestMatchesType } from './leavePolicy';
import type { OrganizationReportDocument } from './organizationReportExport';

type LeaveDetailFilters = {
  from: string;
  to: string;
  leaveTypeId?: string;
};

const dateFormat = { day: '2-digit', month: '2-digit', year: 'numeric' } as const;
const staffOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const staffNumber = (employee: Employee) => employee.staffNo || employee.id;
const approvalCode: Record<LeaveRequest['status'], string> = { Approved: 'A', Rejected: 'R', Pending: 'P' };

export function buildLeaveDetailReport(report: 'daily-leave' | 'leave-by-staff', employees: readonly Employee[],
  leaves: readonly LeaveRequest[], leaveTypes: readonly LeaveTypePolicy[], filters: LeaveDetailFilters): OrganizationReportDocument['tables'][number] {
  const byStaff = report === 'leave-by-staff';
  const columns = ['Staff No', 'Staff Name', 'Department', 'Position', 'Leave Type', 'Is Approve', 'From Date', 'To Date',
    byStaff ? 'Total Day' : 'No Of Day', ...(byStaff ? ['Remark'] : [])];
  const { from, to, leaveTypeId } = filters;
  const included = new Map(employees.map(employee => [employee.id, employee]));
  const selectedType = leaveTypeId ? leaveTypes.find(type => type.id === leaveTypeId) : undefined;
  if (leaveTypeId && !selectedType) return { columns, rows: [] };
  const rows = leaves.flatMap(leave => {
    const employee = included.get(leave.employeeId);
    if (!employee || leave.from > to || leave.to < from || (selectedType && !leaveRequestMatchesType(leave, selectedType))) return [];
    const type = selectedType ?? leaveTypes.find(item => leaveRequestMatchesType(leave, item));
    const description = type ? getLeaveTypeSetup(type).description : leave.type;
    return [{ employee, leave, description }];
  }).sort((left, right) => staffOrder.compare(staffNumber(left.employee), staffNumber(right.employee))
    || left.leave.from.localeCompare(right.leave.from));

  return { columns, rows: rows.map(({ employee, leave, description }) => [
    staffNumber(employee), employee.name, employee.department, employee.role, description, approvalCode[leave.status],
    formatDate(leave.from, dateFormat), formatDate(leave.to, dateFormat), leave.days.toFixed(2), ...(byStaff ? [leave.note ?? ''] : []),
  ]) };
}
