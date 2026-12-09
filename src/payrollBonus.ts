import { isCalendarDate, payrollGroupDateRange, type Employee } from './data';

export type PayrollBonusRecord = {
  id: string;
  employeeId: string;
  serviceMonth: string;
  department: string;
  staffNo: string;
  staffName: string;
  position: string;
  appointmentDate: string;
  serviceYear: number;
  basicPay: number;
  amount: number;
  createdAt: string;
};

export type PayrollBonusSetup = Record<string, boolean>;

export function isBonusMonth(value: string) {
  return /^\d{4}-\d{2}$/.test(value) && isCalendarDate(`${value}-01`);
}

export function restorePayrollBonusSetup(value: unknown): PayrollBonusSetup {
  return value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, boolean] => isBonusMonth(entry[0]) && typeof entry[1] === 'boolean'),
  ) : {};
}

export function buildPayrollBonusRecords(staff: readonly Employee[], serviceMonth: string, createdAt = new Date().toISOString()): PayrollBonusRecord[] {
  if (!isBonusMonth(serviceMonth)) return [];
  const { to } = payrollGroupDateRange({ period: serviceMonth });
  return staff.filter(employee => !employee.excludeFromPayroll && isCalendarDate(employee.joined) && employee.joined <= to
    && (!employee.employmentEndedOn || employee.employmentEndedOn > to) && Number.isFinite(employee.salary) && employee.salary >= 0)
    .map(employee => ({
      id: `${serviceMonth}/${employee.id}`,
      employeeId: employee.id, serviceMonth, department: employee.department, staffNo: employee.staffNo || employee.id,
      staffName: employee.name, position: employee.role, appointmentDate: employee.joined,
      serviceYear: Number(to.slice(0, 4)) - Number(employee.joined.slice(0, 4)) - Number(to.slice(5) < employee.joined.slice(5)),
      basicPay: Math.round(employee.salary), amount: Math.round(employee.salary), createdAt,
    }));
}

export function payrollProcessBonuses(
  staff: readonly Employee[], month: string, setup: PayrollBonusSetup, saved: readonly PayrollBonusRecord[],
) {
  if (setup[month] === false) return [];
  if (setup[month] === true) return buildPayrollBonusRecords(staff, month);
  return saved.filter(record => record.serviceMonth === month);
}

export function restorePayrollBonuses(saved: unknown): PayrollBonusRecord[] {
  if (!Array.isArray(saved)) return [];
  const restored = new Map<string, PayrollBonusRecord>();
  for (const item of saved) {
    if (!item || typeof item !== 'object') continue;
    const { employeeId, serviceMonth, department, staffNo, staffName, position, appointmentDate, serviceYear, basicPay, amount, createdAt } = item;
    if (typeof employeeId !== 'string' || !employeeId || typeof serviceMonth !== 'string'
      || !isBonusMonth(serviceMonth)
      || typeof department !== 'string' || typeof staffNo !== 'string' || typeof staffName !== 'string' || typeof position !== 'string'
      || !isCalendarDate(appointmentDate) || typeof serviceYear !== 'number' || !Number.isFinite(serviceYear) || serviceYear < 0
      || typeof basicPay !== 'number' || !Number.isFinite(basicPay) || basicPay < 0
      || typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0
      || typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) continue;
    const id = `${serviceMonth}/${employeeId}`;
    restored.set(id, { id, employeeId, serviceMonth, department, staffNo, staffName, position, appointmentDate, serviceYear, basicPay, amount, createdAt });
  }
  return [...restored.values()];
}
