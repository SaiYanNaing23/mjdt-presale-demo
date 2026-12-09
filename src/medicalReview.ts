import { isCalendarDate, type Employee, type MedicalCheckup } from './data';

export function medicalReviewCutoff(year: number, month: '03' | '09') {
  const date = `${year}-${month}-${month === '03' ? '31' : '30'}`;
  return isCalendarDate(date) ? date : '';
}

export function medicalReviewCandidates(employees: readonly Employee[], checkups: readonly MedicalCheckup[], cutoff: string) {
  if (!/^\d{4}-(03-31|09-30)$/.test(cutoff) || !isCalendarDate(cutoff)) return [];
  const reviewMonth = cutoff.slice(0, 7);
  const march = `${cutoff.slice(0, 4)}-03`;
  return employees.filter(employee => {
    if (!isCalendarDate(employee.joined) || employee.joined > cutoff
      || (employee.employmentEndedOn && employee.employmentEndedOn <= cutoff)) return false;
    const anniversary = new Date(`${employee.joined}T00:00:00Z`);
    anniversary.setUTCFullYear(anniversary.getUTCFullYear() + 1);
    if (anniversary.toISOString().slice(0, 10) <= cutoff) return false;
    return !checkups.some(checkup => checkup.employeeId === employee.id && checkup.appointment >= employee.joined
      && (checkup.appointment.startsWith(reviewMonth)
        || (reviewMonth.endsWith('-09') && checkup.appointment.startsWith(march) && checkup.status === 'Completed')));
  });
}
