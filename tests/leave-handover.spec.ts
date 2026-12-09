import { expect, test, type Locator, type Page } from '@playwright/test';
import { createPasswordCredential, DEFAULT_ADMIN_PASSWORD, DEFAULT_ADMIN_USERNAME } from '../src/accessControl';

const workspaceKey = 'people-hr-dashboard-v1';
const sessionKey = 'people-hr-demo-session';
const handoverPassword = 'Demo-Leave-Handover-2026';

async function choose(form: Locator, name: string, value: string) {
  await form.getByRole('combobox', { name, exact: true }).fill(value);
  await form.getByRole('option', { name: new RegExp(value, 'i') }).click();
}

async function signIn(page: Page, username: string, password: string) {
  await page.evaluate(key => sessionStorage.setItem(key, ''), sessionKey);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sign in to People HR' })).toBeVisible();
  await page.getByLabel('Username', { exact: true }).fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: /Open notifications/ })).toBeVisible();
}

test('only the assigned handover employee receives the leave notice and can add a remark', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date('2026-12-01T02:00:00Z'));
  await page.goto('/#/leave');
  const credential = await createPasswordCredential(handoverPassword);
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), workspaceKey);
  await page.evaluate(({ key, credential }) => {
    const workspace = JSON.parse(localStorage.getItem(key)!);
    for (const id of ['EMP-0102', 'EMP-0268']) {
      workspace.userAccountOverrides[id] = { ...workspace.userAccountOverrides[id], credential };
    }
    localStorage.setItem(key, JSON.stringify(workspace));
  }, { key: workspaceKey, credential });
  await page.reload();

  await page.getByRole('button', { name: 'Request leave', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Request time off', exact: true });
  await choose(form, 'Employee', 'Alex Morgan');
  await choose(form, 'Handover person', 'Sarah Chen');
  await form.getByLabel('From date', { exact: true }).fill('2026-12-10');
  await form.getByLabel('To date', { exact: true }).fill('2026-12-10');
  const privateReason = 'Private demo reason for the leave request.';
  await form.getByLabel('Reason & handover notes', { exact: true }).fill(privateReason);
  const save = form.getByRole('button', { name: 'Save', exact: true });
  await expect(form.getByRole('button', { name: 'Send mail', exact: true })).toBeVisible();
  await save.click();
  const row = page.getByRole('row').filter({ hasText: privateReason });
  const view = row.getByRole('button', { name: /^View LR-/ });
  await expect(view).toBeVisible();
  const requestId = (await view.getAttribute('aria-label'))!.slice('View '.length);

  await signIn(page, 'emp-0268', handoverPassword);
  await page.getByRole('button', { name: /Open notifications/ }).click();
  const notice = page.getByRole('button', { name: new RegExp(`Alex Morgan.*Leave handover.*${requestId}`) });
  await expect(notice).toHaveCount(0);

  await signIn(page, 'emp-0102', handoverPassword);
  await page.getByRole('button', { name: /Open notifications.*1 leave handover/ }).click();
  await notice.click();
  const details = page.getByRole('dialog', { name: 'Leave handover', exact: true });
  await expect(details).toContainText('You are the handover person for Alex Morgan');
  await expect(details).toContainText('10 Dec 2026');
  await expect(details).not.toContainText(privateReason);
  await details.getByRole('button', { name: 'Add remark', exact: true }).click();
  await details.getByLabel('Handover remark', { exact: true }).fill('I can cover the morning updates.');
  await details.getByRole('button', { name: 'Save remark', exact: true }).click();
  await expect(details.getByText('I can cover the morning updates.', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await signIn(page, DEFAULT_ADMIN_USERNAME, DEFAULT_ADMIN_PASSWORD);
  await page.goto('/#/leave');
  await row.getByRole('button', { name: `View ${requestId}`, exact: true }).click();
  await expect(page.getByRole('region', { name: 'Handover', exact: true })).toContainText('I can cover the morning updates.');
});
