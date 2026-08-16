# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: cart.spec.js >> Cart and Custom Requirements >> Add to Cart and Modify Cart (SNE-TC-0316, SNE-TC-0319, SNE-TC-0320)
- Location: tests/cart.spec.js:33:3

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
  3  | test.describe('Cart and Custom Requirements', () => {
  4  |   let testEmail;
  5  |   const testPassword = 'Password123!';
  6  | 
  7  |   test.beforeEach(async ({ page }) => {
  8  |     testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
  9  |     let testPhone = Math.floor(1000000000 + Math.random() * 9000000000).toString();
  10 |     // Quick register & login
  11 |     await page.goto('/auth');
  12 |     await page.getByRole('button', { name: /^Register$/i }).click();
  13 |     await page.getByLabel(/full name/i).fill('Cart User');
  14 |     await page.getByLabel('Email').fill(testEmail);
  15 |     await page.getByLabel(/mobile number/i).fill(testPhone);
  16 |     await page.getByLabel(/^password$/i).fill(testPassword);
  17 |     await page.getByLabel(/confirm password/i).fill(testPassword);
  18 |     await page.getByRole('button', { name: /^Register$/i }).click();
  19 |     await page.getByLabel(/verification code/i).fill('0000');
  20 |     await page.getByRole('button', { name: /verify email/i }).click();
  21 |     
  22 |     await expect(page).toHaveURL('http://localhost:5173/');
  23 |   });
  24 | 
  25 |   test('Empty Cart State (SNE-TC-0318)', async ({ page }) => {
  26 |     await page.goto('/cart');
  27 |     
  28 |     // Check for empty cart message
  29 |     await expect(page.getByText(/your cart is empty/i)).toBeVisible();
  30 |     await expect(page.getByRole('button', { name: /browse products/i })).toBeVisible();
  31 |   });
  32 | 
  33 |   test('Add to Cart and Modify Cart (SNE-TC-0316, SNE-TC-0319, SNE-TC-0320)', async ({ page }) => {
  34 |     // Go to catalogue and add a product
  35 |     await page.goto('/catalogue');
  36 |     
  37 |     // Wait for Add to cart button and click it
  38 |     const addToCartButton = page.getByRole('button', { name: /add to cart/i }).first();
> 39 |     await expect(addToCartButton).toBeVisible({ timeout: 10000 });
     |                                   ^ Error: expect(locator).toBeVisible() failed
  40 |     await addToCartButton.click();
  41 |     
  42 |     // Go to cart
  43 |     await page.goto('/cart');
  44 |     
  45 |     // Verify product is in cart (not empty)
  46 |     await expect(page.getByText(/your cart is empty/i)).not.toBeVisible();
  47 |     
  48 |     // Find remove button (could be a trash icon, let's look for a button near quantity)
  49 |     const removeButton = page.getByRole('button', { name: /remove|delete/i }).first()
  50 |       .or(page.locator('button.text-red-500').first());
  51 |       
  52 |     if (await removeButton.isVisible()) {
  53 |       await removeButton.click();
  54 |       // Should be empty again
  55 |       await expect(page.getByText(/your cart is empty/i)).toBeVisible();
  56 |     }
  57 |   });
  58 | 
  59 |   test('Custom Requirements (SNE-TC-0366, SNE-TC-0368)', async ({ page }) => {
  60 |     // Go to cart
  61 |     await page.goto('/cart');
  62 |     
  63 |     // Fill custom requirement
  64 |     const reqTextarea = page.getByPlaceholder(/describe what you need/i).or(page.locator('textarea').first());
  65 |     await expect(reqTextarea).toBeVisible();
  66 |     
  67 |     await reqTextarea.fill('I need 50kg of urea fertilizer by next week.');
  68 |     
  69 |     const submitReqButton = page.getByRole('button', { name: /submit requirement/i });
  70 |     await submitReqButton.click();
  71 |     
  72 |     // Wait for success indication (e.g. text clears or a success message)
  73 |     // SNE-TC-0366 indicates successful submission
  74 |     await expect(reqTextarea).toHaveValue(''); // Assuming it clears on success
  75 |   });
  76 | });
  77 | 
```