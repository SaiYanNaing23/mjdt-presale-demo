import {
  DEMO_ATTENDANCE_HISTORY_START, DEMO_DATE, employeeOptionName, employeeShiftForDate,
  initialAttendanceShifts, initialEmployees, type AttendanceShift, type Employee,
} from './data';
import { initialAttendanceRequests, type AttendanceRequest } from './attendanceRequests';
import type { AttendanceDayEndRecord } from './attendanceDayEnd';
import { attendanceDayKey, validAttendanceTime } from './attendanceSetup';
import { payrollDemoCheckInId } from './payrollDemo';

export type AttendanceRecord = {
  date: string;
  employeeId: string;
  employeeName: string;
  department: string;
  shift: string;
  shiftId?: string;
  checkIn: string;
  checkOut: string;
  status: Employee['status'] | 'Off';
  lateMinutes?: number;
};

export function displayAttendancePunch(time: string, status: AttendanceRecord['status']) {
  if (validAttendanceTime(time)) return time;
  if (status === 'Off') return 'Day off';
  if (status === 'On leave') return 'On leave';
  return 'No punch';
}

const attendanceStatusPriority: Record<AttendanceRecord['status'], number> = { Off: 0, Absent: 1, 'On leave': 2, Present: 3, Late: 4 };

export function attendanceStatusForDay(current: AttendanceRecord['status'] | undefined, next: AttendanceRecord['status']) {
  return current && attendanceStatusPriority[current] >= attendanceStatusPriority[next] ? current : next;
}

const recordedPunches = initialAttendanceRequests.filter(request => request.status === 'Approved' && request.date < DEMO_DATE);

function recordIdentity(employee: Employee, date: string) {
  return { date, employeeId: employee.id, employeeName: employee.name, department: employee.department };
}

function offsetTime(time: string, offsetMinutes: number) {
  const [hours, minutes] = time.split(':').map(Number);
  const totalMinutes = (hours * 60 + minutes + offsetMinutes + 1440) % 1440;
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, '0')}:${String(totalMinutes % 60).padStart(2, '0')}`;
}

function lateMinutes(checkIn: string, shiftStart: string | undefined) {
  const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (!shiftStart || !timePattern.test(shiftStart) || !timePattern.test(checkIn)) return undefined;
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  return Math.max(0, minutes(checkIn) - minutes(shiftStart));
}

function historicalRecord(employee: Employee, employeeIndex: number, date: string, dayIndex: number): AttendanceRecord {
  const shiftId = employeeShiftForDate(employee, date, initialAttendanceShifts);
  const shift = initialAttendanceShifts.find(item => item.id === shiftId);
  const row = {
    ...recordIdentity(employee, date),
    shift: shift?.name ?? 'Off',
    shiftId: shift?.id,
    checkIn: '—',
    checkOut: '—',
  };
  if (!shift) return { ...row, status: 'Off' };

  const punches = recordedPunches.filter(request => request.employeeId === employee.id && request.date === date);
  const pattern = (dayIndex * 7 + employeeIndex * 11) % 23;
  if (pattern === 0 && !punches.length) return { ...row, status: 'Absent' };

  const arrivalOffset = pattern < 4 ? pattern + 3 : -(pattern % 12);
  const checkIn = punches.find(request => request.action === 'Check-in')?.time ?? offsetTime(shift.startTime, arrivalOffset);
  return {
    ...row,
    checkIn,
    checkOut: punches.find(request => request.action === 'Check-out')?.time ?? offsetTime(shift.endTime, pattern % 11),
    status: checkIn > shift.startTime ? 'Late' : 'Present',
    lateMinutes: lateMinutes(checkIn, shift.startTime),
  };
}

// Generate the fictional history from the original roster and schedules so later edits leave it intact.
const historicalRecords = (() => {
  const records: AttendanceRecord[] = [];
  const day = new Date(`${DEMO_DATE}T00:00:00Z`);
  const start = new Date(`${DEMO_ATTENDANCE_HISTORY_START}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  for (let dayIndex = 0; day >= start; dayIndex++, day.setUTCDate(day.getUTCDate() - 1)) {
    const date = day.toISOString().slice(0, 10);
    for (const [employeeIndex, employee] of initialEmployees.entries()) {
      if (employee.joined <= date) records.push(historicalRecord(employee, employeeIndex, date, dayIndex));
    }
  }
  return records;
})();

