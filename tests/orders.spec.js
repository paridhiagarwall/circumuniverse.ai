import { test, expect } from '@playwright/test';
import { mockRazorpaySuccess } from './helpers.js';

test.describe('Orders Flow', () => {
  let testEmail;
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page }) => {
    await mockRazorpaySuccess(page);
    testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
    let testPhone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
    // Quick register & login
    await page.goto('/auth');
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('Orders User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/mobile number/i).fill(testPhone);
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByLabel(/confirm password/i).fill(testPassword);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill('0000');
    await page.getByRole('button', { name: /verify email/i }).click();
    
    await expect(page).toHaveURL('http://localhost:5173/');
    
    // Seed an order by going through checkout
    await page.getByRole('navigation').getByRole('button', { name: /catalogue|कैटलॉग/i }).first().click();
    const addToCartButton = page.getByRole('button', { name: /add to cart/i }).first();
    await expect(addToCartButton).toBeVisible({ timeout: 10000 });
    await addToCartButton.click({ force: true });
    
    // Wait for cart to update
    await expect(page.locator('header').getByText('1').first()).toBeVisible({ timeout: 5000 });
    
    // Go to cart
    await page.locator('header').getByRole('button', { name: /cart/i }).click();
      const checkoutButton = page.getByRole('button', { name: /checkout|proceed/i });
      await expect(checkoutButton).toBeVisible();
      if (true) {
        await checkoutButton.click();
        
        const nameInput = page.locator('input[name="name"]').first();
        await nameInput.fill('Order User');
        
        const mobileInput = page.locator('input[name="mobile"]').first();
        await mobileInput.fill('9999999999');
        
        const addressInput = page.locator('textarea[name="address"]').first();
        await addressInput.fill('123 Order St');
        
        await page.getByRole('combobox').nth(1).selectOption({ label: 'Delhi' });
        
        const isSelect = await page.getByRole('combobox').nth(2).isVisible({ timeout: 1000 }).catch(() => false);
        if (isSelect) {
          await page.getByRole('combobox').nth(2).selectOption({ index: 1 }).catch(() => {});
        } else {
          await page.locator('input[name="city"]').first().fill('Testville').catch(() => {});
        }
        
        const zipInput = page.locator('input[name="pincode"]').first();
        await zipInput.fill('123456');
        
        const saveButton = page.getByRole('button', { name: /save.*review/i });
        await saveButton.click();
        
        const placeOrderButton = page.getByRole('button', { name: /place order|pay|ऑर्डर करें/i });
        await placeOrderButton.waitFor({ state: 'visible' });
        await placeOrderButton.click();
        
        // Wait for it to process
        try {
          await expect(page).toHaveURL(/.*\/order-confirmation/, { timeout: 10000 });
        } catch (e) {
          console.log("Failed to navigate to order success. Current URL:", page.url());
          throw e;
        }
      }
  });

  test('Duplicate submission with the same idempotency key creates exactly one order (SNE-TC-0399, SNE-TC-0452, SNE-TC-0673)', async ({ page }) => {
    const token = await page.evaluate(() => localStorage.getItem('sne_token'));
    const headers = { Authorization: `Bearer ${token}` };
    const idempotencyKey = `test-key-${Date.now()}`;
    // Items are custom/unpriced, so paymentMethod must not be pay_now/advance — the
    // backend rejects initiating payment before a quotation prices the order. This
    // test only cares about idempotency behavior, which is orthogonal to that rule.
    const orderBody = {
      orderType: 'now',
      idempotencyKey,
      items: [{ type: 'custom', nameEn: 'Idempotency Test Item', qty: 1 }]
    };

    const first = await page.request.post('/api/orders', { headers, data: orderBody });
    expect(first.status()).toBe(201);
    const firstOrder = await first.json();

    const second = await page.request.post('/api/orders', { headers, data: orderBody });
    expect(second.status()).toBe(200);
    const secondOrder = await second.json();

    expect(secondOrder.id).toBe(firstOrder.id);

    const allOrders = await (await page.request.get('/api/orders', { headers })).json();
    const matching = allOrders.filter(o => o.idempotencyKey === idempotencyKey);
    expect(matching.length).toBe(1);
  });

  test('View Orders List (SNE-TC-0476, SNE-TC-0477)', async ({ page }) => {
    // Navigate to Orders (might be in TopBar or Account menu)
    // If there is an Orders link, click it. Otherwise go directly.
    // Orders is only in TopBar's profile dropdown now (Desktop Chrome default
    // viewport here, so the desktop group-hover variant, not the mobile tap one).
    await page.locator('header').getByRole('button', { name: /profile menu/i }).hover();
    await page.locator('header').getByRole('button', { name: /^orders$/i }).click();
    
    // Ensure "Orders" heading is visible
    await expect(page.getByRole('heading', { name: /orders|ऑर्डर/i })).toBeVisible();
    
    // Ensure the order we just placed is in the list
    // Look for an order ID or a status like "Pending" or "Confirmed"
    const orderCard = page.locator('div.bg-white.rounded-xl').filter({ hasText: /pending|processing|confirmed/i }).first();
    await expect(orderCard).toBeVisible();
  });

  test('Order Details and Navigation (SNE-TC-0491, SNE-TC-0492)', async ({ page }) => {
    // Orders is only in TopBar's profile dropdown now (Desktop Chrome default
    // viewport here, so the desktop group-hover variant, not the mobile tap one).
    await page.locator('header').getByRole('button', { name: /profile menu/i }).hover();
    await page.locator('header').getByRole('button', { name: /^orders$/i }).click();
    
    // Click on the first order card to view details. Filtered on a status word
    // (real order cards only) rather than /order/i — that generic match also
    // hits the "Submit Your Suggestion" promo card, which shares the same
    // bg-white rounded-xl styling and contains the word "order" too.
    const orderCard = page.locator('div.bg-white.rounded-xl').filter({ hasText: /pending|processing|confirmed/i }).first();
    if (await orderCard.isVisible()) {
      await orderCard.click();
      
      // Ensure we navigated to order details
      await expect(page).toHaveURL(/.*\/order\/.+/);
      
      // Verify Order Details elements
      await expect(page.getByText(/order id/i)).toBeVisible();
      await expect(page.getByText(/delivery address/i)).toBeVisible();
      
      // Navigate back to Orders list
      const backButton = page.getByRole('button', { name: /back/i }).or(page.getByRole('link', { name: /back/i }));
      if (await backButton.isVisible()) {
        await backButton.click();
        await expect(page).toHaveURL(/.*\/orders/);
      }
    }
  });

  test('Order made entirely of custom/unpriced items cannot take payment and is marked Pending Quotation (Q1 regression)', async ({ page }) => {
    const token = await page.evaluate(() => localStorage.getItem('sne_token'));
    const headers = { Authorization: `Bearer ${token}` };

    // pay_now/advance must be rejected while nothing is priced yet.
    const rejected = await page.request.post('/api/orders', {
      headers,
      data: { orderType: 'now', paymentMethod: 'pay_now', items: [{ type: 'custom', nameEn: 'Unpriced Item', qty: 1 }] }
    });
    expect(rejected.status()).toBe(400);

    // Omitting a payment method succeeds, but must not look like a settled ₹0 order.
    const created = await page.request.post('/api/orders', {
      headers,
      data: { orderType: 'now', items: [{ type: 'custom', nameEn: 'Unpriced Item', qty: 1 }] }
    });
    expect(created.status()).toBe(201);
    const order = await created.json();
    expect(order.paymentStatus).toBe('Pending Quotation');
    expect(order.total).toBe(0);
    expect(order.hasPendingQuotationItems).toBe(true);
  });

  test('Mixed order bills only the priced items and flags the rest as pending quotation (Q1 regression)', async ({ page }) => {
    const token = await page.evaluate(() => localStorage.getItem('sne_token'));
    const headers = { Authorization: `Bearer ${token}` };

    const products = await (await page.request.get('/api/products', { headers })).json();
    const product = products.products[0];

    const res = await page.request.post('/api/orders', {
      headers,
      data: {
        orderType: 'now',
        paymentMethod: 'pay_now',
        items: [
          { type: 'product', productId: product.id, qty: 1 },
          { type: 'custom', nameEn: 'Unpriced Add-on', qty: 1 }
        ]
      }
    });
    expect(res.status()).toBe(201);
    const order = await res.json();

    // Priced item still bills and pays normally — a custom item mixed in must not zero out the order.
    expect(order.total).toBe(product.price);
    expect(order.paymentStatus).toBe('Paid');
    expect(order.hasPendingQuotationItems).toBe(true);
    expect(order.pendingQuotationItemsCount).toBe(1);
  });

  test('Idempotency key collision across two different users creates two separate orders (bug fix regression)', async ({ page, browser }) => {
    const tokenA = await page.evaluate(() => localStorage.getItem('sne_token'));
    const products = await (await page.request.get('/api/products', { headers: { Authorization: `Bearer ${tokenA}` } })).json();
    const product = products.products[0];
    const sharedKey = `collision-${Date.now()}`;

    const orderA = await page.request.post('/api/orders', {
      headers: { Authorization: `Bearer ${tokenA}` },
      data: { orderType: 'now', idempotencyKey: sharedKey, items: [{ type: 'product', productId: product.id, qty: 1 }] }
    });
    expect(orderA.status()).toBe(201);

    // A second, independent user account reusing the exact same client-generated key
    // must not 500 — idempotency is scoped per-user, not global.
    const context2 = await browser.newContext();
    const page2 = await context2.newPage();
    const email2 = `collision_${Date.now()}@example.com`;
    const phone2 = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
    await page2.goto('/auth');
    await page2.getByRole('main').getByRole('button', { name: /^Register$/i }).click();
    await page2.getByLabel(/full name/i).fill('Collision User');
    await page2.getByLabel('Email').fill(email2);
    await page2.getByLabel(/mobile number/i).fill(phone2);
    await page2.getByLabel(/^password$/i).fill(testPassword);
    await page2.getByLabel(/confirm password/i).fill(testPassword);
    await page2.getByRole('main').getByRole('button', { name: /^Register$/i }).click();
    await page2.getByLabel(/verification code/i).fill('0000');
    await page2.getByRole('button', { name: /verify email/i }).click();
    const tokenB = await page2.evaluate(() => localStorage.getItem('sne_token'));

    const orderB = await page2.request.post('/api/orders', {
      headers: { Authorization: `Bearer ${tokenB}` },
      data: { orderType: 'now', idempotencyKey: sharedKey, items: [{ type: 'product', productId: product.id, qty: 1 }] }
    });
    expect(orderB.status()).toBe(201);

    const bodyA = await orderA.json();
    const bodyB = await orderB.json();
    expect(bodyA.id).not.toBe(bodyB.id);

    await context2.close();
  });
});
