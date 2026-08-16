# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: checkout.spec.js >> Checkout Flow >> Checkout Process and Advance Payment (SNE-TC-0386, SNE-TC-0395, SNE-TC-0402)
- Location: tests/checkout.spec.js:31:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('button', { name: /add to cart/i }).first()
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 10000ms
  - waiting for getByRole('button', { name: /add to cart/i }).first()

```

```yaml
- banner:
  - text: SNE Platform
  - navigation:
    - button "Dashboard"
    - button "Home"
    - button "Catalogue"
    - button "My Orders"
    - button "Help"
  - button "हिन्दी"
  - button "Account"
  - button "Logout"
  - button "Requirements"
- main:
  - heading "Catalogue" [level=1]
  - paragraph: 0 products
  - button "Order Now"
  - button "Order for Later"
  - textbox "Search products..."
  - button "Filter"
  - paragraph: 🔍
  - paragraph: No products match your filters
  - button "Clear filters"
- contentinfo:
  - text: SNE SNE Platform
  - paragraph: India's premier B2B sourcing platform for local shopkeepers and small businesses.
  - link "Facebook":
    - /url: "#"
  - link "Twitter":
    - /url: "#"
  - link "Instagram":
    - /url: "#"
  - heading "Quick Links" [level=4]
  - list:
    - listitem:
      - link "Home":
        - /url: /
    - listitem:
      - link "Catalogue":
        - /url: /catalogue
    - listitem:
      - link "Requirements":
        - /url: /cart
    - listitem:
      - link "My Orders":
        - /url: /orders
    - listitem:
      - link "Dashboard":
        - /url: /analytics
  - heading "Contact Us" [level=4]
  - text: +91 88751 37569 support@sne.in Sector 62, Noida, UP 201309
  - heading "Why SNE?" [level=4]
  - text: ✓ Direct from manufacturers ✓ Rural & semi-urban delivery ✓ Order Now or for Later ✓ Hindi & English support
  - paragraph: © 2026 SNE Platform. All rights reserved.
  - link "Privacy":
    - /url: "#"
  - link "Terms":
    - /url: "#"
  - link "Refund Policy":
    - /url: "#"
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.describe('Checkout Flow', () => {
  4  |   let testEmail;
  5  |   const testPassword = 'Password123!';
  6  | 
  7  |   test.beforeEach(async ({ page }) => {
  8  |     testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
  9  |     let testPhone = Math.floor(1000000000 + Math.random() * 9000000000).toString();
  10 |     // Quick register & login
  11 |     await page.goto('/auth');
  12 |     await page.getByRole('button', { name: /^Register$/i }).click();
  13 |     await page.getByLabel(/full name/i).fill('Checkout User');
  14 |     await page.getByLabel('Email').fill(testEmail);
  15 |     await page.getByLabel(/mobile number/i).fill(testPhone);
  16 |     await page.getByLabel(/^password$/i).fill(testPassword);
  17 |     await page.getByLabel(/confirm password/i).fill(testPassword);
  18 |     await page.getByRole('button', { name: /^Register$/i }).click();
  19 |     await page.getByLabel(/verification code/i).fill('0000');
  20 |     await page.getByRole('button', { name: /verify email/i }).click();
  21 |     
  22 |     await expect(page).toHaveURL('http://localhost:5173/');
  23 |     
  24 |     // Add item to cart to prepare for checkout
  25 |     await page.goto('/catalogue');
  26 |     const addToCartButton = page.getByRole('button', { name: /add to cart/i }).first();
> 27 |     await expect(addToCartButton).toBeVisible({ timeout: 10000 });
     |                                   ^ Error: expect(locator).toBeVisible() failed
  28 |     await addToCartButton.click();
  29 |   });
  30 | 
  31 |   test('Checkout Process and Advance Payment (SNE-TC-0386, SNE-TC-0395, SNE-TC-0402)', async ({ page }) => {
  32 |     // Go to cart
  33 |     await page.goto('/cart');
  34 |     
  35 |     // Proceed to checkout
  36 |     const checkoutButton = page.getByRole('button', { name: /checkout|proceed/i });
  37 |     await expect(checkoutButton).toBeVisible();
  38 |     await checkoutButton.click();
  39 |     
  40 |     // Ensure we are on checkout page
  41 |     await expect(page).toHaveURL(/.*\/checkout/);
  42 |     
  43 |     // Fill Delivery Address (SNE-TC-0396)
  44 |     // Assume there is a form with address fields
  45 |     const addressInput = page.getByLabel(/address/i).or(page.getByPlaceholder(/enter.*address/i));
  46 |     if (await addressInput.isVisible()) {
  47 |       await addressInput.fill('123 Test Farm Road');
  48 |       
  49 |       const cityInput = page.getByLabel(/city/i).or(page.getByPlaceholder(/city/i));
  50 |       if (await cityInput.isVisible()) await cityInput.fill('Testville');
  51 |       
  52 |       const zipInput = page.getByLabel(/pin.*code|zip/i).or(page.getByPlaceholder(/pin/i));
  53 |       if (await zipInput.isVisible()) await zipInput.fill('123456');
  54 |     }
  55 | 
  56 |     // Verify Advance Payment Summary (SNE-TC-0402)
  57 |     // Typically SNE B2B platform takes 20-30% advance. Just check that some total or advance is visible.
  58 |     await expect(page.getByText(/advance|total/i).first()).toBeVisible();
  59 |     
  60 |     // Place Order
  61 |     const placeOrderButton = page.getByRole('button', { name: /place order|pay/i });
  62 |     await expect(placeOrderButton).toBeVisible();
  63 |     await placeOrderButton.click();
  64 |     
  65 |     // Wait for success screen or redirection to orders
  66 |     // The payment might be mock UI for now.
  67 |     // Let's assume it has a "Payment Successful" or goes to "/orders"
  68 |     await expect(page.getByText(/successful|confirmed/i).or(page.locator('text="Orders"'))).toBeVisible({ timeout: 15000 });
  69 |     
  70 |     // Verify cart is empty after order (SNE-TC-0475)
  71 |     await page.goto('/cart');
  72 |     await expect(page.getByText(/your cart is empty/i)).toBeVisible();
  73 |   });
  74 | });
  75 | 
```