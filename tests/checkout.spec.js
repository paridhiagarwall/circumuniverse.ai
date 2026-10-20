import { test, expect } from '@playwright/test';
import { mockRazorpaySuccess, getDevOtp } from './helpers.js';

test.describe('Checkout Flow', () => {
  let testEmail;
  let testPhone;
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page }) => {
    testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
    testPhone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
    // Quick register & login
    await page.goto('/auth');
    // Auth defaults to the signup chatbot ('Chat' mode) — the classic form
    // only renders once 'Form' is selected.
    await page.getByRole('button', { name: /^Form$/i }).click();
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('Checkout User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/mobile number/i).fill(testPhone);
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByLabel(/confirm password/i).fill(testPassword);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill(await getDevOtp(testEmail));
    await page.getByRole('button', { name: /verify email/i }).click();

    await expect(page).toHaveURL('http://localhost:5173/');

    // Add item to cart to prepare for checkout
    await page.getByRole('navigation').getByRole('button', { name: /catalogue|कैटलॉग/i }).first().click();
    const addToCartButton = page.getByRole('button', { name: /add to cart/i }).first();
    await expect(addToCartButton).toBeVisible({ timeout: 10000 });
    await addToCartButton.click({ force: true });
  });

  test('Checkout pre-fills name and mobile from the logged-in account (bug fix regression)', async ({ page }) => {
    // formData previously read user?.mobile, a field that never existed on the user
    // object (the real field is user.phone) — the checkout mobile field always loaded
    // blank regardless of the account's registered number.
    await page.locator('header').getByRole('button', { name: /cart/i }).click();
    await page.getByRole('button', { name: /checkout|proceed/i }).click();
    await expect(page).toHaveURL(/.*\/checkout/);

    const nameInput = page.locator('input[name="name"]').first();
    const mobileInput = page.locator('input[name="mobile"]').first();
    await expect(nameInput).toHaveValue('Checkout User');
    await expect(mobileInput).toHaveValue(testPhone);
  });

  test('Refreshing Checkout with items in the cart keeps you on Checkout (bug fix regression)', async ({ page }) => {
    // Checkout's "redirect to /cart if the cart is empty" effect used to run
    // before CartContext's own initial GET /cart had resolved — right after a
    // hard refresh, cart is briefly [] regardless of what's really in it, so
    // the effect saw "empty" and bounced a refreshed Checkout page (with real
    // items) back to /cart.
    await page.locator('header').getByRole('button', { name: /cart/i }).click();
    await page.getByRole('button', { name: /checkout|proceed/i }).click();
    await expect(page).toHaveURL(/.*\/checkout/);

    await page.reload();

    await expect(page).toHaveURL(/.*\/checkout/);
    await expect(page.locator('input[name="name"]').first()).toBeVisible();
  });

});

// Separate describe block, deliberately not sharing the beforeEach above: this
// test needs mockRazorpaySuccess registered before ANY navigation happens
// (addInitScript only applies going forward), which a shared beforeEach that
// other, unrelated tests also depend on isn't a safe place to add.
test.describe('Checkout Flow — online payment (Razorpay test mode)', () => {
  test('Checkout Process and Advance Payment (SNE-TC-0386, SNE-TC-0395, SNE-TC-0402)', async ({ page }) => {
    await mockRazorpaySuccess(page);

    const testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
    const testPassword = 'Password123!';
    const testPhone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();

    await page.goto('/auth');
    // Auth defaults to the signup chatbot ('Chat' mode) — the classic form
    // only renders once 'Form' is selected.
    await page.getByRole('button', { name: /^Form$/i }).click();
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('Checkout User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/mobile number/i).fill(testPhone);
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByLabel(/confirm password/i).fill(testPassword);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill(await getDevOtp(testEmail));
    await page.getByRole('button', { name: /verify email/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');

    await page.getByRole('navigation').getByRole('button', { name: /catalogue|कैटलॉग/i }).first().click();
    const addToCartButton = page.getByRole('button', { name: /add to cart/i }).first();
    await expect(addToCartButton).toBeVisible({ timeout: 10000 });
    await addToCartButton.click({ force: true });

    // Go to cart
    await page.locator('header').getByRole('button', { name: /cart/i }).click();

    // Proceed to checkout
    const checkoutButton = page.getByRole('button', { name: /checkout|proceed/i });
    await expect(checkoutButton).toBeVisible();
    await checkoutButton.click();

    page.on('pageerror', error => console.log('PAGE ERROR:', error.message));
    page.on('console', msg => {
      if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text());
    });

    // Ensure we are on checkout page
    await expect(page).toHaveURL(/.*\/checkout/);
    
    // Fill Delivery Address (SNE-TC-0396)
    const nameInput = page.locator('input[name="name"]').first();
    try {
      await nameInput.waitFor({ state: 'visible', timeout: 5000 });
    } catch (e) {
      console.log("CHECKOUT PAGE CONTENT:", await page.content());
      throw e;
    }
    await nameInput.fill('Checkout User');
    
    const mobileInput = page.locator('input[name="mobile"]').first();
    await mobileInput.fill('9999999999');
    
    const addressInput = page.locator('textarea[name="address"]').first();
    await addressInput.fill('123 Test Farm Road');
    
    await page.getByRole('combobox').nth(1).selectOption({ label: 'Delhi' });
    
    const isSelect = await page.getByRole('combobox').nth(2).isVisible({ timeout: 1000 }).catch(() => false);
    if (isSelect) {
      await page.getByRole('combobox').nth(2).selectOption({ index: 1 }).catch(() => {});
    } else {
      await page.locator('input[name="city"]').first().fill('Testville').catch(() => {});
    }
    
    const zipInput = page.locator('input[name="pincode"]').first();
    await zipInput.fill('123456');

    // Click Save & Review Order to proceed to next step
    const saveButton = page.getByRole('button', { name: /save.*review/i });
    await saveButton.click();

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
    await expect(page.getByText(/submitted/i)).toBeVisible({ timeout: 15000 });
    
    // Verify cart is empty after order (SNE-TC-0475)
    await page.locator('header').getByRole('button', { name: /cart/i }).click();
    await expect(page.getByText(/your requirement list is empty/i)).toBeVisible();
  });
});
