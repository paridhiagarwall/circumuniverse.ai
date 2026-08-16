# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.js >> Authentication Flow >> Successful Registration & OTP Verification (SNE-TC-0061, SNE-TC-0076)
- Location: tests/auth.spec.js:15:3

# Error details

```
ReferenceError: testPhone is not defined
```

# Page snapshot

```yaml
- generic [ref=e2]:
  - banner [ref=e3]:
    - generic [ref=e4]:
      - generic [ref=e6] [cursor=pointer]:
        - generic [ref=e7]: SNE
        - generic [ref=e8]: Platform
      - navigation [ref=e9]:
        - button "Dashboard" [ref=e10] [cursor=pointer]
        - button "Home" [ref=e11] [cursor=pointer]
        - button "Catalogue" [ref=e12] [cursor=pointer]
        - button "My Orders" [ref=e13] [cursor=pointer]
        - button "Help" [ref=e14] [cursor=pointer]
      - generic [ref=e15]:
        - button "हिन्दी" [ref=e16] [cursor=pointer]
        - button "Sign In" [ref=e21] [cursor=pointer]
        - button "Requirements" [ref=e22] [cursor=pointer]
  - main [ref=e24]:
    - generic [ref=e26]:
      - generic [ref=e27]:
        - heading "Create Account" [level=2] [ref=e28]
        - paragraph [ref=e29]: Register to start ordering
      - generic [ref=e30]:
        - generic [ref=e31]:
          - generic [ref=e32]: Full Name
          - textbox "Full Name" [ref=e33]:
            - /placeholder: Enter your name
            - text: Test User
        - generic [ref=e34]:
          - generic [ref=e35]: Mobile Number
          - textbox "Mobile Number" [ref=e36]:
            - /placeholder: e.g. 9876543210
        - generic [ref=e37]:
          - generic [ref=e38]: Email
          - textbox "Email" [active] [ref=e39]:
            - /placeholder: user@example.com
            - text: test_1786907225007_228@example.com
        - generic [ref=e40]:
          - generic [ref=e41]: Password
          - textbox "Password" [ref=e42]:
            - /placeholder: ••••••••
        - generic [ref=e43]:
          - generic [ref=e44]: Confirm Password
          - textbox "Confirm Password" [ref=e45]:
            - /placeholder: ••••••••
        - button "Register" [ref=e46] [cursor=pointer]
      - paragraph [ref=e48]:
        - text: Already have an account?
        - button "Sign In" [ref=e49] [cursor=pointer]
  - contentinfo [ref=e50]:
    - generic [ref=e51]:
      - generic [ref=e52]:
        - generic [ref=e53]:
          - generic [ref=e54]: SNE
          - generic [ref=e55]: SNE Platform
        - paragraph [ref=e56]: India's premier B2B sourcing platform for local shopkeepers and small businesses.
        - generic [ref=e57]:
          - link "Facebook" [ref=e58] [cursor=pointer]:
            - /url: "#"
          - link "Twitter" [ref=e59] [cursor=pointer]:
            - /url: "#"
          - link "Instagram" [ref=e60] [cursor=pointer]:
            - /url: "#"
      - generic [ref=e61]:
        - heading "Quick Links" [level=4] [ref=e62]
        - list [ref=e63]:
          - listitem [ref=e64]:
            - link "Home" [ref=e65] [cursor=pointer]:
              - /url: /
          - listitem [ref=e66]:
            - link "Catalogue" [ref=e67] [cursor=pointer]:
              - /url: /catalogue
          - listitem [ref=e68]:
            - link "Requirements" [ref=e69] [cursor=pointer]:
              - /url: /cart
          - listitem [ref=e70]:
            - link "My Orders" [ref=e71] [cursor=pointer]:
              - /url: /orders
          - listitem [ref=e72]:
            - link "Dashboard" [ref=e73] [cursor=pointer]:
              - /url: /analytics
      - generic [ref=e74]:
        - heading "Contact Us" [level=4] [ref=e75]
        - generic [ref=e76]:
          - generic [ref=e77]: +91 88751 37569
          - generic [ref=e81]: support@sne.in
          - generic [ref=e86]: Sector 62, Noida, UP 201309
      - generic [ref=e91]:
        - heading "Why SNE?" [level=4] [ref=e92]
        - generic [ref=e93]:
          - generic [ref=e94]:
            - generic [ref=e95]: ✓
            - generic [ref=e96]: Direct from manufacturers
          - generic [ref=e97]:
            - generic [ref=e98]: ✓
            - generic [ref=e99]: Rural & semi-urban delivery
          - generic [ref=e100]:
            - generic [ref=e101]: ✓
            - generic [ref=e102]: Order Now or for Later
          - generic [ref=e103]:
            - generic [ref=e104]: ✓
            - generic [ref=e105]: Hindi & English support
    - generic [ref=e106]:
      - paragraph [ref=e107]: © 2026 SNE Platform. All rights reserved.
      - generic [ref=e108]:
        - link "Privacy" [ref=e109] [cursor=pointer]:
          - /url: "#"
        - link "Terms" [ref=e110] [cursor=pointer]:
          - /url: "#"
        - link "Refund Policy" [ref=e111] [cursor=pointer]:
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
> 23 |     await page.getByLabel(/mobile number/i).fill(testPhone);
     |                                                  ^ ReferenceError: testPhone is not defined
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
  50 |     await expect(page).toHaveURL(/.*\/auth.*/);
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