export function getAttendanceRecords(
  employees: readonly Employee[], shifts: readonly AttendanceShift[], requests: readonly AttendanceRequest[] = [],
  dayEnd: readonly AttendanceDayEndRecord[] = [],
): AttendanceRecord[] {
  const snapshot = attendanceSnapshotEmployees(employees).map((employee): AttendanceRecord => {
    const shiftId = employeeShiftForDate(employee, DEMO_DATE, shifts);
    const shift = shifts.find(item => item.id === shiftId);
    const off = !shiftId && Boolean(employee.shift || employee.shiftSchedule);
    return {
      ...recordIdentity(employee, DEMO_DATE),
      shift: shiftId ? employeeOptionName(shiftId, shifts) : off ? 'Off' : 'Unassigned',
      shiftId: shift?.id,
      checkIn: employee.checkIn,
      checkOut: employee.checkOut,
      status: employee.status,
      lateMinutes: lateMinutes(employee.checkIn, shift?.startTime),
    };
  });
  let records = [...snapshot, ...historicalRecords];
  const demoCheckIn = requests.find(request => request.id === payrollDemoCheckInId && request.status === 'Approved');
  if (demoCheckIn) {
    const employee = employees.find(person => person.id === demoCheckIn.employeeId);
    const shift = shifts.find(item => item.id === demoCheckIn.shift);
    if (employee && shift) {
      const matchesDemoCheckIn = (record: AttendanceRecord) => record.employeeId === employee.id && record.date === demoCheckIn.date;
      const existing = records.find(matchesDemoCheckIn);
      const minutes = lateMinutes(demoCheckIn.time, shift.startTime);
      records = [...records.filter(record => !matchesDemoCheckIn(record)), {
        ...recordIdentity(employee, demoCheckIn.date), shift: shift.name, shiftId: shift.id, checkIn: demoCheckIn.time, checkOut: existing?.checkOut ?? '—',
        status: minutes ? 'Late' : 'Present', lateMinutes: minutes,
      }];
    }
  }

  const employeesById = new Map(employees.map(employee => [employee.id, employee]));
  const approved = dayEnd.filter(record => record.status === 'Approved' && employeesById.has(record.employeeId));
  if (!approved.length) return records;
  const published = new Map<string, AttendanceRecord[]>();
  for (const record of approved) {
    const employee = employeesById.get(record.employeeId)!;
    const day = attendanceDayKey(record);
    const entries = published.get(day) ?? [];
    entries.push({
      ...recordIdentity(employee, record.date), department: record.department, shift: record.shift, shiftId: record.shiftId,
      checkIn: record.checkIn || '—', checkOut: record.checkOut || '—', status: record.attendanceStatus, lateMinutes: record.lateMinutes,
    });
    published.set(day, entries);
  }
  const merged = records.flatMap(record => {
    const day = attendanceDayKey(record);
    const entries = published.get(day);
    published.delete(day);
    return entries ?? [record];
  });
  return [...merged, ...[...published.values()].flat()].sort((left, right) => right.date.localeCompare(left.date));
}

export function attendanceSnapshotEmployees(employees: readonly Employee[], dayEnd: readonly AttendanceDayEndRecord[] = []) {
  const changes = new Map<string, AttendanceDayEndRecord>();
  for (const record of dayEnd) {
    if (record.status !== 'Approved' || record.date !== DEMO_DATE) continue;
    const previous = changes.get(record.employeeId);
    if (!previous || attendanceStatusPriority[record.attendanceStatus] > attendanceStatusPriority[previous.attendanceStatus]) {
      changes.set(record.employeeId, record);
    }
  }
  return employees.filter(employee => !employee.joined || employee.joined <= DEMO_DATE).map(employee => {
    const record = changes.get(employee.id);
    return record ? { ...employee, checkIn: record.checkIn || '—', checkOut: record.checkOut || '—', status: record.attendanceStatus } : employee;
  });
}
