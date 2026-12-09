import { expect, test } from '@playwright/test';
import { classifyAttendanceDayEndResult, dayEndResultCategories } from '../src/attendanceDayEndResults';
import type { AttendanceRule } from '../src/attendanceSetup';
import type { AttendanceShift } from '../src/data';

const day: AttendanceShift = { id: 'Day', name: 'Day', startTime: '09:00', endTime: '18:00', workingDays: ['Wednesday'] };
const rule: AttendanceRule = {
  id: 'day-rule', shiftId: day.id, createdAt: '2026-11-17',
  lateArrivalAfter: '09:10', earlyDepartureBefore: '17:50',
  halfDayAbsentAfter: '12:00', halfDayAbsentBefore: '14:00',
  fullDayAbsentAfter: '16:00', fullDayAbsentBefore: '10:00',
};

test('Day End presentation classification recognizes the eleven legacy categories from punches and rules', () => {
  const examples = [
    ['09:03', '18:00', 'Present', 'Normal Staff'], ['','', 'Absent', 'Absent Staff'], ['','', 'Off', 'Off Staff'],
    ['','', 'On leave', 'Leave Staff'], ['09:17', '18:00', 'Late', 'LateArrival'], ['09:00', '16:00', 'Present', 'Early Departure'],
    ['08:55', '18:05', 'Present', 'Early In/Late Out'], ['09:17', '16:00', 'Late', 'Late In/Early Out'],
    ['12:01', '16:00', 'Late', 'Half Day Absent'], ['16:01', '17:00', 'Late', 'Full Day Absent'],
    ['09:02', '', 'Present', 'Incomplete (Arrival/Departure is missing)'],
  ] as const;
  expect(examples.map(([checkIn, checkOut, status]) => classifyAttendanceDayEndResult({ checkIn, checkOut, status }, day, rule)))
    .toEqual(examples.map(([, , , expected]) => expected));
  expect(examples.map(([, , , expected]) => expected)).toEqual([...dayEndResultCategories]);
  const night = { ...day, startTime: '22:00', endTime: '06:00' };
  expect(classifyAttendanceDayEndResult({ checkIn: '21:50', checkOut: '06:03', status: 'Present' }, night)).toBe('Early In/Late Out');
  expect(classifyAttendanceDayEndResult({ checkIn: '09:00', checkOut: '18:00', status: 'Present' }, day,
    { ...rule, fullDayAbsentAfter: '00:00', halfDayAbsentAfter: '00:00' })).toBe('Normal Staff');
});

test('Day End result filter shows incomplete punches and scheduled off staff without changing published rows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/attendance/day-end');
  await page.getByRole('combobox', { name: 'Department', exact: true }).fill('HR Team');
  await page.getByRole('option', { name: 'HR Team', exact: true }).click();
  await page.getByRole('button', { name: 'Process Day End', exact: true }).click();
  const table = page.getByRole('table', { name: 'Attendance entries', exact: true });
  const category = page.getByRole('combobox', { name: 'Result category', exact: true });
  const records = () => page.evaluate(() => JSON.parse(localStorage.getItem('people-hr-dashboard-v1')!).attendanceDayEndRecords as { date: string }[]);
  await expect(table.getByRole('columnheader', { name: 'Result category', exact: true })).toBeVisible();
  const initial = await records();
  await category.fill('Incomplete');
  await page.getByRole('option', { name: /^Incomplete \(Arrival\/Departure is missing\) \([1-9]/ }).click();
  const alex = table.getByRole('row', { name: /Alex Morgan/ });
  await expect(page.getByRole('heading', { name: 'Incomplete (Arrival/Departure is missing)', exact: true })).toBeVisible();
  await expect(table.getByRole('columnheader')).toHaveText(['Staff No', 'Staff Name', 'Arrival Time', 'Departure Time']);
  await expect(alex.getByRole('cell', { name: 'No punch', exact: true })).toBeVisible();
  await alex.getByRole('button', { name: 'View attendance entry for Alex Morgan', exact: true }).click();
  const details = page.getByRole('dialog', { name: 'Attendance entry details' });
  await expect(details.getByText('Approved', { exact: true })).toBeVisible();
  await details.getByRole('button', { name: 'Close', exact: true }).last().click();
  expect(await records()).toEqual(initial);

  await page.getByLabel('From Date', { exact: true }).fill('2026-11-15');
  await page.getByLabel('To Date', { exact: true }).fill('2026-11-15');
  await page.getByRole('button', { name: 'Process Day End', exact: true }).click();
  await category.fill('Off Staff');
  await page.getByRole('option', { name: /^Off Staff \([1-9]/ }).click();
  await expect(page.getByRole('heading', { name: 'Off Staff', exact: true })).toBeVisible();
  await expect(table.getByRole('columnheader')).toHaveText(['Staff No', 'Staff Name']);
  await expect(alex.getByRole('cell')).toHaveText(['EMP-0248', 'Alex Morgan']);
  await expect(alex.getByRole('button')).toHaveCount(0);
  expect((await records()).some(record => record.date === '2026-11-15')).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('Day End leave category uses its legacy columns and the approved leave type', async ({ page }) => {
  await page.goto('/#/attendance/day-end');
  await page.waitForFunction(() => localStorage.getItem('people-hr-dashboard-v1'));
  await page.evaluate(() => {
    const key = 'people-hr-dashboard-v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.leaves.push({ id: 'demo-day-end-leave', employeeId: 'EMP-0248', type: 'Annual Leave', from: '2026-12-07', to: '2026-12-07',
      days: 1, period: 'Full day', handover: 'Sarah Chen', reason: 'Fictional appointment', status: 'Approved' });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await page.getByRole('combobox', { name: 'Department', exact: true }).fill('HR Team');
  await page.getByRole('option', { name: 'HR Team', exact: true }).click();
  await page.getByLabel('From Date', { exact: true }).fill('2026-12-07');
  await page.getByLabel('To Date', { exact: true }).fill('2026-12-07');
  await page.getByRole('button', { name: 'Process Day End', exact: true }).click();
  const category = page.getByRole('combobox', { name: 'Result category', exact: true });
  await category.fill('Leave Staff');
  await page.getByRole('option', { name: 'Leave Staff (1)', exact: true }).click();
  const table = page.getByRole('table', { name: 'Attendance entries', exact: true });
  await expect(table.getByRole('columnheader')).toHaveText(['Staff No', 'Staff Name', 'Leave Type']);
  await expect(table.getByRole('row', { name: /Alex Morgan/ }).getByRole('cell')).toHaveText(['EMP-0248', 'Alex Morgan', 'Annual Leave']);
  await category.fill('All categories');
  await page.getByRole('option', { name: /^All categories \(/ }).click();
  await expect(table.getByRole('columnheader', { name: 'Result category', exact: true })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Status', exact: true })).toBeVisible();
});
