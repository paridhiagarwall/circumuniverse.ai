import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';
import { mockRazorpaySuccess, getDevOtp, loginAsAdmin } from './helpers.js';

// Permissions are checked against TenantMembership.role (see
// requirePermission/membershipHas), not the global User.role column — both
// must be updated, or this account still gets 403'd as a plain customer.
const promoteToAdmin = (userId) => {
  execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"User\\" SET role='admin' WHERE id='${userId}';"`);
  execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"TenantMembership\\" SET role='admin' WHERE \\"userId\\"='${userId}';"`);
};

async function registerAndGetTokenAndId(request, name) {
  const email = `${name}_${Date.now()}_${Math.floor(Math.random() * 10000)}@example.com`;
  const phone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
  const res = await request.post('/api/auth/register', {
    data: { name, email, phone, password: 'Password123!' }
  });
  const body = await res.json();
  // These fixtures get navigated to in the real UI below (not just hit via API like
  // quotation.spec.js does), so they must be verified the same way a UI registration
  // flow would leave them — otherwise the app's own unverified-user gate kicks in.
  // generateOtp() is genuinely random — there is no '0000' dev backdoor.
  await request.post('/api/auth/verify', {
    headers: { Authorization: `Bearer ${body.token}` }, data: { otp: await getDevOtp(email) }
  });
  return { token: body.token, id: body.id, email };
}

async function loginViaUI(page, email, password) {
  await page.goto('/auth');
  // Auth defaults to the signup chatbot ('Chat' mode) — the classic form
  // only renders once 'Form' is selected.
  await page.getByRole('button', { name: /^Form$/i }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/^password$/i).fill(password);
  await page.getByRole('main').getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL('http://localhost:5173/');
}

