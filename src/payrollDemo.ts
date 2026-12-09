import { ATTENDANCE_REVIEWER_ID, type AttendanceRequest } from './attendanceRequests';
import {
  DEMO_DATE, employeeShiftForDate, isCalendarDate, type AttendanceHoliday, type AttendanceShift, type Employee,
  type EmployeeClassType, type LeaveRequest, type OvertimePlan, type OvertimeRequest, type OvertimeSetup,
} from './data';

export const payrollDemoCheckInId = 'AR-DEMO-SAI';
const payrollDemoClass: EmployeeClassType = { id: 'payroll-demo', name: 'Demo payroll', overtimeRate: 3000 };
export const legacyPayrollDemoIdentity = { name: 'Sai Yan Naing', email: 'sai.yan.naing@studio.demo' };
export const payrollDemoEmployee: Employee = {
  id: 'EMP-SAI-DEMO', name: 'Samuel Foster', role: 'Payroll Demo Associate', department: 'Admin Team',
  email: 'samuel.foster@studio.demo', joined: '2024-06-03', shift: 'Day', classType: payrollDemoClass.id,
  salary: 850000, allowance: 50000, deduction: 0, checkIn: '08:55', checkOut: '18:00', status: 'Present',
};

type PayrollDemoData = {
  employees: Employee[];
  employeeClassTypes: EmployeeClassType[];
  attendanceShifts: AttendanceShift[];
  attendanceHolidays: AttendanceHoliday[];
  attendanceRequests: AttendanceRequest[];
  leaves: LeaveRequest[];
  overtimeSetup: OvertimeSetup;
  overtimePlans: OvertimePlan[];
  overtime: OvertimeRequest[];
  saiPayrollDemoSeeded?: boolean;
};

const demoWeekStart = '2026-11-16';
const dayMinutes = 24 * 60;
const minutesOfDay = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const timeOfDay = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

function findDemoWorkdays(employee: Employee, data: PayrollDemoData) {
  const firstDate = isCalendarDate(employee.joined) && employee.joined > demoWeekStart ? employee.joined : demoWeekStart;
  const firstTimestamp = Date.parse(firstDate);
  const holidays = new Set(data.attendanceHolidays.map(holiday => holiday.date));
  const hasSnapshotCheckIn = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(employee.checkIn);
  let previous: { date: string; shift: AttendanceShift; lateCheckIn: number; overtimeStart: number } | undefined;

  for (let offset = 0; offset < 62; offset++) {
    const date = new Date(firstTimestamp + offset * 86_400_000).toISOString().slice(0, 10);
    if (holidays.has(date) || (date === DEMO_DATE && hasSnapshotCheckIn)) continue;
    const shift = data.attendanceShifts.find(item => item.id === employeeShiftForDate(employee, date, data.attendanceShifts));
    if (!shift) continue;
    const start = minutesOfDay(shift.startTime);
    const end = minutesOfDay(shift.endTime);
    const overtimeStart = end > start && end + 150 < dayMinutes ? end : start - 150;
    if (start + 40 >= dayMinutes || overtimeStart < 0) continue;
    if (data.attendanceRequests.some(record => record.employeeId === employee.id && record.date === date && record.status !== 'Rejected')
      || data.leaves.some(record => record.employeeId === employee.id && record.from <= date && record.to >= date && record.status !== 'Rejected')
      || data.overtimePlans.some(record => record.employeeId === employee.id && record.date === date && ['Pending', 'Approved'].includes(record.status))
      || data.overtime.some(record => record.employeeId === employee.id && record.date === date && ['Pending', 'Approved'].includes(record.status))) continue;

    if (previous?.date.slice(0, 7) === date.slice(0, 7)) return { attendance: previous, unpaidLeaveDate: date };
    previous = { date, shift, lateCheckIn: start + 40, overtimeStart };
  }
}

export function withSaiPayrollDemo<T extends PayrollDemoData>(data: T): T {
  if (data.saiPayrollDemoSeeded) return data;
  const matches = data.employees.filter(employee => employee.name.trim().toLowerCase().replace(/\s+/g, ' ') === legacyPayrollDemoIdentity.name.toLowerCase()
    || (employee.id === payrollDemoEmployee.id && employee.name === payrollDemoEmployee.name));
  if (matches.length > 1 || (!matches.length && data.employees.some(employee => employee.id === payrollDemoEmployee.id))) return data;

  const defaultShift = data.attendanceShifts.find(shift => shift.id === payrollDemoEmployee.shift) ?? data.attendanceShifts[0];
  const employee = matches[0] ?? { ...payrollDemoEmployee, shift: defaultShift?.id ?? '' };
  const workdays = findDemoWorkdays(employee, data);
  if (!workdays) return data;

  const { date, shift, lateCheckIn, overtimeStart } = workdays.attendance;
  const reason = 'Fictional payroll demonstration.';
  const overtimeType = data.overtimeSetup.types.find(type => type.enabled) ?? data.overtimeSetup.types[0];
  const overtimeTypeFields = overtimeType ? { overtimeTypeId: overtimeType.id, overtimeTypeName: overtimeType.name } : {};
  const plan: OvertimePlan = {
    id: 'OTP-DEMO-SAI', employeeId: employee.id, date, start: timeOfDay(overtimeStart), end: timeOfDay(overtimeStart + 150),
    hours: 2.5, approverId: ATTENDANCE_REVIEWER_ID, reason, status: 'Approved', ...overtimeTypeFields,
  };
  const checkIn: AttendanceRequest = {
    id: payrollDemoCheckInId, employeeId: employee.id, approverId: ATTENDANCE_REVIEWER_ID, action: 'Check-in', date,
    time: timeOfDay(lateCheckIn), shift: shift.id, location: 'Payroll demo', reason, status: 'Approved',
  };
  const leave: LeaveRequest = {
    id: 'LR-DEMO-SAI', employeeId: employee.id, type: 'Unpaid leave', leaveTypeId: 'unpaid-leave',
    from: workdays.unpaidLeaveDate, to: workdays.unpaidLeaveDate, days: 1, period: 'Full day', handover: 'Sarah Chen', reason, status: 'Approved',
  };
  const overtime: OvertimeRequest = {
    id: 'OT-DEMO-SAI', planId: plan.id, employeeId: employee.id, date, planned: plan.hours, actual: 2.5, reason, status: 'Approved', ...overtimeTypeFields,
  };
  const append = <Record extends { id: string }>(records: Record[], sample: Record) => records.some(record => record.id === sample.id) ? records : [...records, sample];
  return {
    ...data,
    saiPayrollDemoSeeded: true,
    employees: append(data.employees, employee),
    employeeClassTypes: matches.length ? data.employeeClassTypes : append(data.employeeClassTypes, payrollDemoClass),
    attendanceRequests: append(data.attendanceRequests, checkIn),
    leaves: append(data.leaves, leave),
    overtimePlans: append(data.overtimePlans, plan),
    overtime: append(data.overtime, overtime),
  };
}
