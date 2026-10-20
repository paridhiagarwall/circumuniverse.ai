import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';
import { registerAndGetToken, loginViaUI, registerAndLoginViaUI, loginAsAdmin } from './helpers.js';

// Covers the redesigned checkout order-type chooser (Order Now vs Schedule
// for Later replaces the old context-driven badge + payment-method picker),
// the combined cart, and the new reschedule/admin-refund controls added to
// OrderDetails. Deeper business-rule correctness (partial-payment tracking,
// dispatch-blocked-until-paid, reschedule cap, refund validation) is already
// covered at the backend level (razorpay.p0.test.js, scheduling_refund.p0.test.js) —
// these specs are about the UI wiring, not re-proving that logic.

// Permissions are checked against TenantMembership.role (see
// requirePermission/membershipHas), not the global User.role column — both
// must be updated, or this account still gets 403'd as a plain customer.
const promoteToAdmin = (userId) => {
  execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"User\\" SET role='admin' WHERE id='${userId}';"`);
  execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"TenantMembership\\" SET role='admin' WHERE \\"userId\\"='${userId}';"`);
};

test.describe('Checkout — Order Now vs Schedule for Later chooser', () => {
  test('switching order type swaps the dispatch-date field and the payment summary (20%/80% vs 100%)', async ({ page }) => {
    await registerAndLoginViaUI(page, 'schedule_user');

    await page.getByRole('navigation').getByRole('button', { name: /catalogue|कैटलॉग/i }).first().click();
    const addToCartButton = page.getByRole('button', { name: /add to cart/i }).first();
    await expect(addToCartButton).toBeVisible({ timeout: 10000 });
    await addToCartButton.click({ force: true });

    await page.locator('header').getByRole('button', { name: /cart/i }).click();
    await page.getByRole('button', { name: /checkout|proceed/i }).click();
    await expect(page).toHaveURL(/.*\/checkout/);

    // Default is Order Now — 100% due, no dispatch-date field.
    await expect(page.getByText(/amount due/i)).toBeVisible();
    await expect(page.getByText('100% of Order Total')).toBeVisible();
    await expect(page.getByLabel(/requested dispatch date/i)).toHaveCount(0);

    // Switch to Schedule for Later.
    await page.getByRole('button', { name: /schedule for later/i }).click();
    await expect(page.getByLabel(/requested dispatch date/i)).toBeVisible();
    await expect(page.getByText(/mandatory payment/i)).toBeVisible();
    await expect(page.getByText('20% of Order Total')).toBeVisible();
    await expect(page.getByText('Remaining Amount', { exact: true })).toBeVisible();
    await expect(page.getByText(/not necessarily your delivery date/i).first()).toBeVisible();

    // Switch back — the date field and 20/80 summary should disappear again.
    await page.getByRole('button', { name: /^order now/i }).click();
    await expect(page.getByLabel(/requested dispatch date/i)).toHaveCount(0);
    await expect(page.getByText(/amount due/i)).toBeVisible();
  });
});

