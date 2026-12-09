import { allAttendanceDepartments, prepareAttendanceDayEnd } from './attendanceDayEnd';
import { getAttendanceRecords } from './attendanceRecords';
import type { AttendanceRule, AttendanceSetup, DriverAttendanceImport } from './attendanceSetup';
import { DEMO_DATE, employeeShiftForDate, findOvertimePlan, initialApproverGroups, initialLeaveEntitlements,
  initialLeaveTypes, initialOvertime, type ApproverGroup, type AttendanceHoliday, type AttendanceShift, type Employee,
  type LeaveRequest, type LeaveTypePolicy, type OvertimePlan, type OvertimeRequest } from './data';

export const demoAttendanceCreatedAt = '2026-10-01T08:45:00+06:30';
const createdAt = demoAttendanceCreatedAt;
const updatedAt = '2026-10-05T10:15:00+06:30';
export const demoDayEndDate = '2026-10-14';
export const demoAttendancePunchDate = new Date(Date.parse(DEMO_DATE) - 86_400_000).toISOString().slice(0, 10);

export const initialDemoAttendanceHolidays: AttendanceHoliday[] = [
  { id: 'sample-holiday-01', name: 'Thingyan Holiday', date: '2026-04-14', thingyan: true, createdAt, updatedAt },
  { id: 'sample-holiday-02', name: 'Full Moon Day of Thidingyut', date: '2026-10-26', createdAt, updatedAt },
  { id: 'sample-holiday-03', name: 'Year-End Office Closure', date: '2026-12-31', createdAt, updatedAt },
];

const demoRules: AttendanceRule[] = [
  {
    id: 'sample-rule-early', shiftId: 'Early', lateArrivalAfter: '07:10', earlyDepartureBefore: '15:55',
    halfDayAbsentAfter: '10:30', halfDayAbsentBefore: '12:00', fullDayAbsentAfter: '13:00', fullDayAbsentBefore: '09:00',
    createdAt, updatedAt,
  },
  {
    id: 'sample-rule-evening', shiftId: 'Evening', lateArrivalAfter: '14:10', earlyDepartureBefore: '21:55',
    halfDayAbsentAfter: '17:00', halfDayAbsentBefore: '18:30', fullDayAbsentAfter: '20:00', fullDayAbsentBefore: '16:00',
    createdAt, updatedAt,
  },
];

// This archive represents Liam Brooks's transport assignment before switching to Water Section operations.
const demoDriverImports: DriverAttendanceImport[] = [{
  id: 'sample-driver-october', filename: 'Sample driver attendance October.xlsx', createdAt: '2026-10-16T10:00:00+06:30',
  rows: [
    { employeeId: 'EMP-0301', date: '2026-10-13', checkIn: '06:57', checkOut: '16:05' },
    { employeeId: 'EMP-0301', date: '2026-10-14', checkIn: '06:54', checkOut: '15:30' },
    { employeeId: 'EMP-0301', date: '2026-10-15', checkIn: '06:56', checkOut: '16:03' },
  ],
}];

export function withDemoAttendanceSetup(setup: AttendanceSetup, employees: readonly Employee[], shifts: readonly AttendanceShift[]): AttendanceSetup {
  const staffIds = new Set(employees.map(person => person.id));
  const shiftIds = new Set(shifts.map(shift => shift.id));
  return {
    ...setup,
    rules: setup.rules.length ? setup.rules : demoRules.filter(rule => shiftIds.has(rule.shiftId)),
    driverImports: setup.driverImports.length ? setup.driverImports
      : demoDriverImports.filter(batch => batch.rows.every(row => staffIds.has(row.employeeId))),
  };
}

const demoFingerprintIds = new Map([
  ['EMP-0301', '00128'], ['EMP-0234', '00139'], ['EMP-0256', '00142'], ['EMP-0279', '00157'],
]);

