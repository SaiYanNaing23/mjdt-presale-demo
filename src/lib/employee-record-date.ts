const employeeRecordDate = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Yangon',
});
const employeeCatalogDate = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  hourCycle: 'h12', timeZone: 'Asia/Yangon',
});

export type EmployeeRecordDates = { createdAt?: string; updatedAt?: string };

export function readEmployeeRecordDate(value: unknown) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : undefined;
}

export function formatEmployeeRecordDate(value?: string, fallback = '—') {
  const recorded = readEmployeeRecordDate(value);
  return recorded ? employeeRecordDate.format(new Date(recorded)) : fallback;
}

export function formatEmployeeCatalogDate(value?: string) {
  const recorded = readEmployeeRecordDate(value);
  if (!recorded) return '—';

  const { day, month, year, hour, minute, second, dayPeriod } = Object.fromEntries(
    employeeCatalogDate.formatToParts(new Date(recorded)).map(({ type, value: part }) => [type, part]),
  );
  return `${day}/${month}/${year} ${hour}:${minute}:${second} ${dayPeriod.toUpperCase()}`;
}

export function stampEmployeeRecordDates(existing?: EmployeeRecordDates): EmployeeRecordDates {
  const now = new Date().toISOString();
  return existing ? { createdAt: readEmployeeRecordDate(existing.createdAt), updatedAt: now } : { createdAt: now };
}