test.describe('OrderDetails — reschedule dispatch date', () => {
  test('owner can reschedule a scheduled order up to twice, and a third attempt is rejected server-side', async ({ page, request }) => {
    const { token, email, password } = await registerAndGetToken(request, 'Resched');
    const products = await (await request.get('/api/products?pageSize=1', { headers: { Authorization: `Bearer ${token}` } })).json();
    const productId = products.products[0].id;

    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const orderRes = await request.post('/api/orders', {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        orderType: 'later',
        items: [{ type: 'product', productId, qty: 1 }],
        shippingAddress: { name: 'Resched User', mobile: '9999999999', country: 'IN', stateCode: 'DL', city: 'Delhi', pincode: '110001', address: '123 Test Road', deliveryDate: tomorrow }
      }
    });
    const order = await orderRes.json();
    expect(order.orderType).toBe('later');
    expect(order.rescheduleCount).toBe(0);

    await loginViaUI(page, email, password);
    await page.goto(`/order/${order.id}`);

    await expect(page.getByText(/reschedules used: 0 of 2/i)).toBeVisible();
    await page.getByRole('button', { name: /^reschedule$/i }).click();

    const nextDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    await page.locator('input[type="date"]').last().fill(nextDate);
    await page.getByRole('button', { name: /confirm/i }).click();

    await expect(page.getByText(/reschedules used: 1 of 2/i)).toBeVisible({ timeout: 10000 });

    // Use up the second reschedule directly via API (UI mechanics for the
    // first use are already proven above) and confirm the cap kicks in.
    const secondDate = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    const secondRes = await request.put(`/api/orders/${order.id}/reschedule`, {
      headers: { Authorization: `Bearer ${token}` }, data: { deliveryDate: secondDate }
    });
    expect(secondRes.status()).toBe(200);
    expect((await secondRes.json()).rescheduleCount).toBe(2);

    const thirdDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const thirdRes = await request.put(`/api/orders/${order.id}/reschedule`, {
      headers: { Authorization: `Bearer ${token}` }, data: { deliveryDate: thirdDate }
    });
    expect(thirdRes.status()).toBe(400);

    await page.reload();
    await expect(page.getByText(/reschedules used: 2 of 2/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /^reschedule$/i })).toHaveCount(0);
  });
});

test.describe('OrderDetails — admin refund control', () => {
  test('admin sees an Issue Refund action on a cancelled, paid order, gated behind a confirm dialog', async ({ page, request }) => {
    const owner = await registerAndGetToken(request, 'RefundOwner');
    const products = await (await request.get('/api/products?pageSize=1', { headers: { Authorization: `Bearer ${owner.token}` } })).json();
    const productId = products.products[0].id;
    const orderRes = await request.post('/api/orders', {
      headers: { Authorization: `Bearer ${owner.token}` },
      data: { orderType: 'later', items: [{ type: 'product', productId, qty: 1 }] }
    });
    const order = await orderRes.json();

    // Simulate a cancelled order that had already taken a captured advance
    // payment — reaching this state normally requires a real Razorpay
    // payment_id, which isn't available in this environment (see helpers.js
    // mockRazorpaySuccess comment: the mock never produces a real
    // razorpayPaymentId). Directly seeding the row is the same technique
    // frontend_p0.spec.js uses to seed an admin role.
    execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"Order\\" SET status='Cancelled', advance=200, \\"razorpayPaymentId\\"='pay_seed_test', \\"paymentStatus\\"='Advance Paid' WHERE id='${order.id}';"`);

    const admin = await registerAndGetToken(request, 'RefundAdmin');
    promoteToAdmin(admin.id);

    // Logging in as staff now requires a second-factor OTP (see
    // authController.js login), which loginViaUI's plain email+password form
    // doesn't handle — get a real, already-2FA'd token via the API instead
    // and hand it to the browser directly.
    const adminToken = await loginAsAdmin(request, admin.email, admin.password);
    // The page has never visited the app yet — /order/:id is protected, so
    // navigating there first (with no token set) just bounces to /auth
    // before the token can be injected. Land somewhere unauthenticated-safe
    // first, set the token, then navigate to the real target.
    await page.goto('/auth');
    await page.evaluate((token) => localStorage.setItem('sne_token', token), adminToken);
    await page.goto(`/order/${order.id}`);

    await expect(page.getByRole('heading', { name: /admin: refund/i })).toBeVisible();
    const refundButton = page.getByRole('button', { name: /issue refund/i });
    await expect(refundButton).toBeVisible();
    await refundButton.click();

    await expect(page.getByText(/this cannot be undone/i)).toBeVisible();
    await page.getByRole('button', { name: /^cancel$/i }).click();
    await expect(page.getByText(/this cannot be undone/i)).toHaveCount(0);
    // Dialog dismissed without confirming — no real Razorpay refund call made,
    // and the action remains available for a deliberate retry.
    await expect(refundButton).toBeVisible();
  });
});