export function withDemoAttendanceStaff(employees: Employee[]): Employee[] {
  const used = new Set(employees.flatMap(person => person.fingerprintId ? [person.fingerprintId.toLowerCase()] : []));
  return employees.map(person => {
    const fingerprintId = demoFingerprintIds.get(person.id);
    return fingerprintId && !person.fingerprintId && !used.has(fingerprintId)
      ? { ...person, fingerprintId, fingerprintAssignedAt: createdAt, fingerprintUpdatedAt: updatedAt }
      : person;
  });
}

export function demoAttendanceDayEndRecords(employees: readonly Employee[], shifts: readonly AttendanceShift[]) {
  const staff = employees.filter(person => ['EMP-0301', 'EMP-0268', 'EMP-0234'].includes(person.id));
  return prepareAttendanceDayEnd({ startDate: demoDayEndDate, endDate: demoDayEndDate }, allAttendanceDepartments, {
    employees: staff, shifts, attendance: getAttendanceRecords(staff, shifts), corrections: [], imports: demoDriverImports, leaves: [],
  }).map(record => {
    if (record.employeeId === 'EMP-0301') return { ...record, status: 'Approved' as const, note: 'Driver shift log confirmed.' };
    if (record.employeeId === 'EMP-0268') return { ...record, status: 'Approved' as const, note: 'Shift log confirmed.' };
    if (record.employeeId === 'EMP-0234') return { ...record, status: 'Returned' as const, note: 'Confirm the exit time on the shift log.' };
    return record;
  });
}

const sampleLeaveIds = new Set(['LR-0101', 'LR-0102', 'LR-0103', 'LR-0104', 'LR-0105', 'LR-0106', 'LR-0107', 'LR-0108']);
const sampleLeaveCertificate = {
  name: 'sample-leave-certificate.txt',
  base64: 'U0FNUExFIExFQVZFIENFUlRJRklDQVRFCgpGaWN0aW9uYWwgYXR0YWNobWVudCBmb3IgdGhlIFBlb3BsZSBIUiBkZW1vLgpMZWF2ZSBkYXRlOiAxOSBOb3ZlbWJlciAyMDI2Lgo=',
};

export function withDemoLeaveDetails(leaves: LeaveRequest[], employees: readonly Employee[]): LeaveRequest[] {
  const staff = new Map(employees.map(person => [person.id, person]));
  return leaves.map(leave => {
    if (!sampleLeaveIds.has(leave.id) || leave.createdAt) return leave;
    const fromDate = Date.parse(leave.from);
    if (!Number.isFinite(fromDate)) return leave;
    return {
      ...leave,
      shift: leave.shift ?? staff.get(leave.employeeId)?.shift,
      createdAt: new Date(fromDate - 5 * 86_400_000 + 3 * 3_600_000).toISOString(),
      updatedAt: leave.updatedAt ?? new Date(fromDate - 86_400_000 + 4 * 3_600_000).toISOString(),
      certificate: leave.certificate ?? (leave.id === 'LR-0104' ? sampleLeaveCertificate : undefined),
    };
  });
}

export function withDemoOvertimeDetails(overtime: OvertimeRequest[]): OvertimeRequest[] {
  return overtime.map(request => ['OT-0031', 'OT-0032', 'OT-0033'].includes(request.id) && !request.overtimeTypeName
    ? { ...request, overtimeTypeId: request.overtimeTypeId ?? 'T1', overtimeTypeName: 'Regular overtime',
      note: request.note ?? (request.status === 'Approved' ? 'Hours confirmed against the shift log.' : undefined) }
    : request);
}

type AttendanceTableWorkspace = {
  attendanceTableSamplesVersion?: 1;
  employees: Employee[];
  attendanceShifts: AttendanceShift[];
  leaves: LeaveRequest[];
  leaveTypes: LeaveTypePolicy[];
  attendanceSetup: AttendanceSetup;
  approverGroups: ApproverGroup[];
  overtime: OvertimeRequest[];
  overtimePlans: OvertimePlan[];
};

const overtimeWindows = new Map([
  ['OT-0031', { start: '17:00', end: '19:00', approverId: 'EMP-0102' }],
  ['OT-0032', { start: '22:00', end: '01:00', approverId: 'EMP-0102' }],
  ['OT-0033', { start: '18:00', end: '20:00', approverId: 'EMP-0102' }],
]);

