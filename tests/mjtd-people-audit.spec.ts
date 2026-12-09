import { expect, test, type Page } from '@playwright/test';
import writeWorkbook from 'write-excel-file/node';
import { createPasswordCredential, DEFAULT_ADMIN_PASSWORD, DEFAULT_ADMIN_USERNAME } from '../src/accessControl';
import { initialEmployees } from '../src/data';
import { medicalReviewCandidates } from '../src/medicalReview';
import { payrollDepartmentOrder } from '../src/payrollDepartmentOrder';

const workspaceKey = 'people-hr-dashboard-v1';
const sessionKey = 'people-hr-demo-session';
const staffPath = '/#/employees/profile/EMP-0248';

async function signIn(page: Page, username: string, password: string) {
  await expect(page.getByRole('heading', { name: 'Sign in to People HR' })).toBeVisible();
  await page.getByLabel('Username', { exact: true }).fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sign in to People HR' })).toHaveCount(0);
}

function profileDraftActions(page: Page) {
  return page.getByRole('group', { name: 'Profile draft actions', exact: true });
}

function savedProfileRequestKinds(page: Page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)!).employeeProfileChanges
    .filter((request: { employeeId: string }) => request.employeeId === 'EMP-0248')
    .map((request: { change: { kind: string } }) => request.change.kind), workspaceKey);
}

test('profile change samples show dated pending rows and seed once without replacing saved requests', async ({ page }) => {
  await page.goto('/#/employees/profile-changes');
  const table = page.getByRole('region', { name: 'Staff information requests', exact: true });
  const contact = table.getByRole('row', { name: /Mia Parker.*Contact information/ });
  const family = table.getByRole('row', { name: /Sophie Carter.*Family information/ });
  await expect(contact).toContainText('18 Nov 2026');
  await expect(family).toContainText('17 Nov 2026');
  await expect(table.getByRole('cell', { name: /^[-–—]$/ })).toHaveCount(0);
  await family.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Review staff information', exact: true })).toContainText('Lucy Carter');
  await page.keyboard.press('Escape');

  await page.evaluate(key => {
    const workspace = JSON.parse(localStorage.getItem(key)!);
    const [contact, family] = workspace.employeeProfileChanges;
    delete workspace.employeeProfileChangeSamplesVersion;
    workspace.employeeProfileChanges = [{ ...contact, id: 'saved-profile-contact' }, { ...family, id: 'missing-date', submittedAt: '' }];
    localStorage.setItem(key, JSON.stringify(workspace));
  }, workspaceKey);
  await page.reload();
  await expect(contact).toHaveCount(1);
  await expect(family).toHaveCount(1);
  const savedIds = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).employeeProfileChanges
    .map((request: { id: string }) => request.id), workspaceKey);
  expect(await savedIds()).toEqual(['saved-profile-contact', 'demo-profile-family']);
  await page.evaluate(key => {
    const workspace = JSON.parse(localStorage.getItem(key)!);
    workspace.employeeProfileChanges = workspace.employeeProfileChanges.filter((request: { id: string }) => request.id !== 'demo-profile-family');
    localStorage.setItem(key, JSON.stringify(workspace));
  }, workspaceKey);
  await page.reload();
  await expect(contact).toBeVisible();
  await expect(family).toHaveCount(0);
  expect(await savedIds()).toEqual(['saved-profile-contact']);
});

test('items 3 and 4 keep monthly salary in payroll department order and show Operations Class A, Class B and Total', async ({ page }) => {
  await page.goto('/#/organization/monthly');
  await page.getByRole('button', { name: /Select October 2026/ }).click();
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const salary = page.getByRole('region', { name: 'Total Salary by department table' });
  const departments = await salary.locator('tbody tr td:nth-child(2)').allTextContents();
  expect(departments.slice(0, payrollDepartmentOrder.length)).toEqual([...payrollDepartmentOrder]);
  await expect(salary.getByRole('row', { name: /HR Team/ })).not.toHaveText(/^\s*2\s*HR Team\s*0\s*0/);
  const operations = page.getByRole('region', { name: 'Operations manpower table' });
  await expect(operations.getByRole('columnheader')).toHaveText(['Department', 'Class A', 'Class B', 'Total']);
  await expect(operations.locator('tbody tr')).toHaveCount(1);
});

