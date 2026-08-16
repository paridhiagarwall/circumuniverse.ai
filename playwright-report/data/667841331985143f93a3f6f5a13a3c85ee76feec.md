# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: orders.spec.js >> Orders Flow >> View Orders List (SNE-TC-0476, SNE-TC-0477)
- Location: tests/orders.spec.js:46:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: /my orders/i })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for getByRole('heading', { name: /my orders/i })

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
  - heading "Verify your email" [level=2]
  - paragraph: We sent a verification code to test_1786907284706_804@example.com
  - text: Verification Code (OTP)
  - textbox "Verification Code (OTP)":
    - /placeholder: _ _ _ _
  - paragraph: Development OTP is 0000
  - button "Verify Email"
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
  3  | test.describe('Orders Flow', () => {
  4  |   let testEmail;
  5  |   const testPassword = 'Password123!';
  6  | 
  7  |   test.beforeEach(async ({ page }) => {
  8  |     testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
  9  |     let testPhone = Math.floor(1000000000 + Math.random() * 9000000000).toString();
  10 |     // Quick register & login
  11 |     await page.goto('/auth');
  12 |     await page.getByRole('button', { name: /^Register$/i }).click();
  13 |     await page.getByLabel(/full name/i).fill('Orders User');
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
  24 |     // Seed an order by going through checkout
  25 |     await page.goto('/catalogue');
  26 |     const addToCartButton = page.getByRole('button', { name: /add to cart/i }).first();
  27 |     if (await addToCartButton.isVisible()) {
  28 |       await addToCartButton.click();
  29 |       await page.goto('/cart');
  30 |       const checkoutButton = page.getByRole('button', { name: /checkout|proceed/i });
  31 |       if (await checkoutButton.isVisible()) {
  32 |         await checkoutButton.click();
  33 |         
  34 |         const addressInput = page.getByLabel(/address/i).or(page.getByPlaceholder(/enter.*address/i));
  35 |         if (await addressInput.isVisible()) await addressInput.fill('123 Order St');
  36 |         
  37 |         const placeOrderButton = page.getByRole('button', { name: /place order|pay/i });
  38 |         if (await placeOrderButton.isVisible()) await placeOrderButton.click();
  39 |         
  40 |         // Wait for it to process
  41 |         await page.waitForTimeout(2000);
  42 |       }
  43 |     }
  44 |   });
  45 | 
  46 |   test('View Orders List (SNE-TC-0476, SNE-TC-0477)', async ({ page }) => {
  47 |     // Navigate to Orders (might be in TopBar or Account menu)
  48 |     // If there is an Orders link, click it. Otherwise go directly.
  49 |     await page.goto('/orders');
  50 |     
  51 |     // Ensure "My Orders" heading is visible
> 52 |     await expect(page.getByRole('heading', { name: /my orders/i })).toBeVisible();
     |                                                                     ^ Error: expect(locator).toBeVisible() failed
  53 |     
  54 |     // Ensure the order we just placed is in the list
  55 |     // Look for an order ID or a status like "Pending" or "Confirmed"
  56 |     const orderCard = page.locator('.bg-white.rounded-xl').first(); // Adjust selector as needed
  57 |     await expect(orderCard).toBeVisible();
  58 |     await expect(orderCard.getByText(/pending|processing|confirmed/i).first()).toBeVisible();
  59 |   });
  60 | 
  61 |   test('Order Details and Navigation (SNE-TC-0491, SNE-TC-0492)', async ({ page }) => {
  62 |     await page.goto('/orders');
  63 |     
  64 |     // Click on the first order to view details
  65 |     // Could be a link wrapping the order or a "View Details" button
  66 |     const viewDetailsButton = page.getByRole('button', { name: /view details/i }).first()
  67 |       .or(page.locator('a[href^="/orders/"]').first());
  68 |       
  69 |     if (await viewDetailsButton.isVisible()) {
  70 |       await viewDetailsButton.click();
  71 |       
  72 |       // Ensure we navigated to order details
  73 |       await expect(page).toHaveURL(/.*\/orders\/.+/);
  74 |       
  75 |       // Verify Order Details elements
  76 |       await expect(page.getByText(/order id/i)).toBeVisible();
  77 |       await expect(page.getByText(/delivery address/i)).toBeVisible();
  78 |       
  79 |       // Navigate back to Orders list
  80 |       const backButton = page.getByRole('button', { name: /back/i }).or(page.getByRole('link', { name: /back/i }));
  81 |       if (await backButton.isVisible()) {
  82 |         await backButton.click();
  83 |         await expect(page).toHaveURL(/.*\/orders/);
  84 |       }
  85 |     }
  86 |   });
  87 | });
  88 | 
```