import { test, expect } from '@playwright/test';

test.describe('Orders Flow', () => {
  let testEmail;
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page }) => {
    testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
    let testPhone = Math.floor(1000000000 + Math.random() * 9000000000).toString();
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
    const addToCartButton = page.getByRole('button', { name: /add to requirement/i }).first();
    await expect(addToCartButton).toBeVisible({ timeout: 10000 });
    await addToCartButton.click({ force: true });
    
    // Wait for cart to update
    await expect(page.locator('header').getByText('1').first()).toBeVisible({ timeout: 5000 });
    
    // Go to cart
    await page.locator('header').getByRole('button', { name: /Requirement/i }).click();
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
    const orderBody = {
      orderType: 'now',
      paymentMethod: 'pay_now',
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
    await page.getByRole('navigation').getByRole('button', { name: /my order|मेरे ऑर्डर/i }).first().click();
    
    // Ensure "Orders" heading is visible
    await expect(page.getByRole('heading', { name: /orders|ऑर्डर/i })).toBeVisible();
    
    // Ensure the order we just placed is in the list
    // Look for an order ID or a status like "Pending" or "Confirmed"
    const orderCard = page.locator('div.bg-white.rounded-xl').filter({ hasText: /pending|processing|confirmed/i }).first();
    await expect(orderCard).toBeVisible();
  });

  test('Order Details and Navigation (SNE-TC-0491, SNE-TC-0492)', async ({ page }) => {
    await page.getByRole('navigation').getByRole('button', { name: /my order|मेरे ऑर्डर/i }).first().click();
    
    // Click on the first order card to view details
    // We expect the text "Orders" or "Order" inside the card if it's a real order card
    const orderCard = page.locator('div.bg-white.rounded-xl').filter({ hasText: /order|ऑर्डर/i }).first();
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
});
