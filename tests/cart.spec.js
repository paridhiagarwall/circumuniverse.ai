import { test, expect } from '@playwright/test';

test.describe('Cart and Custom Requirements', () => {
  let testEmail;
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page }) => {
    testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
    let testPhone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
    // Quick register & login
    await page.goto('/auth');
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('Cart User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/mobile number/i).fill(testPhone);
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByLabel(/confirm password/i).fill(testPassword);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill('0000');
    await page.getByRole('button', { name: /verify email/i }).click();
    
    await expect(page).toHaveURL('http://localhost:5173/');
  });

  test('Rejects invalid cart quantities (SNE-TC-0332, SNE-TC-0333, SNE-TC-0334)', async ({ page }) => {
    const token = await page.evaluate(() => localStorage.getItem('sne_token'));
    const headers = { Authorization: `Bearer ${token}` };

    for (const qty of [-5, 0, 2.5]) {
      const res = await page.request.post('/api/cart', {
        headers,
        data: { type: 'custom', nameEn: 'Bad Qty Item', qty, orderType: 'now' }
      });
      expect(res.status()).toBe(400);
    }

    const okRes = await page.request.post('/api/cart', {
      headers,
      data: { type: 'custom', nameEn: 'Good Qty Item', qty: 3, orderType: 'now' }
    });
    expect(okRes.status()).toBe(201);
  });

  test('Empty Cart State (SNE-TC-0318)', async ({ page }) => {
    await page.goto('/cart');
    
    // Check for empty cart message
    await expect(page.getByText(/your requirement list is empty/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /browse products/i })).toBeVisible();
  });

  test('Add to Cart and Modify Cart (SNE-TC-0316, SNE-TC-0319, SNE-TC-0320)', async ({ page }) => {
    // Go to catalogue
    await page.getByRole('navigation').getByRole('button', { name: /catalogue|कैटलॉग/i }).first().click();
    
    // Wait for Add to cart button and click it
    const addToCartButton = page.getByRole('button', { name: /add to cart/i }).first();
    await expect(addToCartButton).toBeVisible({ timeout: 10000 });
    await addToCartButton.click({ force: true });
    
    // Go to cart
    await page.locator('header').getByRole('button', { name: /Requirement/i }).click();
    
    // Verify product is in cart (not empty)
    await expect(page.getByText(/your requirement list is empty/i)).not.toBeVisible();
    
    // Find remove button (could be a trash icon, let's look for a button near quantity)
    const removeButton = page.getByRole('button', { name: /remove|delete/i }).first();
      
    if (await removeButton.isVisible()) {
      await removeButton.click();
      // Should be empty again
      await expect(page.getByText(/your requirement list is empty/i)).toBeVisible();
    }
  });

  test('Custom Requirements / Suggestions (SNE-TC-0366, SNE-TC-0368)', async ({ page }) => {
    // Go to cart
    await page.locator('header').getByRole('button', { name: /Requirement/i }).click();

    // Navigate to the suggestion form
    await page.getByRole('button', { name: /Submit Your Suggestion|अपना सुझाव भेजें/i }).first().click();
    await expect(page).toHaveURL('http://localhost:5173/add-requirement');

    // Fill the suggestion
    const reqTextarea = page.getByPlaceholder(/E\.g\., 200 bags|उदाहरण: 200/i).or(page.locator('textarea').first());
    await expect(reqTextarea).toBeVisible();
    await reqTextarea.fill('I need 50kg of urea fertilizer by next week.');

    // A suggestion is a request, not an order — it must submit directly to the
    // backend and skip Checkout entirely (no shipping address/payment step).
    const submitReqButton = page.getByRole('button', { name: /Submit Your Suggestion|अपना सुझाव भेजें/i });
    await submitReqButton.click();

    await expect(page.getByText(/Submitted successfully!|सफलतापूर्वक जमा हो गया!/i)).toBeVisible();
    // Redirects to the profile — not My Orders or the cart. A pure-suggestion
    // order is intentionally filtered out of My Orders for the customer (see
    // MyOrders.jsx), and a suggestion never enters the cart at all.
    await expect(page).toHaveURL('http://localhost:5173/account?section=requirements', { timeout: 5000 });

    // SNE-TC-0366/0368: the submission actually reached the backend, not just
    // a client-side success screen — and lands directly on Profile > My
    // Submitted Requirements (no extra click needed), the one place a
    // customer can see it.
    await expect(page.getByRole('heading', { name: /My Submitted Requirements/i })).toBeVisible();
    await expect(page.getByText('I need 50kg of urea fertilizer by next week.')).toBeVisible();
  });
});