test.describe('SNE-TC-0705: Rapid double-click on Place Order', () => {
  test('does not create two orders when Place Order fires twice in quick succession', async ({ page, request }) => {
    await mockRazorpaySuccess(page);
    const email = `dbl_${Date.now()}@example.com`;
    const phone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
    const password = 'Password123!';

    await page.goto('/auth');
    // Auth defaults to the signup chatbot ('Chat' mode) — the classic form
    // only renders once 'Form' is selected.
    await page.getByRole('button', { name: /^Form$/i }).click();
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('Double Click User');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(/mobile number/i).fill(phone);
    await page.getByLabel(/^password$/i).fill(password);
    await page.getByLabel(/confirm password/i).fill(password);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill(await getDevOtp(email));
    await page.getByRole('button', { name: /verify email/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');

    await page.getByRole('navigation').getByRole('button', { name: /catalogue|कैटलॉग/i }).first().click();
    const addToCartButton = page.getByRole('button', { name: /add to cart/i }).first();
    await expect(addToCartButton).toBeVisible({ timeout: 10000 });
    await addToCartButton.click({ force: true });

    await page.locator('header').getByRole('button', { name: /cart/i }).click();
    await page.getByRole('button', { name: /checkout|proceed/i }).click();
    await expect(page).toHaveURL(/.*\/checkout/);

    await page.locator('input[name="name"]').first().fill('Double Click User');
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
    await page.getByRole('button', { name: /save.*review/i }).click();

    const placeOrderButton = page.getByRole('button', { name: /place order/i });
    await expect(placeOrderButton).toBeVisible();

    // Dispatch two native click events on the same DOM node synchronously, in the same
    // JS tick — this is what a real rapid double-click / double-tap produces, and
    // bypasses Playwright's own actionability queueing (which would otherwise serialize
    // two separate .click() calls and mask the race).
    await placeOrderButton.evaluate((btn) => {
      btn.click();
      btn.click();
    });

    await page.waitForTimeout(2000);

    // Verify against the DB directly — how many orders did this user actually end up with.
    const login = await request.post('/api/auth/login', { data: { email, password } });
    const { token } = await login.json();
    const ordersRes = await request.get('/api/orders', { headers: { Authorization: `Bearer ${token}` } });
    const orders = await ordersRes.json();

    expect(orders.length).toBe(1);
  });
});

test.describe('SNE-TC-0692/0701: Payment options hidden while quotation items are unresolved', () => {
  test('Complete Payment panel is absent for a Pending Quotation order, present once resolved', async ({ page, request }) => {
    const customer = await registerAndGetTokenAndId(request, 'fp0_cust');
    const admin = await registerAndGetTokenAndId(request, 'fp0_admin');
    promoteToAdmin(admin.id);
    const adminToken = await loginAsAdmin(request, admin.email, 'Password123!');

    const orderRes = await request.post('/api/orders', {
      headers: { Authorization: `Bearer ${customer.token}` },
      data: { orderType: 'now', items: [{ type: 'custom', nameEn: 'Custom Panel Test', qty: 1 }] }
    });
    const order = await orderRes.json();
    const itemId = order.items[0].id;

    await loginViaUI(page, customer.email, 'Password123!');
    await page.goto(`/order/${order.id}`);

    await expect(page.getByRole('heading', { name: /complete payment/i })).toHaveCount(0);

    const quoteRes = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations`, {
      headers: { Authorization: `Bearer ${adminToken}` }, data: { quotedAmount: 500 }
    });
    const { quotation } = await quoteRes.json();
    await request.post(`/api/orders/${order.id}/items/${itemId}/quotations/${quotation.id}/accept`, {
      headers: { Authorization: `Bearer ${customer.token}` }
    });

    await page.reload();
    await expect(page.getByRole('heading', { name: /complete payment/i })).toBeVisible();
  });
});

test.describe('SNE-TC-0704: Session-expired 401 redirects the user to login', () => {
  test('a password change in another session redirects this page to /auth', async ({ page, request }) => {
    const email = `sess_${Date.now()}@example.com`;
    const phone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
    const password = 'Password123!';

    const reg = await request.post('/api/auth/register', { data: { name: 'Session User', email, phone, password } });
    const { token } = await reg.json();
    await request.post('/api/auth/verify', { headers: { Authorization: `Bearer ${token}` }, data: { otp: await getDevOtp(email) } });

    await loginViaUI(page, email, password);
    await page.goto('/orders');
    await expect(page).toHaveURL(/.*\/orders/);

    // Simulate a password change from a completely different session (e.g. the user
    // changed their password on another device) — bumps tokenVersion, invalidating
    // the token this browser tab is still holding.
    await request.put('/api/auth/change-password', {
      headers: { Authorization: `Bearer ${token}` },
      data: { currentPassword: password, newPassword: 'NewPassword123!' }
    });

    // The next authenticated call this tab makes (My Orders loading its data) will
    // 401 — apiFetch dispatches 'session_expired', AuthContext clears the user, and
    // ProtectedRoute should then redirect this tab to /auth.
    await page.reload();
    await expect(page).toHaveURL(/.*\/auth/, { timeout: 10000 });
  });
});

test.describe('SNE-TC-0695: Quotation accept/reject actions shown only to the order owner', () => {
  test('owner sees Accept/Reject, admin viewing the same order does not', async ({ page, request }) => {
    const customer = await registerAndGetTokenAndId(request, 'fp0_owner_cust');
    const admin = await registerAndGetTokenAndId(request, 'fp0_owner_admin');
    promoteToAdmin(admin.id);
    const adminToken = await loginAsAdmin(request, admin.email, 'Password123!');

    const orderRes = await request.post('/api/orders', {
      headers: { Authorization: `Bearer ${customer.token}` },
      data: { orderType: 'now', items: [{ type: 'custom', nameEn: 'Owner Visibility Test', qty: 1 }] }
    });
    const order = await orderRes.json();
    const itemId = order.items[0].id;
    await request.post(`/api/orders/${order.id}/items/${itemId}/quotations`, {
      headers: { Authorization: `Bearer ${adminToken}` }, data: { quotedAmount: 300 }
    });

    await loginViaUI(page, customer.email, 'Password123!');
    await page.goto(`/order/${order.id}`);
    await expect(page.getByRole('button', { name: /^Accept$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Reject$/i })).toBeVisible();

    await page.evaluate(() => localStorage.clear());
    // loginViaUI's plain email+password form can't complete the staff 2FA
    // step — adminToken above already went through it via the API.
    await page.evaluate((token) => localStorage.setItem('sne_token', token), adminToken);
    await page.goto(`/order/${order.id}`);
    await page.reload();
    await expect(page.getByRole('button', { name: /^Accept$/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Reject$/i })).toHaveCount(0);
  });
});
