import { test, expect } from '@playwright/test';
import { getDevOtp } from './helpers.js';

test.describe('Multi-User Data Isolation (SNE-TC-0721 to SNE-TC-0733)', () => {

  const userAEmail = `usera_${Date.now()}@example.com`;
  const userBEmail = `userb_${Date.now()}@example.com`;
  const password = 'Password123!';

  async function register(page, name, email, phone) {
    await page.goto('/auth');
    // Auth defaults to the signup chatbot ('Chat' mode) — the classic form
    // only renders once 'Form' is selected.
    await page.getByRole('button', { name: /^Form$/i }).click();
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill(name);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(/mobile number/i).fill(phone);
    await page.getByLabel(/^password$/i).fill(password);
    await page.getByLabel(/confirm password/i).fill(password);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill(await getDevOtp(email));
    await page.getByRole('button', { name: /verify email/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');
  }

  async function logout(page) {
    await page.goto('/account');
    // AccountSettings' own Log Out now opens the same app-styled ConfirmDialog
    // as TopBar's — click the row, then its confirm button.
    await page.getByText(/log out/i).click();
    await page.getByRole('alertdialog').getByRole('button', { name: /log out|लॉग आउट/i }).click();
    await expect(page).toHaveURL(/\/auth/);
  }

  async function login(page, email) {
    await page.goto('/auth');
    // Auth defaults to the signup chatbot ('Chat' mode) — the classic form
    // only renders once 'Form' is selected.
    await page.getByRole('button', { name: /^Form$/i }).click();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(/^password$/i).fill(password);
    await page.getByRole('main').getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');
  }

  test('User A data is NOT visible to User B (SNE-TC-0728, SNE-TC-0733)', async ({ page }) => {
    const phoneA = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
    const phoneB = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();

    // ── User A: Register, add item to cart, place order ──
    await register(page, 'User A Isolation', userAEmail, phoneA);
    
    // Navigate to catalogue and add a product
    await page.getByRole('navigation').getByRole('button', { name: /catalogue|कैटलॉग/i }).first().click();
    await expect(page).toHaveURL(/.*\/catalogue/);
    
    // Wait for products to load and click add on first product
    const addBtn = page.getByRole('button', { name: /add to cart/i }).first();
    await expect(addBtn).toBeVisible({ timeout: 10000 });
    await addBtn.click();

    // Go to cart and verify item exists. Scoped to <main> and matching the
    // page's own "Cart" heading, not TopBar's hidden "Requirements" dropdown
    // item (a different feature — submitting a custom requirement — that
    // would otherwise win an unscoped/broader text match).
    await page.goto('/cart');
    await expect(page.locator('main').getByRole('heading', { name: /^cart$/i })).toBeVisible();

    // Navigate to My Orders (should be empty for new user)
    await page.goto('/orders');
    await expect(page.getByText(/no orders/i)).toBeVisible({ timeout: 5000 });

    // Logout User A
    await logout(page);

    // ── User B: Register and verify A's data is NOT visible ──
    await register(page, 'User B Isolation', userBEmail, phoneB);
    
    // Check cart is empty for User B
    await page.goto('/cart');
    const emptyCart = page.getByText(/your (requirement )?list is empty/i);
    await expect(emptyCart).toBeVisible({ timeout: 5000 });

    // Check orders are empty for User B
    await page.goto('/orders');
    await expect(page.getByText(/no orders/i)).toBeVisible({ timeout: 5000 });
  });

  test('User B cannot read or modify User A\'s order/cart via direct API calls (SNE-TC-0508, SNE-TC-0725, SNE-TC-0726, SNE-TC-0727)', async ({ page }) => {
    const phoneA = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
    const phoneB = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
    const emailA = `iso_a_${Date.now()}@example.com`;
    const emailB = `iso_b_${Date.now()}@example.com`;

    // ── User A: create a real order and a cart item ──
    await register(page, 'IDOR User A', emailA, phoneA);
    const tokenA = await page.evaluate(() => localStorage.getItem('sne_token'));
    const headersA = { Authorization: `Bearer ${tokenA}` };

    // Note: items here are custom/unpriced, so paymentMethod must NOT be pay_now/advance —
    // the backend now rejects initiating payment before a quotation prices the order
    // (see orderController.js addOrderItems). This test only needs a real order to exist
    // to check cross-user access, so a pending-quotation order works fine for that.
    const orderRes = await page.request.post('/api/orders', {
      headers: headersA,
      data: { orderType: 'now', items: [{ type: 'custom', nameEn: 'A Private Item', qty: 1 }] }
    });
    const order = await orderRes.json();

    const cartRes = await page.request.post('/api/cart', {
      headers: headersA,
      data: { type: 'custom', nameEn: 'A Private Cart Item', qty: 1, orderType: 'now' }
    });
    const cartItem = await cartRes.json();

    await logout(page);

    // ── User B: attempt to read/modify A's resources by guessing IDs ──
    await register(page, 'IDOR User B', emailB, phoneB);
    const tokenB = await page.evaluate(() => localStorage.getItem('sne_token'));
    const headersB = { Authorization: `Bearer ${tokenB}` };

    const readOrder = await page.request.get(`/api/orders/${order.id}`, { headers: headersB });
    expect(readOrder.status()).toBe(403);

    const updateCart = await page.request.put(`/api/cart/${cartItem.id}`, { headers: headersB, data: { qty: 99 } });
    expect(updateCart.status()).toBe(404);

    const deleteCart = await page.request.delete(`/api/cart/${cartItem.id}`, { headers: headersB });
    expect(deleteCart.status()).toBe(404);
  });

  test('Protected route redirects to /auth when logged out (SNE-TC-0007, SNE-TC-0827)', async ({ page }) => {
    // Clear any stored auth
    await page.goto('/auth');
    await page.evaluate(() => localStorage.removeItem('sne_token'));

    // Try accessing protected routes
    await page.goto('/orders');
    await expect(page).toHaveURL(/\/auth/);

    await page.goto('/cart');
    await expect(page).toHaveURL(/\/auth/);

    await page.goto('/account');
    await expect(page).toHaveURL(/\/auth/);
  });
});
