import { expect, test } from '@playwright/test';

test('the sidebar account menu works on hover, with the keyboard, and in the compact sidebar', async ({ page }) => {
  await page.goto('/#/overview');
  const trigger = page.getByRole('button', { name: 'Account menu for Sarah Chen', exact: true });
  const menu = page.getByRole('menu', { name: 'Account actions', exact: true });
  const signOut = menu.getByRole('menuitem', { name: 'Sign out', exact: true });
  await expect(signOut).toHaveCount(0);

  await trigger.hover();
  await expect(signOut).toBeVisible();
  await signOut.hover();
  await expect(signOut).toBeVisible();
  await page.mouse.move(900, 35);
  await expect(menu).toBeHidden();

  await trigger.focus();
  await trigger.press('Enter');
  await expect(menu.getByRole('menuitem', { name: 'Profile settings', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();

  await page.getByRole('button', { name: 'Collapse navigation', exact: true }).click();
  await expect(trigger).not.toContainText('Sarah Chen');
  await trigger.hover();
  await signOut.click();
  await expect(page.getByRole('heading', { name: 'Sign in to People HR', exact: true })).toBeVisible();
});

test.describe('mobile account menu', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('opens from a tap and signs out from the navigation drawer', async ({ page }) => {
    await page.goto('/#/overview');
    const openNavigation = page.getByRole('button', { name: 'Open navigation', exact: true });
    await openNavigation.tap();
    const trigger = page.getByRole('button', { name: 'Account menu for Sarah Chen', exact: true });
    const menu = page.getByRole('menu', { name: 'Account actions', exact: true });
    await trigger.tap();
    await menu.getByRole('menuitem', { name: 'Profile settings', exact: true }).tap();
    await expect(page.getByRole('heading', { name: 'User Detail', exact: true })).toBeVisible();
    await expect(trigger).toHaveCount(0);

    await openNavigation.tap();
    await trigger.tap();
    const signOut = menu.getByRole('menuitem', { name: 'Sign out', exact: true });
    await signOut.tap();
    await expect(page.getByRole('heading', { name: 'Sign in to People HR', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});