test('items 5–7 give linked staff protected identity fields and stage contact and family edits until HR approval', async ({ page }) => {
  const credential = await createPasswordCredential('People-Audit-2026');
  await page.goto(staffPath);
  await expect(page.getByRole('heading', { name: 'Alex Morgan', exact: true })).toBeVisible();
  await page.evaluate(({ credential, workspaceKey, sessionKey }) => {
    const data = JSON.parse(localStorage.getItem(workspaceKey)!);
    data.userAccountOverrides['EMP-0248'] = { credential };
    localStorage.setItem(workspaceKey, JSON.stringify(data));
    sessionStorage.setItem(sessionKey, '');
  }, { credential, workspaceKey, sessionKey });
  await page.reload();
  await signIn(page, 'emp-0248', 'People-Audit-2026');
  await page.goto(staffPath);
  await expect(page.getByText('Joining date', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit personal details', exact: true })).toHaveCount(0);

  const contacts = page.getByRole('region', { name: 'Contact information', exact: true });
  const personal = page.getByRole('tab', { name: 'Personal details', exact: true });
  const family = page.getByRole('tab', { name: 'Family Information', exact: true });
  const address = contacts.getByRole('textbox', { name: 'Contact address', exact: true });
  const originalAddress = await address.inputValue();
  const addFamily = async (name: string) => {
    await family.click();
    await page.getByRole('button', { name: 'Add family member', exact: true }).click();
    const form = page.getByRole('dialog', { name: 'Add family member', exact: true });
    await form.getByRole('textbox', { name: 'Full name', exact: true }).fill(name);
    await form.getByRole('textbox', { name: 'Relationship', exact: true }).fill('Sibling');
    await form.getByRole('button', { name: 'Add to draft', exact: true }).click();
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  };
  await address.fill('Draft address to discard');
  await addFamily('Draft family member to discard');
  expect(await savedProfileRequestKinds(page)).toEqual([]);
  await profileDraftActions(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByText('Draft family member to discard', { exact: true })).toHaveCount(0);
  await personal.click();
  await expect(address).toHaveValue(originalAddress);

  await contacts.getByRole('textbox', { name: 'Phone number', exact: true }).fill('555-5026');
  await address.fill('24 Preview Lane');
  await contacts.getByRole('textbox', { name: 'Emergency contact number', exact: true }).fill('555-5027');
  await expect(contacts.getByLabel(/NRC|Joining date|Date of birth/)).toHaveCount(0);
  await addFamily('Demo Family Member');
  expect(await savedProfileRequestKinds(page)).toEqual([]);
  await personal.click();
  await expect(address).toHaveValue('24 Preview Lane');
  await profileDraftActions(page).getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect.poll(() => savedProfileRequestKinds(page)).toEqual(expect.arrayContaining(['contact', 'family']));
  await expect(contacts.getByText('Your request is awaiting HR review.')).toBeVisible();
  await expect(contacts.getByText('555-5026')).toHaveCount(0);

  await family.click();
  await expect(page.getByText('Demo Family Member', { exact: true })).toHaveCount(0);
  await page.goto('/#/employees/profile-changes');
  await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible();

  await page.evaluate(sessionKey => sessionStorage.setItem(sessionKey, ''), sessionKey);
  await page.reload();
  await signIn(page, DEFAULT_ADMIN_USERNAME, DEFAULT_ADMIN_PASSWORD);
  await page.getByRole('button', { name: /Open notifications/ }).click();
  await page.getByRole('button', { name: /Alex Morgan.*Contact information update/ }).click();
  const review = page.getByRole('dialog', { name: 'Review staff information', exact: true });
  await expect(review.getByText('555-5026', { exact: true })).toBeVisible();
  await review.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(review).toBeHidden();
  await page.getByRole('row', { name: /Alex Morgan.*Family information/ }).getByRole('button', { name: 'Review' }).click();
  await expect(review.getByText('Demo Family Member · Sibling', { exact: true })).toBeVisible();
  await review.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.goto(staffPath);
  await page.reload();
  await expect(contacts.getByRole('textbox', { name: 'Phone number', exact: true })).toHaveValue('555-5026');
  await expect(address).toHaveValue('24 Preview Lane');
  await page.getByRole('tab', { name: 'Family Information', exact: true }).click();
  await expect(page.getByText('Demo Family Member', { exact: true })).toBeVisible();
});

test('staff education and tax status changes persist as requests until HR reviews them', async ({ page }) => {
  test.setTimeout(60_000);
  const password = 'People-Education-Tax-2026';
  const credential = await createPasswordCredential(password);
  await page.goto(staffPath);
  await expect(page.getByRole('heading', { name: 'Alex Morgan', exact: true })).toBeVisible();
  await page.evaluate(({ credential, workspaceKey, sessionKey }) => {
    const data = JSON.parse(localStorage.getItem(workspaceKey)!);
    data.userAccountOverrides['EMP-0248'] = { credential };
    localStorage.setItem(workspaceKey, JSON.stringify(data));
    sessionStorage.setItem(sessionKey, '');
  }, { credential, workspaceKey, sessionKey });
  await page.reload();
  await signIn(page, 'emp-0248', password);

  await page.getByRole('tab', { name: 'Education', exact: true }).click();
  const education = page.getByRole('tabpanel', { name: 'Education', exact: true });
  const addEducation = page.getByRole('button', { name: 'Add education', exact: true });
  await addEducation.click();
  const educationForm = page.getByRole('dialog', { name: 'Add education', exact: true });
  await educationForm.getByLabel('School or university', { exact: false }).fill('Brookfield University');
  await educationForm.getByLabel('Location or division', { exact: true }).fill('Yangon');
  await educationForm.getByRole('textbox', { name: 'Degree level', exact: true }).fill('Bachelor');
  await educationForm.getByRole('combobox', { name: 'Show area of study options' }).click();
  await educationForm.getByRole('option', { name: 'Computer Science', exact: true }).click();
  await educationForm.getByRole('combobox', { name: 'Show country options' }).click();
  await educationForm.getByRole('option', { name: 'Myanmar', exact: true }).click();
  await educationForm.getByLabel('From date', { exact: true }).fill('2020-06-01');
  await educationForm.getByLabel('To date', { exact: true }).fill('2019-06-01');
  const submitEducation = educationForm.getByRole('button', { name: 'Add to draft', exact: true });
  await submitEducation.click();
  await expect(educationForm.getByRole('alert')).toContainText('end date on or after');
  await educationForm.getByLabel('To date', { exact: true }).fill('2024-03-30');
  await submitEducation.click();
  await expect(addEducation).toBeEnabled();
  await expect(education).toContainText('Brookfield University');

  const taxTab = page.getByRole('tab', { name: 'Tax Information (Myanmar)', exact: true });
  await taxTab.click();
  const tax = page.getByRole('region', { name: 'Tax status', exact: true });
  for (const label of ['Tax status', 'Tax for father', 'Tax for mother', 'Tax for spouse']) {
    await tax.getByRole('checkbox', { name: label, exact: true }).check();
  }
  await tax.getByRole('spinbutton', { name: 'Child count' }).fill('2');
  await tax.getByRole('spinbutton', { name: 'Employee life insurance (MMK)' }).fill('45000.25');
  await tax.getByRole('spinbutton', { name: 'Spouse life insurance (MMK)' }).fill('26500');
  expect(await savedProfileRequestKinds(page)).toEqual([]);
  await profileDraftActions(page).getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect.poll(() => savedProfileRequestKinds(page)).toEqual(expect.arrayContaining(['education', 'tax']));
  await expect(tax.getByText('Your request is awaiting HR review.')).toBeVisible();
  await expect(tax).not.toContainText('45,000.25');
  await page.getByRole('tab', { name: 'Education', exact: true }).click();
  await expect(addEducation).toBeDisabled();
  await expect(education).toContainText('awaiting HR review');
  await expect(education).not.toContainText('Brookfield University');

  await page.evaluate(key => sessionStorage.setItem(key, ''), sessionKey);
  await page.reload();
  await signIn(page, DEFAULT_ADMIN_USERNAME, DEFAULT_ADMIN_PASSWORD);
  await page.goto('/#/employees/profile-changes');
  const review = page.getByRole('dialog', { name: 'Review staff information', exact: true });
  await page.getByRole('row', { name: /Alex Morgan.*Education.*Pending/ }).getByRole('button', { name: 'Review' }).click();
  await expect(review).toContainText('Brookfield University · Bachelor · Computer Science · Yangon · Myanmar · From 1 Jun 2020 · To 30 Mar 2024');
  await review.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('row', { name: /Alex Morgan.*Tax status.*Pending/ }).getByRole('button', { name: 'Review' }).click();
  await expect(review.getByRole('row', { name: /Employee life insurance/ })).toContainText('45,000.25');
  await expect(review.getByRole('row', { name: /Tax for father/ })).toContainText('Yes');
  await review.getByRole('button', { name: 'Approve' }).click();

  await page.goto(staffPath);
  await page.reload();
  await page.getByRole('tab', { name: 'Education', exact: true }).click();
  await expect(education).toContainText('Brookfield University');
  await expect(education).toContainText('To 30 Mar 2024');
  await taxTab.click();
  await expect(tax.getByRole('spinbutton', { name: 'Employee life insurance (MMK)' })).toHaveValue('45000.25');
  await expect(tax.getByRole('spinbutton', { name: 'Spouse life insurance (MMK)' })).toHaveValue('26500');
});

test('item 12 shows the saved travel allowance in Job Information only with salary access', async ({ page }) => {
  const password = 'People-Audit-Travel-2026';
  const credential = await createPasswordCredential(password);
  await page.goto(staffPath);
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), workspaceKey);
  await page.evaluate(({ key, credential }) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    const employee = data.employees.find((staff: { id: string }) => staff.id === 'EMP-0248');
    employee.allowanceAssignments = [
      ...(employee.allowanceAssignments ?? []).filter((assignment: { typeId: string }) => assignment.typeId !== 'travel-allowance'),
      { typeId: 'travel-allowance', amount: 76543, startDate: '2026-11-01' },
    ];
    data.userAccountOverrides['EMP-0248'] = { credential,
      dataAccessPolicy: { showSalary: false, authorizedApprove: false, restrictedPayrollPositions: [] } };
    localStorage.setItem(key, JSON.stringify(data));
  }, { key: workspaceKey, credential });
  await page.reload();
  const job = page.getByRole('tab', { name: 'Job Information', exact: true });
  await job.click();
  const travel = page.getByRole('region', { name: 'Travel allowance', exact: true });
  await expect(travel.getByText('MMK 76,543', { exact: true })).toBeVisible();
  await expect(travel.getByText('1 November 2026', { exact: true })).toBeVisible();
  await travel.getByRole('button', { name: 'Manage allowances', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Tax Information (Myanmar)', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Edit allowance: Travel Allowance', exact: true })).toBeVisible();

  await page.evaluate(key => sessionStorage.setItem(key, ''), sessionKey);
  await page.reload();
  await signIn(page, 'emp-0248', password);
  await job.click();
  await expect(travel).toHaveCount(0);
  await expect(page.getByText('MMK 76,543', { exact: true })).toHaveCount(0);
});

