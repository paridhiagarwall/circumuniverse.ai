# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.js >> Authentication Flow >> Login & Logout (SNE-TC-0096, SNE-TC-0007)
- Location: tests/auth.spec.js:53:3

# Error details

```
Error: locator.click: Error: strict mode violation: getByRole('button', { name: /sign in/i }) resolved to 2 elements:
    1) <button class="items-center justify-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground rounded-md px-3 text-xs h-9 hidden md:flex font-bold">…</button> aka getByRole('banner').getByRole('button', { name: 'Sign In' })
    2) <button type="submit" class="w-full bg-[#0B5ED7] text-white py-3.5 rounded-lg font-bold text-lg hover:bg-[#083B8A] transition-colors shadow-sm mt-4">Sign In</button> aka getByRole('main').getByRole('button', { name: 'Sign In' })

Call log:
  - waiting for getByRole('button', { name: /sign in/i })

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
        - heading "Welcome back" [level=2] [ref=e28]
        - paragraph [ref=e29]: Sign in to your account
      - generic [ref=e30]:
        - generic [ref=e31]:
          - generic [ref=e32]: Email
          - textbox "Email" [ref=e33]:
            - /placeholder: user@example.com
            - text: test_1786907231017_698@example.com
        - generic [ref=e34]:
          - generic [ref=e35]: Password
          - textbox "Password" [active] [ref=e36]:
            - /placeholder: ••••••••
            - text: WrongPassword123!
        - button "Forgot Password?" [ref=e38] [cursor=pointer]
        - button "Sign In" [ref=e39] [cursor=pointer]
      - paragraph [ref=e41]:
        - text: Don't have an account?
        - button "Register" [ref=e42] [cursor=pointer]
  - contentinfo [ref=e43]:
    - generic [ref=e44]:
      - generic [ref=e45]:
        - generic [ref=e46]:
          - generic [ref=e47]: SNE
          - generic [ref=e48]: SNE Platform
        - paragraph [ref=e49]: India's premier B2B sourcing platform for local shopkeepers and small businesses.
        - generic [ref=e50]:
          - link "Facebook" [ref=e51] [cursor=pointer]:
            - /url: "#"
          - link "Twitter" [ref=e52] [cursor=pointer]:
            - /url: "#"
          - link "Instagram" [ref=e53] [cursor=pointer]:
            - /url: "#"
      - generic [ref=e54]:
        - heading "Quick Links" [level=4] [ref=e55]
        - list [ref=e56]:
          - listitem [ref=e57]:
            - link "Home" [ref=e58] [cursor=pointer]:
              - /url: /
          - listitem [ref=e59]:
            - link "Catalogue" [ref=e60] [cursor=pointer]:
              - /url: /catalogue
          - listitem [ref=e61]:
            - link "Requirements" [ref=e62] [cursor=pointer]:
              - /url: /cart
          - listitem [ref=e63]:
            - link "My Orders" [ref=e64] [cursor=pointer]:
              - /url: /orders
          - listitem [ref=e65]:
            - link "Dashboard" [ref=e66] [cursor=pointer]:
              - /url: /analytics
      - generic [ref=e67]:
        - heading "Contact Us" [level=4] [ref=e68]
        - generic [ref=e69]:
          - generic [ref=e70]: +91 88751 37569
          - generic [ref=e74]: support@sne.in
          - generic [ref=e79]: Sector 62, Noida, UP 201309
      - generic [ref=e84]:
        - heading "Why SNE?" [level=4] [ref=e85]
        - generic [ref=e86]:
          - generic [ref=e87]:
            - generic [ref=e88]: ✓
            - generic [ref=e89]: Direct from manufacturers
          - generic [ref=e90]:
            - generic [ref=e91]: ✓
            - generic [ref=e92]: Rural & semi-urban delivery
          - generic [ref=e93]:
            - generic [ref=e94]: ✓
            - generic [ref=e95]: Order Now or for Later
          - generic [ref=e96]:
            - generic [ref=e97]: ✓
            - generic [ref=e98]: Hindi & English support
    - generic [ref=e99]:
      - paragraph [ref=e100]: © 2026 SNE Platform. All rights reserved.
      - generic [ref=e101]:
        - link "Privacy" [ref=e102] [cursor=pointer]:
          - /url: "#"
        - link "Terms" [ref=e103] [cursor=pointer]:
          - /url: "#"
        - link "Refund Policy" [ref=e104] [cursor=pointer]:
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
  50 |     await expect(page).toHaveURL(/.*\/auth.*/);
  51 |   });
  52 | 
  53 |   test('Login & Logout (SNE-TC-0096, SNE-TC-0007)', async ({ page }) => {
  54 |     // Attempt login with wrong password first (SNE-TC-0097)
  55 |     await page.getByLabel('Email').fill(testEmail);
  56 |     await page.getByLabel(/^password$/i).fill('WrongPassword123!');
> 57 |     await page.getByRole('button', { name: /sign in/i }).click();
     |                                                          ^ Error: locator.click: Error: strict mode violation: getByRole('button', { name: /sign in/i }) resolved to 2 elements:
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