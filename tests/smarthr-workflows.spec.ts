import { expect, test, type Locator, type Page } from '@playwright/test';
import { calculatePerformanceScore, initialPerformanceData, restorePerformanceData, smartHrGradeForScore } from '../src/performance';

function applicantRow(page: Page) {
  return page.getByRole('main').getByRole('row', { name: /Avery Brooks.*CAN-0001|CAN-0001.*Avery Brooks/ });
}

async function recordInterview(page: Page, row: Locator, round: 'first' | 'second', score: string, date: string) {
  await row.getByRole('button', { name: `Score ${round} interview`, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Record interview outcome', exact: true });
  const interviewer = dialog.getByRole('combobox', { name: 'Interviewer', exact: true });
  await interviewer.click();
  await interviewer.fill('EMP-0102');
  await page.getByRole('option', { name: /Sarah Chen.*EMP-0102/ }).click();
  await dialog.getByRole('spinbutton', { name: 'Score (out of 100)', exact: true }).fill(score);
  await dialog.getByLabel('Assessment date', { exact: true }).fill(date);
  await dialog.getByRole('button', { name: 'Save outcome', exact: true }).click();
  await expect(dialog).toBeHidden();
}

test('SmartHR recruitment moves the same applicant through scoring, medical clearance, and onboarding', async ({ page }) => {
  const applicant = applicantRow(page);
  await page.goto('/#/recruitment/second-interviews');
  const navigation = page.getByRole('navigation', { name: 'Workspace modules' });
  await navigation.getByRole('button', { name: 'Recruitment', exact: true }).click();
  const stages = [
    'requisitions', 'candidates', 'first-interviews', 'second-interviews', 'medical-checks', 'onboard', 'reports',
  ];
  for (const stage of stages) await expect(navigation.locator(`a[href="#/recruitment/${stage}"]`)).toBeVisible();
  await expect(applicant.getByRole('button', { name: 'Score second interview', exact: true })).toHaveCount(0);

  await page.goto('/#/recruitment/first-interviews');
  await recordInterview(page, applicant, 'first', '88', '2026-11-18');
  await page.goto('/#/recruitment/second-interviews');
  await expect(applicant).toContainText('88 / 100');
  await recordInterview(page, applicant, 'second', '92', '2026-11-19');
  await page.reload();
  await expect(applicant).toContainText('92 / 100');
  await expect(applicant.getByRole('button', { name: 'Score second interview', exact: true })).toHaveCount(0);

  await page.goto('/#/recruitment/medical-checks');
  await applicant.getByRole('button', { name: 'Record medical result', exact: true }).click();
  const medical = page.getByRole('dialog', { name: 'Record medical result', exact: true });
  await medical.getByLabel('Assessment date', { exact: true }).fill('2026-11-20');
  await medical.getByRole('button', { name: 'Save outcome', exact: true }).click();
  await expect(medical).toBeHidden();

  await page.goto('/#/recruitment/onboard');
  await expect(page.getByRole('tab', { name: 'Employee resignations', exact: true })).toBeVisible();
  await applicant.getByRole('link', { name: 'Onboard as employee', exact: true }).click();
  const employee = page.getByRole('dialog', { name: 'Add employee', exact: true });
  await expect(employee.getByLabel('Full name', { exact: true })).toHaveValue('Avery Brooks');
  await expect(employee.getByLabel('Position', { exact: true })).toHaveValue('Office Support Assistant');
  await expect(employee.getByRole('spinbutton', { name: 'Basic salary (MMK)', exact: true })).toHaveValue('600000');
  await employee.getByRole('button', { name: 'Add employee', exact: true }).click();
  await expect(employee).toBeHidden();
  await expect(page.getByRole('table', { name: 'Employees', exact: true }).getByRole('row', { name: /Avery Brooks/ })).toHaveCount(1);

  await page.goto('/#/recruitment/onboard');
  await page.reload();
  await expect(applicant).toContainText('Hired');
  await expect(applicant.getByRole('link', { name: 'Onboard as employee', exact: true })).toHaveCount(0);
  await applicant.getByRole('link', { name: 'View employee', exact: true }).click();
  await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'Avery Brooks' })).toBeVisible();

  await page.goto('/#/recruitment/reports');
  await expect(page.getByRole('heading', { name: 'Interview pass funnel', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Interview status', exact: true }).click();
  await expect(applicant.getByRole('cell', { name: '88', exact: true })).toBeVisible();
  await expect(applicant.getByRole('cell', { name: '92', exact: true })).toBeVisible();
  await expect(applicant.getByRole('cell', { name: 'Hired', exact: true })).toBeVisible();
});

test('SmartHR performance restores the source score calculations and grade thresholds', () => {
  const stored = restorePerformanceData(JSON.parse(JSON.stringify(initialPerformanceData)));
  const annual = stored.appraisals.filter(appraisal => appraisal.scoringPolicy === 'smarthr');
  expect(annual.map(appraisal => calculatePerformanceScore(appraisal))).toEqual([
    { goal: 36.8, department: 37.33, hr: 19.29, total: 93.42, grade: 'A' },
    { goal: 32, department: 32.38, hr: 16.94, total: 81.32, grade: 'B' },
    { goal: 28, department: 27.43, hr: 15.29, total: 70.72, grade: 'B' },
  ]);
  expect([85, 84.99, 70, 69.99, 55, 54.99].map(smartHrGradeForScore)).toEqual(['A', 'B', 'B', 'C', 'C', 'D']);
});

test('SmartHR appraisal views carry the same employee through goals, officer and HR scores, and final recommendations', async ({ page }) => {
  await page.goto('/#/performance/goals');
  const navigation = page.getByRole('navigation', { name: 'Workspace modules' });
  await navigation.getByRole('button', { name: 'Performance Management', exact: true }).click();
  await expect(navigation.locator('a[href="#/performance"], a[href^="#/performance/"]')).toHaveText([
    'Scoring policies', 'Appraisal cycles', 'Appraisal groups', 'Appraisals', 'Goals & action plans', 'Officer appraisal',
    'HR appraisal', 'Final composite & increments', 'Performance reports',
  ]);
  const main = page.getByRole('main');
  const employee = main.getByRole('row', { name: /Alex Morgan.*EMP-0248|EMP-0248.*Alex Morgan/ });
  await expect(employee).toContainText('92%');

  await navigation.getByRole('link', { name: 'Officer appraisal', exact: true }).click();
  await expect(page).toHaveURL(/#\/performance\/officer-appraisal$/);
  await expect(employee).toContainText(/98\s*\/\s*105/);

  await navigation.getByRole('link', { name: 'HR appraisal', exact: true }).click();
  await expect(page).toHaveURL(/#\/performance\/hr-appraisal$/);
  await expect(employee).toContainText(/82\s*\/\s*85/);

  await navigation.getByRole('link', { name: 'Final composite & increments', exact: true }).click();
  await expect(page).toHaveURL(/#\/performance\/final-appraisal$/);
  await expect(employee).toContainText(/93\.4(?:2)?%/);
  await expect(employee).toContainText('15%');
  await expect(employee).toContainText(/2\.5\s*[x×]/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(employee).toContainText(/93\.4(?:2)?%/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await employee.getByRole('link', { name: 'Open appraisal for Alex Morgan' }).click();
  const formulas = main.getByRole('table', { name: 'Formula Reference' });
  const gradeA = formulas.getByRole('row', { name: /^A / });
  await expect(gradeA).toContainText('≥ 85%');
  await expect(gradeA).toContainText('Basic salary × 15%');
  await expect(gradeA).toContainText('Basic salary × 2.5');
  await expect(formulas.getByRole('row')).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
