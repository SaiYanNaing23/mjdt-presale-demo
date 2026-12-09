import { formatEmployeeCatalogDate, readEmployeeRecordDate } from './employee-record-date';

export function formatPayrollRecordDate(value: string | undefined, field: 'created' | 'updated') {
  if (readEmployeeRecordDate(value)) return formatEmployeeCatalogDate(value);
  return field === 'updated' ? 'Not updated' : 'Not recorded';
}
