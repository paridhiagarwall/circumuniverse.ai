import { test, expect } from '@playwright/test';
import { registerAndGetToken, mockRazorpaySuccess, loginViaUI } from './helpers.js';

// OrderDetails.jsx's "Complete Payment" panel (pay_now/advance for an order
// that's already placed) now goes through the same real Razorpay test-mode
// dance as Checkout.jsx, not an instant simulated payOrder call. No existing
// spec exercised this button at all before now.

test.describe('OrderDetails — pay for an already-placed order via Razorpay (test mode)', () => {
  test('Pay Now on an unpaid order completes via the Razorpay flow and updates the order', async ({ page, request }) => {
    await mockRazorpaySuccess(page);

    const { token, email, password } = await registerAndGetToken(request, 'ODPay');
    // The checkout UI flow itself is already covered by checkout.spec.js —
    // this test is about the OrderDetails payment panel specifically, so
    // place the order directly via the API.
    const products = await (await request.get('/api/products?pageSize=1', { headers: { Authorization: `Bearer ${token}` } })).json();
    const productId = products.products[0].id;
    const orderRes = await request.post('/api/orders', {
      headers: { Authorization: `Bearer ${token}` },
      data: { orderType: 'now', items: [{ type: 'product', productId, qty: 1 }] }
    });
    const order = await orderRes.json();
    expect(order.paymentStatus).toBe('Payment Due');

    await loginViaUI(page, email, password);
    await page.goto(`/order/${order.id}`);

    await expect(page.getByRole('heading', { name: /Complete Payment/i })).toBeVisible();
    await page.getByRole('button', { name: /pay.*now/i }).first().click();

    await expect.poll(async () => {
      const updated = await (await request.get(`/api/orders/${order.id}`, { headers: { Authorization: `Bearer ${token}` } })).json();
      return updated.paymentStatus;
    }, { timeout: 10000 }).toBe('Paid');

    // The panel disappears once paid — paymentEligible flips false server-side.
    await expect(page.getByRole('heading', { name: /Complete Payment/i })).not.toBeVisible();
  });
});
