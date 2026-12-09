import { expect, test, type Locator, type Page } from '@playwright/test';
import type { AttendanceDayEndRecord } from '../src/attendanceDayEnd';
import { initialAttendanceShifts, initialEmployees, initialLeaveRules, type AttendanceShift } from '../src/data';
import { validateHalfDayLeave } from '../src/leavePolicy';

const requestedDate = '2026-12-03';
const priorDate = '2026-12-02';
const employee = initialEmployees.find(person => person.id === 'EMP-0248')!;
const morning = { from: requestedDate, period: 'Morning' } as const;
const afternoon = { from: requestedDate, period: 'Afternoon' } as const;
const fullDay = { from: requestedDate, period: 'Full day' } as const;
const atYangon = (time: string) => new Date(`${requestedDate}T${time}:00+06:30`);

function punches(checkIn: string, checkOut = '', changes: Partial<AttendanceDayEndRecord> = {}): AttendanceDayEndRecord {
  const record = {
    employeeId: employee.id, department: employee.department, date: requestedDate, shiftId: 'Day', shift: 'Day',
    checkIn, checkOut, hours: 0, status: 'Approved', attendanceStatus: 'Present', source: 'Recorded attendance', postedByDayEnd: true,
    ...changes,
  } as const;
  return { ...record, id: `${record.employeeId}:${record.date}:${record.shiftId}` };
}

test('morning half-day leave closes at exactly 09:00 Myanmar time', () => {
  expect(validateHalfDayLeave(morning, employee, initialLeaveRules, initialAttendanceShifts, atYangon('08:59'))).toBeNull();
  expect(validateHalfDayLeave(morning, employee, initialLeaveRules, initialAttendanceShifts, atYangon('09:00')))
    .toMatch(/before 09:00 Myanmar time/);
  expect(validateHalfDayLeave({ ...morning, from: priorDate }, employee, initialLeaveRules, initialAttendanceShifts, atYangon('08:59')))
    .toMatch(/before 09:00 Myanmar time/);
});

test('afternoon half-day leave requires an applicable check-in that has already happened', () => {
  const now = atYangon('13:00');
  const scenarios: AttendanceDayEndRecord[][] = [
    [],
    [punches('', '12:00')],
    [punches('08:57', '', { date: priorDate })],
    [punches('08:57', '', { employeeId: 'EMP-0115' })],
    [punches('08:57', '', { status: 'Pending' })],
    [punches('08:57', '', { source: 'Driver Excel' })],
    [punches('08:57', '', { source: 'Approved correction' })],
    [punches('13:01')],
  ];
  for (const records of scenarios) {
    expect(validateHalfDayLeave(afternoon, employee, initialLeaveRules, initialAttendanceShifts, now, records))
      .toMatch(/requires a fingerprint check-in/);
  }
  expect(validateHalfDayLeave(afternoon, employee, initialLeaveRules, initialAttendanceShifts,
    new Date(`${priorDate}T13:00:00+06:30`), [punches('08:57')])).toMatch(/requires a fingerprint check-in/);
  const twoShifts = [punches('', '08:20', { shiftId: 'Early', shift: 'Early' }), punches('08:57')];
  expect(validateHalfDayLeave(afternoon, employee, initialLeaveRules, initialAttendanceShifts, now, twoShifts)).toBeNull();
  expect(validateHalfDayLeave(afternoon, { ...employee, noFingerprint: true }, initialLeaveRules, initialAttendanceShifts, now, twoShifts))
    .toMatch(/requires a fingerprint check-in/);
});

test('recorded same-day exits through 10:00 require a full day and 24-hour shifts retain the next date', () => {
  const now = atYangon('12:00');
  const rules = { ...initialLeaveRules, enforceMorningCutoff: false };
  for (const checkOut of ['09:00', '09:59', '10:00']) {
    const records = [punches('08:50', checkOut)];
    expect(validateHalfDayLeave(morning, employee, rules, initialAttendanceShifts, now, records)).toMatch(/full.day.*10:00/i);
    expect(validateHalfDayLeave(afternoon, employee, rules, initialAttendanceShifts, now, records)).toMatch(/full.day.*10:00/i);
    expect(validateHalfDayLeave(fullDay, employee, rules, initialAttendanceShifts, now, records)).toBeNull();
  }
  expect(validateHalfDayLeave(afternoon, employee, rules, initialAttendanceShifts, now, [punches('08:50', '10:01')])).toBeNull();
  expect(validateHalfDayLeave(afternoon, employee, rules, initialAttendanceShifts, atYangon('09:29'), [punches('08:50', '09:30')]))
    .toBeNull();
  const allDayShift: AttendanceShift = { ...initialAttendanceShifts[0], id: '24h', name: '24 hours', startTime: '09:00', endTime: '09:00', fullDay: true };
  const allDayRecord = punches('09:00', '09:00', { shiftId: allDayShift.id, shift: allDayShift.name });
  expect(validateHalfDayLeave(afternoon, employee, rules, [...initialAttendanceShifts, allDayShift], now, [allDayRecord])).toBeNull();
});

