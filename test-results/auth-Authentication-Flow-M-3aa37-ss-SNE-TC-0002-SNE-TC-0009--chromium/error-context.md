# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.js >> Authentication Flow >> Missing JWT / Protected Route Access (SNE-TC-0002, SNE-TC-0009)
- Location: tests/auth.spec.js:42:3

# Error details

```
Error: expect(page).toHaveURL(expected) failed

Expected pattern: /.*\/auth.*/
Received string:  "http://localhost:5173/cart"
Timeout: 5000ms

Call log:
  - Expect "toHaveURL" with timeout 5000ms
    14 × locator resolved to <html lang="en">…</html>
       - unexpected value "http://localhost:5173/cart"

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
  - button "Sign In"
  - button "Requirements"
- main:
  - heading "Your requirement list is empty" [level=1]
  - paragraph: Add products from our catalogue or submit a custom requirement.
  - button "Browse Products"
  - button "Custom Request"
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
  3  | test.describe('Authentication Flow', () => {
  4  |   let testEmail;
  5  |   const testPassword = 'Password123!';
  6  |   const devOtp = '0000';
  7  | 
  8  |   test.beforeEach(async ({ page }) => {
  9  |     testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
  10 |     let testPhone = Math.floor(1000000000 + Math.random() * 9000000000).toString();
  11 |     // Navigate to auth page before each test if not already there
  12 |     await page.goto('/auth');
  13 |   });
  14 | 
  15 |   test('Successful Registration & OTP Verification (SNE-TC-0061, SNE-TC-0076)', async ({ page }) => {
  16 |     // Switch to Register view
  17 |     // Using simple text locators as there might not be explicit buttons mapped
  18 |     await page.getByRole('button', { name: /^Register$/i }).click();
  19 |     
  20 |     // Fill in registration form
  21 |     await page.getByLabel(/full name/i).fill('Test User');
  22 |     await page.getByLabel('Email').fill(testEmail);
  23 |     await page.getByLabel(/mobile number/i).fill(testPhone);
  24 |     await page.getByLabel(/^password$/i).fill(testPassword);
  25 |     await page.getByLabel(/confirm password/i).fill(testPassword);
  26 |     
  27 |     // Submit registration
  28 |     await page.getByRole('button', { name: /^Register$/i }).click();
  29 | 
  30 |     // Verify we are on the OTP screen
  31 |     await expect(page.getByRole('heading', { name: /verify your email/i })).toBeVisible();
  32 | 
  33 |     // Fill in the development OTP
  34 |     await page.getByLabel(/verification code/i).fill(devOtp);
  35 |     await page.getByRole('button', { name: /verify email/i }).click();
  36 | 
  37 |     // Verify success message and redirection to home
  38 |     await expect(page.getByText(/email verified successfully/i)).toBeVisible();
  39 |     await expect(page).toHaveURL('http://localhost:5173/');
  40 |   });
  41 | 
  42 |   test('Missing JWT / Protected Route Access (SNE-TC-0002, SNE-TC-0009)', async ({ page, context }) => {
  43 |     // Clear any existing state
  44 |     await context.clearCookies();
  45 |     
  46 |     // Try to access cart directly without login
  47 |     await page.goto('/cart');
  48 |     
  49 |     // Should be redirected to auth
> 50 |     await expect(page).toHaveURL(/.*\/auth.*/);
     |                        ^ Error: expect(page).toHaveURL(expected) failed
  51 |   });
  52 | 
  53 |   test('Login & Logout (SNE-TC-0096, SNE-TC-0007)', async ({ page }) => {
  54 |     // Attempt login with wrong password first (SNE-TC-0097)
  55 |     await page.getByLabel('Email').fill(testEmail);
  56 |     await page.getByLabel(/^password$/i).fill('WrongPassword123!');
  57 |     await page.getByRole('button', { name: /sign in/i }).click();
  58 |     
  59 |     await expect(page.getByText(/email or password is incorrect/i)).toBeVisible();
  60 |     
  61 |     // Attempt valid login
  62 |     await page.getByLabel(/^password$/i).fill(testPassword);
  63 |     await page.getByRole('button', { name: /sign in/i }).click();
  64 |     
  65 |     // Verify successful redirection to home
  66 |     await expect(page).toHaveURL('http://localhost:5173/');
  67 |     
  68 |     // Test Logout session cleanup
  69 |     // We assume the logout button has a specific class or role. In TopBar it's a LogOut icon.
  70 |     // Try clicking the button inside the top bar
  71 |     await page.locator('header').getByRole('button').last().click(); // Fallback if no specific role
  72 |     
  73 |     // Should be back at auth (or auth overlay triggered, assume redirected for now)
  74 |     await expect(page).toHaveURL(/.*\/auth.*/);
  75 |     
  76 |     // Test Back navigation after logout (SNE-TC-0010)
  77 |     await page.goto('/'); // Try to go back directly
  78 |     await expect(page).toHaveURL(/.*\/auth.*/);
  79 |   });
  80 | });
  81 | 
```