test('item 15 excludes staff who completed March review from September and schedules eligible staff', async ({ page }) => {
  const employee = { ...initialEmployees[0], joined: '2026-03-01' };
  const completed = { id: 'march', employeeId: employee.id, checkup: 'Service medical checkup',
    appointment: '2026-03-31', status: 'Completed' as const };
  expect(medicalReviewCandidates([employee], [completed], '2026-09-30')).toEqual([]);
  expect(medicalReviewCandidates([employee], [], '2026-09-30')).toEqual([employee]);
  await page.goto('/#/employees/medical');
  await page.getByRole('button', { name: 'Schedule March or September review' }).click();
  const schedule = page.getByRole('dialog', { name: 'Medical review schedule' });
  await expect(schedule.getByRole('row', { name: /Olivia Tan/ })).toContainText('Admin Assistant');
  await schedule.getByRole('checkbox', { name: 'Select Olivia Tan', exact: true }).check();
  await schedule.getByRole('button', { name: 'Schedule selected' }).click();
  await expect(schedule).toBeHidden();
  await expect(page.getByRole('row', { name: /Olivia Tan.*Service medical checkup.*30 Sept? 2026/ })).toBeVisible();
});

test('items 16 and 18 record an asset return and raise the contract warning from seven days before expiry', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T02:30:00Z'));
  await page.goto('/#/employees/assets');
  await page.getByRole('textbox', { name: 'Search company assets' }).fill('MJTD-501');
  const assetRow = page.getByRole('row', { name: /MJTD-501/ });
  await assetRow.getByRole('button', { name: /View asset/ }).click();
  await page.getByRole('button', { name: 'Return asset', exact: true }).click();
  await page.getByRole('button', { name: 'Record return' }).click();
  await expect(assetRow.getByRole('cell', { name: 'Returned', exact: true })).toBeVisible();

  await page.goto('/#/employees/contracts');
  const alertWindow = page.getByRole('combobox', { name: 'Alert window', exact: true });
  await alertWindow.click();
  await page.getByRole('option', { name: 'Review now' }).click();
  const table = page.getByRole('table', { name: 'Contract alert records' });
  await expect(table.getByRole('cell', { name: 'Alert active', exact: false }).first()).toBeVisible();
  const firstDue = table.locator('tbody tr').first();
  const expiry = (await firstDue.getByRole('cell').nth(4).textContent())!;
  const alert = (await firstDue.getByRole('cell').nth(5).textContent())!;
  expect(Date.parse(expiry) - Date.parse(alert)).toBe(7 * 86_400_000);
});