export function withAttendanceTableSamples<T extends AttendanceTableWorkspace>(data: T): T {
  if (data.attendanceTableSamplesVersion === 1) return data;

  const people = new Map(data.employees.map(person => [person.id, person]));
  const currentLeaveTypes = new Map(initialLeaveTypes.map(type => [type.id, type]));
  const groups = data.approverGroups.map(group => group.createdAt || !initialApproverGroups.some(item => item.id === group.id)
    ? group : { ...group, createdAt });
  const demoDepartments = groups.filter(group => initialApproverGroups.some(item => item.id === group.id))
    .flatMap(group => group.departments);
  if (!groups.some(group => group.workflow === 'Overtime') && demoDepartments.length && people.has('EMP-0102')) {
    groups.push({ id: 'sample-overtime-review', code: 'OT-REVIEW', name: 'Overtime review', workflow: 'Overtime',
      departments: [...new Set(demoDepartments)], classType: '',
      approverIds: ['EMP-0102', 'EMP-0115'].filter(staffId => people.has(staffId)), createdAt });
  }

  const plans = [...data.overtimePlans];
  const requests = data.overtime.map(request => {
    const template = initialOvertime.find(item => item.id === request.id && item.employeeId === request.employeeId && item.date === request.date);
    const window = overtimeWindows.get(request.id);
    if (!template || !window || request.planId || !people.has(window.approverId) || !people.has(request.employeeId)) return request;
    const plan = findOvertimePlan(plans, request.employeeId, request.date) ?? {
      ...window, id: `sample-plan-${request.id}`, employeeId: request.employeeId, date: request.date,
      hours: request.planned, reason: request.reason, status: 'Approved' as const,
      overtimeTypeId: request.overtimeTypeId ?? 'T1', overtimeTypeName: request.overtimeTypeName ?? 'Regular overtime',
      note: 'Monthly overtime plan reviewed.',
    };
    if (!plans.some(item => item.id === plan.id)) plans.push(plan);
    return { ...request, planId: plan.id, start: plan.start, end: plan.end, overtimeTypeId: plan.overtimeTypeId,
      overtimeTypeName: plan.overtimeTypeName, source: request.source ?? 'attendance' as const };
  });

  return {
    ...data,
    attendanceTableSamplesVersion: 1,
    leaves: data.leaves.map(leave => {
      if (!sampleLeaveIds.has(leave.id)) return leave;
      const leaveDate = Date.parse(leave.from);
      if (!Number.isFinite(leaveDate)) return leave;
      const sampleUpdatedAt = new Date(leaveDate - 86_400_000 + 4 * 3_600_000).toISOString();
      if (leave.updatedAt && leave.updatedAt !== sampleUpdatedAt) return leave;
      const person = people.get(leave.employeeId);
      const scheduledShift = person && employeeShiftForDate(person, leave.from, data.attendanceShifts);
      return {
        ...leave,
        shift: leave.shift ?? (scheduledShift || person?.shift),
        certificate: leave.certificate ?? {
          name: `sample-leave-note-${leave.id.toLowerCase()}.txt`,
          base64: btoa(`Sample People HR leave attachment\nRequest ${leave.id}\nLeave period ${leave.from} to ${leave.to}\nFictional presale record.\n`),
        },
      };
    }),
    leaveTypes: data.leaveTypes.map(type => {
      const template = currentLeaveTypes.get(type.id);
      return template ? { ...type, createdAt: type.createdAt || template.createdAt || createdAt,
        updatedAt: type.updatedAt || template.updatedAt || updatedAt } : type;
    }),
    attendanceSetup: { ...data.attendanceSetup, leaveEntitlements: data.attendanceSetup.leaveEntitlements.map(record =>
      !record.updatedAt && initialLeaveEntitlements.some(sample => sample.id === record.id && sample.employeeId === record.employeeId
        && sample.startDate === record.startDate && sample.endDate === record.endDate) ? { ...record, updatedAt } : record) },
    approverGroups: groups,
    overtime: requests,
    overtimePlans: plans,
  };
}