async function savePunchFixture(page: Page, rows: AttendanceDayEndRecord[]) {
  await page.evaluate(records => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.attendanceDayEndRecords.push(...records);
    localStorage.setItem(key, JSON.stringify(data));
  }, rows);
  await page.reload();
}

async function choose(form: Locator, field: string, search: string, option: string | RegExp = search) {
  await form.getByRole('combobox', { name: field, exact: true }).fill(search);
  await form.getByRole('option', { name: option, exact: typeof option === 'string' }).click();
}

async function leaveForm(page: Page, name: string, date: string, period: string, reason: string) {
  await page.getByRole('button', { name: 'Request leave', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Request time off', exact: true });
  await choose(form, 'Employee', name, new RegExp(name));
  await choose(form, 'Handover person', 'Sarah Chen', /Sarah Chen/);
  await form.getByLabel('From date', { exact: true }).fill(date);
  await form.getByLabel('To date', { exact: true }).fill(date);
  await choose(form, 'Period', period, new RegExp(period, 'i'));
  await form.getByRole('textbox', { name: /^Reason/ }).fill(reason);
  return form;
}

test('leave request form uses published punches for the requested date and validates its full-day alternative', async ({ page }) => {
  await page.clock.setFixedTime(atYangon('13:00'));
  await page.goto('/#/leave');
  await expect(page.getByRole('table', { name: 'Leave Request Listing' })).toBeVisible();
  await savePunchFixture(page, [punches('08:50', '10:01'), punches('08:50', '10:00', { date: priorDate })]);

  const earlyReason = 'Early departure from the recorded morning shift';
  const early = await leaveForm(page, 'Alex Morgan', priorDate, 'Afternoon', earlyReason);
  await early.getByRole('button', { name: 'Save', exact: true }).click();
  const alert = page.getByRole('alertdialog', { name: 'Unable to save leave request', exact: true });
  await expect(alert).toContainText(/full.day.*10:00/i);
  await alert.getByRole('button', { name: 'OK', exact: true }).click();
  await choose(early, 'Period', 'Full day');
  await early.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: earlyReason }).getByRole('cell', { name: '1.00', exact: true })).toBeVisible();

  const afternoonReason = 'Afternoon half-day after a recorded check-in';
  const afternoonForm = await leaveForm(page, 'Alex Morgan', requestedDate, 'Afternoon', afternoonReason);
  await afternoonForm.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: afternoonReason }).getByRole('cell', { name: '0.50', exact: true })).toBeVisible();
});

test('leave approval rechecks recorded departure without applying the morning submission cutoff again', async ({ page }) => {
  await page.clock.setFixedTime(atYangon('08:59'));
  await page.goto('/#/leave');
  const earlyReason = 'Morning half-day with later early departure';
  const keptReason = 'Morning half-day submitted before cutoff';
  for (const [name, reason] of [['Alex Morgan', earlyReason], ['Daniel Lee', keptReason]]) {
    const form = await leaveForm(page, name, requestedDate, 'Morning', reason);
    await form.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('row').filter({ hasText: reason }).getByText('Pending', { exact: true })).toBeVisible();
  }

  await page.clock.setFixedTime(atYangon('13:00'));
  await savePunchFixture(page, [punches('08:50', '10:00')]);
  const early = page.getByRole('row').filter({ hasText: earlyReason });
  await early.getByRole('button', { name: /^Approve LR-/ }).click();
  const alert = page.getByRole('alertdialog', { name: 'Unable to review leave request', exact: true });
  await expect(alert).toContainText(/full.day.*10:00/i);
  await alert.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(early.getByText('Pending', { exact: true })).toBeVisible();

  const kept = page.getByRole('row').filter({ hasText: keptReason });
  await kept.getByRole('button', { name: /^Approve LR-/ }).click();
  await page.getByRole('button', { name: /^Approved\b/ }).click();
  await expect(kept.getByText('Approved', { exact: true })).toBeVisible();
});
