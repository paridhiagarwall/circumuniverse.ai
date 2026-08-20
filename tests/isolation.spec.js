import { test, expect } from '@playwright/test';

test.describe('Multi-User Data Isolation (SNE-TC-0721 to SNE-TC-0733)', () => {

  const userAEmail = `usera_${Date.now()}@example.com`;
  const userBEmail = `userb_${Date.now()}@example.com`;
  const password = 'Password123!';

  async function register(page, name, email, phone) {
    await page.goto('/auth');
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill(name);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(/mobile number/i).fill(phone);
    await page.getByLabel(/^password$/i).fill(password);
    await page.getByLabel(/confirm password/i).fill(password);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill('0000');
    await page.getByRole('button', { name: /verify email/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');
  }

  async function logout(page) {
    await page.goto('/account');
    await page.getByText(/log out/i).click();
    await expect(page).toHaveURL(/\/auth/);
  }

  async function login(page, email) {
    await page.goto('/auth');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(/^password$/i).fill(password);
    await page.getByRole('button', { name: /^Login$/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');
  }

  test('User A data is NOT visible to User B (SNE-TC-0728, SNE-TC-0733)', async ({ page }) => {
    const phoneA = Math.floor(1000000000 + Math.random() * 9000000000).toString();
    const phoneB = Math.floor(1000000000 + Math.random() * 9000000000).toString();

    // ── User A: Register, add item to cart, place order ──
    await register(page, 'User A Isolation', userAEmail, phoneA);
    
    // Navigate to catalogue and add a product
    await page.getByRole('navigation').getByRole('button', { name: /catalogue|कैटलॉग/i }).first().click();
    await expect(page).toHaveURL(/.*\/catalogue/);
    
    // Wait for products to load and click add on first product
    const addBtn = page.getByRole('button', { name: /add to requirement/i }).first();
    await expect(addBtn).toBeVisible({ timeout: 10000 });
    await addBtn.click();

    // Go to cart and verify item exists
    await page.goto('/cart');
    await expect(page.getByText(/requirement/i).first()).toBeVisible();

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