test('item 17 previews and saves employee training hours from Excel', async ({ page }) => {
  const buffer = await writeWorkbook([
    ['Staff No', 'Course', 'Training Type', 'Status', 'Training Date', 'Training Hours'],
    ['EMP-0248', 'Payroll safety workshop', 'External', 'Completed', '19/11/2026', 3.5],
  ]).toBuffer();
  await page.goto('/#/employees/training');
  await page.getByRole('button', { name: 'Upload Excel' }).click();
  const dialog = page.getByRole('dialog', { name: 'Upload training records' });
  await dialog.getByLabel('Excel file', { exact: true }).setInputFiles({
    name: 'training-audit.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer,
  });
  await expect(dialog.getByRole('region', { name: 'Training Excel preview' }).getByText('3.5', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Import training records', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await page.getByRole('textbox', { name: 'Search training types' }).fill('Payroll safety workshop');
  await expect(page.getByRole('row', { name: /Alex Morgan.*Payroll safety workshop/ })).toContainText('3.5');
});

test('managed training types work in Excel import and training report filters', async ({ page }) => {
  await page.goto('/#/employees/code-setup/training-type');
  const catalog = page.getByRole('table', { name: 'Training Type catalog' });
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), workspaceKey);
  await page.evaluate(key => {
    const workspace = JSON.parse(localStorage.getItem(key)!);
    delete workspace.employeeCodeRecords['training-type'];
    localStorage.setItem(key, JSON.stringify(workspace));
  }, workspaceKey);
  await page.reload();
  await expect(catalog.getByRole('cell', { name: 'In Progress', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add training type', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add training type' });
  await add.getByRole('textbox', { name: 'Training Type code', exact: true }).fill('TRAIN-WKS');
  await add.getByRole('textbox', { name: 'Training Type description', exact: true }).fill('Workshop');
  await add.getByRole('button', { name: 'Save training type' }).click();
  await expect(catalog.getByRole('cell', { name: 'Workshop', exact: true })).toBeVisible();

  const buffer = await writeWorkbook([
    ['Staff No', 'Course', 'Training Type', 'Status', 'Training Date', 'Training Hours'],
    ['EMP-0248', 'Safety orientation', 'TRAIN-WKS', 'In Progress', '19/11/2026', 2],
  ]).toBuffer();
  await page.goto('/#/employees/training');
  await page.getByRole('button', { name: 'Upload Excel' }).click();
  const upload = page.getByRole('dialog', { name: 'Upload training records' });
  await upload.getByLabel('Excel file', { exact: true }).setInputFiles({
    name: 'training-type.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer,
  });
  const preview = upload.getByRole('region', { name: 'Training Excel preview' });
  await expect(preview.getByRole('cell', { name: 'Workshop', exact: true })).toBeVisible();
  await expect(preview.getByRole('cell', { name: 'In Progress', exact: true })).toBeVisible();
  await upload.getByRole('button', { name: 'Import training records', exact: true }).click();
  await expect(upload).toBeHidden();

  await page.goto('/#/employees/code-setup/training-type');
  await catalog.getByRole('button', { name: 'Edit training type: Workshop' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit training type' });
  await edit.getByRole('textbox', { name: 'Training Type description', exact: true }).fill('Safety Workshop');
  await edit.getByRole('button', { name: 'Save training type' }).click();
  await catalog.getByRole('button', { name: 'Remove training type: Safety Workshop' }).click();
  const remove = page.getByRole('dialog', { name: 'Remove training type' });
  await remove.getByRole('button', { name: 'Remove training type', exact: true }).click();
  await expect(remove.getByRole('alert')).toContainText('reassign this type');

  await page.goto('/#/employees/training-report/year');
  await page.getByRole('combobox', { name: 'Training type', exact: true }).fill('TRAIN-WKS');
  await page.getByRole('option', { name: /Safety Workshop.*TRAIN-WKS/ }).click();
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const results = page.getByRole('table', { name: 'Training Report By Year records' });
  await expect(results.getByRole('cell', { name: 'Safety Workshop', exact: true })).toBeVisible();
  await expect(results.getByRole('cell', { name: 'Safety orientation', exact: true })).toBeVisible();
  await expect(results.getByRole('cell', { name: 'Internal', exact: true })).toHaveCount(0);
});

test('employee demo tables show populated figures and dates while keeping saved staff edits', async ({ page }) => {
  await page.goto(staffPath);
  const nrc = page.getByRole('textbox', { name: 'နိုင်ငံသားစိစစ်ရေးကတ်ပြားအမှတ်', exact: true });
  await expect(nrc).toHaveValue('DEMO-ID-203');
  const experienceReport = '/#/employees/staff-report/work-experience';
  await page.goto(experienceReport);
  const experience = page.getByRole('region', { name: 'Working Experience Listing preview', exact: true });
  const preview = page.getByRole('form', { name: 'Working Experience Listing filters', exact: true });
  await preview.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(experience.getByText('1–5 of 10', { exact: true })).toBeVisible();
  const sample = experience.getByRole('row', { name: /Emma Collins/ });
  await expect(sample).toContainText('Riverstone Services');
  await expect(sample).toContainText('15 Jun 2021, 11:30');
  await expect(experience.getByRole('cell', { name: /^[-–—]$/ })).toHaveCount(0);
  await page.goto('/#/employees/training');
  const training = page.getByRole('table', { name: 'Training records', exact: true });
  await expect(training.getByRole('row', { name: /Alex Morgan.*Workplace induction/ })).toContainText('3');
  await expect(training.getByRole('cell', { name: /^[-–—]$/ })).toHaveCount(0);

  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    delete data.employeePresentationVersion;
    const alex = data.employees.find((staff: { id: string }) => staff.id === 'EMP-0248');
    alex.phone = '555-8787';
    alex.familyMembers = [];
    delete alex.nrcNumber;
    data.staffOperations.find((record: { id: string }) => record.id === 'work-experience:74').details.company = 'Saved onboarding employer';
    localStorage.setItem(key, JSON.stringify(data));
  }, workspaceKey);
  await page.goto(staffPath);
  await page.reload();
  const contacts = page.getByRole('region', { name: 'Contact information' });
  await expect(contacts.getByRole('textbox', { name: 'Phone number', exact: true })).toHaveValue('555-8787');
  await expect(nrc).toHaveValue('DEMO-ID-203');
  await page.getByRole('tab', { name: 'Family Information', exact: true }).click();
  await expect(page.getByText('No family information recorded', { exact: true })).toBeVisible();
  await page.goto(experienceReport);
  await preview.getByRole('searchbox', { name: 'Search report', exact: true }).fill('Saved onboarding employer');
  await preview.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(sample).toContainText('Saved onboarding employer');
});
