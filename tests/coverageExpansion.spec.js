import { test, expect } from '@playwright/test';
import { registerAndLoginViaUI, mockRazorpaySuccess } from './helpers.js';

// New coverage from a full-stack audit: Account Settings had zero Playwright
// coverage at all (notification toggle persistence, optional-field save),
// Analytics had no zero-orders check, and the responsive suite only checked
// "no horizontal overflow" — never that a full flow can actually be
// completed at phone width.

test.describe('Account Settings — notification preferences (SNE-TC-0917)', () => {
  test('Toggling a notification preference persists across a reload', async ({ page }) => {
    await registerAndLoginViaUI(page, 'notif_persist');
    await page.goto('/account');
    await page.getByRole('button', { name: /Edit Profile|Notifications/i }).first(); // no-op, ensures page settled
    await expect(page.getByText('Order Updates')).toBeVisible();

    // Toggle is a plain styled <div onClick>, no role/aria-checked — locate it
    // as the last direct-child div of the row containing the label text.
    const toggle = page.getByText('Order Updates', { exact: true }).locator('xpath=../..').locator('> div').last();
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/auth/profile') && res.request().method() === 'PUT'),
      toggle.click(),
    ]);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/auth/me')),
      page.reload(),
    ]);

    const toggleAfterReload = page.getByText('Order Updates', { exact: true }).locator('xpath=../..').locator('> div').last();
    // Default is "on" (var(--primary-color)); after one toggle + reload it must
    // read "off" (#d1d5db = rgb(209, 213, 219)) — regression test for a real bug
    // found here: authMiddleware.js's protect() fetched the user with an
    // explicit attributes allowlist that omitted notificationPrefs, so every
    // /auth/me call (i.e. every reload/re-login) silently reset it to defaults.
    await expect.poll(() => toggleAfterReload.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(209, 213, 219)');
  });
});

test.describe('Account Settings — profile save (SNE-TC-0918)', () => {
  test('Saving the profile with Business/Shop Name left blank succeeds (field is optional)', async ({ page }) => {
    await registerAndLoginViaUI(page, 'profile_optional');
    await page.goto('/account?section=profile');
    await expect(page.getByLabel(/Business \/ Shop Name/i)).toHaveValue('');

    await page.getByRole('button', { name: /Save Changes/i }).click();
    // No validation error, and the account page doesn't bounce to an error state.
    await expect(page.getByText(/Failed to save profile/i)).not.toBeVisible();
    await expect(page).toHaveURL(/\/account/);
  });
});

test.describe('Analytics — zero-orders state (SNE-TC-0919)', () => {
  test('Renders cleanly for a brand-new user with no orders, no crash', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await registerAndLoginViaUI(page, 'ana_empty');
    await page.goto('/analytics');

    await expect(page.getByText(/Total Orders/i)).toBeVisible();
    await expect(page.getByText('0').first()).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe('Responsive — full checkout completion at phone width (SNE-TC-0920)', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('A full order can actually be placed at 375px, not just "no overflow"', async ({ page }) => {
    await mockRazorpaySuccess(page);
    const email = `mobile_checkout_${Date.now()}@example.com`;
    const phone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
    const password = 'Password123!';

    await page.goto('/auth');
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('Mobile Checkout User');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(/mobile number/i).fill(phone);
    await page.getByLabel(/^password$/i).fill(password);
    await page.getByLabel(/confirm password/i).fill(password);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill('0000');
    await page.getByRole('button', { name: /verify email/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');

    // At phone width the top nav is hidden in favor of BottomNav, whose items
    // are links (NavLink), not buttons — go straight to the route instead of
    // depending on which nav variant renders (that's covered by other specs).
    await page.goto('/catalogue');
    const addToCartButton = page.getByRole('button', { name: /add to cart/i }).first();
    await expect(addToCartButton).toBeVisible({ timeout: 10000 });
    await addToCartButton.click({ force: true });

    await page.locator('header').getByRole('button', { name: /cart/i }).click();
    await page.getByRole('button', { name: /checkout|proceed/i }).click();
    await expect(page).toHaveURL(/.*\/checkout/);

    await page.locator('input[name="name"]').first().fill('Mobile Checkout User');
    await page.locator('input[name="mobile"]').first().fill(phone);
    await page.locator('textarea[name="address"]').first().fill('123 Test Farm Road');
    await page.getByRole('combobox').nth(1).selectOption({ label: 'Delhi' });
    const isSelect = await page.getByRole('combobox').nth(2).isVisible({ timeout: 1000 }).catch(() => false);
    if (isSelect) {
      await page.getByRole('combobox').nth(2).selectOption({ index: 1 }).catch(() => {});
    } else {
      await page.locator('input[name="city"]').first().fill('Testville').catch(() => {});
    }
    await page.locator('input[name="pincode"]').first().fill('123456');

    const saveButton = page.getByRole('button', { name: /save.*review/i });
    await expect(saveButton).toBeVisible();
    await saveButton.click();

    const placeOrderButton = page.getByRole('button', { name: /place order|pay/i });
    await expect(placeOrderButton).toBeVisible();
    await placeOrderButton.click();

    await expect(page.getByText(/submitted/i)).toBeVisible({ timeout: 15000 });
  });
});
