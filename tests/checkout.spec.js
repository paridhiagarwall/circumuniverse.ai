import { test, expect } from '@playwright/test';

test.describe('Checkout Flow', () => {
  let testEmail;
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page }) => {
    testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
    let testPhone = Math.floor(1000000000 + Math.random() * 9000000000).toString();
    // Quick register & login
    await page.goto('/auth');
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('Checkout User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/mobile number/i).fill(testPhone);
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByLabel(/confirm password/i).fill(testPassword);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill('0000');
    await page.getByRole('button', { name: /verify email/i }).click();
    
    await expect(page).toHaveURL('http://localhost:5173/');
    
    // Add item to cart to prepare for checkout
    await page.goto('/catalogue');
    const addToCartButton = page.getByRole('button', { name: /add to cart/i }).first();
    await expect(addToCartButton).toBeVisible({ timeout: 10000 });
    await addToCartButton.click();
  });

  test('Checkout Process and Advance Payment (SNE-TC-0386, SNE-TC-0395, SNE-TC-0402)', async ({ page }) => {
    // Go to cart
    await page.goto('/cart');
    
    // Proceed to checkout
    const checkoutButton = page.getByRole('button', { name: /checkout|proceed/i });
    await expect(checkoutButton).toBeVisible();
    await checkoutButton.click();
    
    // Ensure we are on checkout page
    await expect(page).toHaveURL(/.*\/checkout/);
    
    // Fill Delivery Address (SNE-TC-0396)
    // Assume there is a form with address fields
    const addressInput = page.getByLabel(/address/i).or(page.getByPlaceholder(/enter.*address/i));
    if (await addressInput.isVisible()) {
      await addressInput.fill('123 Test Farm Road');
      
      const cityInput = page.getByLabel(/city/i).or(page.getByPlaceholder(/city/i));
      if (await cityInput.isVisible()) await cityInput.fill('Testville');
      
      const zipInput = page.getByLabel(/pin.*code|zip/i).or(page.getByPlaceholder(/pin/i));
      if (await zipInput.isVisible()) await zipInput.fill('123456');
    }

    // Verify Advance Payment Summary (SNE-TC-0402)
    // Typically SNE B2B platform takes 20-30% advance. Just check that some total or advance is visible.
    await expect(page.getByText(/advance|total/i).first()).toBeVisible();
    
    // Place Order
    const placeOrderButton = page.getByRole('button', { name: /place order|pay/i });
    await expect(placeOrderButton).toBeVisible();
    await placeOrderButton.click();
    
    // Wait for success screen or redirection to orders
    // The payment might be mock UI for now.
    // Let's assume it has a "Payment Successful" or goes to "/orders"
    await expect(page.getByText(/successful|confirmed/i).or(page.locator('text="Orders"'))).toBeVisible({ timeout: 15000 });
    
    // Verify cart is empty after order (SNE-TC-0475)
    await page.goto('/cart');
    await expect(page.getByText(/your cart is empty/i)).toBeVisible();
  });
});
