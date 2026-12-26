import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { getDevOtp } from './helpers.js';

test.describe('Authentication Flow', () => {
  let testEmail;
  let testPhone;
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page }) => {
    testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
    testPhone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
    // Navigate to auth page before each test if not already there
    await page.goto('/auth');
  });

  test('Successful Registration & OTP Verification (SNE-TC-0061, SNE-TC-0076)', async ({ page }) => {
    // Auth defaults to the signup chatbot ('Chat' mode) — the classic form
    // (Register/Sign In buttons, Email/Password fields) only renders once
    // 'Form' is selected.
    await page.getByRole('button', { name: /^Form$/i }).click();
    // Switch to Register view
    await page.getByRole('main').getByRole('button', { name: /^Register$/i }).click();

    // Fill in registration form
    await page.getByLabel(/full name/i).fill('Test User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/mobile number/i).fill(testPhone);
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByLabel(/confirm password/i).fill(testPassword);
    
    // Submit registration
    await page.getByRole('main').getByRole('button', { name: /^Register$/i }).click();

    // Verify we are on the OTP screen
    await expect(page.getByRole('heading', { name: /verify your email/i })).toBeVisible();

    // Fill in the real dev-logged OTP (generateOtp() is genuinely random,
    // not a fixed dev value — there is no '0000' backdoor).
    await page.getByLabel(/verification code/i).fill(await getDevOtp(testEmail));
    await page.getByRole('button', { name: /verify email/i }).click();

    // Verify redirection to home
    await expect(page).toHaveURL('http://localhost:5173/');
  });

  test('Registration rejects a weak password at the API layer (SNE-TC-0072, SNE-TC-0663, SNE-TC-0664)', async ({ page }) => {
    // Calling the API directly (bypassing the client-side check) must still be rejected
    const res = await page.request.post('/api/auth/register', {
      data: { name: 'Weak Pw User', email: testEmail, phone: testPhone, password: '123' }
    });
    expect(res.status()).toBe(400);
  });

  test('Missing JWT / Protected Route Access (SNE-TC-0002, SNE-TC-0009)', async ({ page, context }) => {
    // Clear any existing state
    await page.evaluate(() => localStorage.clear());
    await context.clearCookies();
    
    // Try to access orders directly without login
    await page.goto('/orders');
    
    // Wait for client side router to process
    await page.waitForTimeout(2000);
    
    // Should be redirected to auth
    await expect(page).toHaveURL(/.*\/auth.*/);
  });

  test('Login & Logout (SNE-TC-0096, SNE-TC-0007)', async ({ page }) => {
    // We must register the user first so they exist for login
    await page.getByRole('button', { name: /^Form$/i }).click();
    await page.getByRole('main').getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('Test User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/mobile number/i).fill(testPhone);
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByLabel(/confirm password/i).fill(testPassword);
    await page.getByRole('main').getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill(await getDevOtp(testEmail));
    await page.getByRole('button', { name: /verify email/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');

    // Logout
    // Logout opens an app-styled ConfirmDialog (not a native window.confirm())
    // — click the icon to open it, then its own confirm button to proceed.
    await page.locator('header').getByRole('button', { name: /logout|लॉग आउट/i }).first().click();
    await page.getByRole('alertdialog').getByRole('button', { name: /log out|लॉग आउट/i }).click();
    await expect(page).toHaveURL(/.*\/auth.*/);

    // A fresh landing on /auth resets to the chatbot ('Chat' mode) default —
    // the classic form needs 'Form' selected again, same as the first visit.
    await page.getByRole('button', { name: /^Form$/i }).click();

    // Attempt login with wrong password first (SNE-TC-0097)
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/^password$/i).fill('WrongPassword123!');
    await page.getByRole('main').getByRole('button', { name: /sign in/i }).click();
    
    await expect(page.getByText(/email or password is incorrect/i)).toBeVisible();
    
    // Attempt valid login
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByRole('main').getByRole('button', { name: /sign in/i }).click();
    
    // Verify successful redirection to home
    await expect(page).toHaveURL('http://localhost:5173/');
    
    // Test Logout session cleanup
    // We assume the logout button has a specific class or role. In TopBar it's a LogOut icon.
    // Try clicking the button inside the top bar
    // Logout opens an app-styled ConfirmDialog (not a native window.confirm())
    // — click the icon to open it, then its own confirm button to proceed.
    await page.locator('header').getByRole('button', { name: /logout|लॉग आउट/i }).first().click();
    await page.getByRole('alertdialog').getByRole('button', { name: /log out|लॉग आउट/i }).click();
    
    // Should be back at auth (or auth overlay triggered, assume redirected for now)
    await expect(page).toHaveURL(/.*\/auth.*/);
    
    // Test Back navigation to protected route after logout (SNE-TC-0010)
    await page.goto('/orders'); // Try to access protected route
    // Wait for client side router to process
    await page.waitForTimeout(2000);
    await expect(page).toHaveURL(/.*\/auth.*/);
  });

  test('Login is case-insensitive on email, and stored email is normalized to lowercase (bug fix regression)', async ({ page }) => {
    const mixedCaseEmail = testEmail.toUpperCase();

    const reg = await page.request.post('/api/auth/register', {
      data: { name: 'Case User', email: mixedCaseEmail, phone: testPhone, password: testPassword }
    });
    expect(reg.status()).toBe(201);
    const regBody = await reg.json();
    // Stored/returned email must be lowercase regardless of how it was submitted.
    expect(regBody.email).toBe(testEmail.toLowerCase());

    // Logging in with a THIRD, different casing must still succeed.
    const login = await page.request.post('/api/auth/login', {
      data: { email: `${testEmail.slice(0, 4).toUpperCase()}${testEmail.slice(4)}`, password: testPassword }
    });
    expect(login.status()).toBe(200);
  });

  test('Changing password invalidates previously issued JWTs (Q3 regression)', async ({ page }) => {
    const reg = await page.request.post('/api/auth/register', {
      data: { name: 'Token Version User', email: testEmail, phone: testPhone, password: testPassword }
    });
    const { token: oldToken } = await reg.json();

    // Old token works before the password change.
    const meBefore = await page.request.get('/api/auth/me', { headers: { Authorization: `Bearer ${oldToken}` } });
    expect(meBefore.status()).toBe(200);

    const newFixturePassword = `Test!9${randomUUID()}`;
    const changeRes = await page.request.put('/api/auth/change-password', {
      headers: { Authorization: `Bearer ${oldToken}` },
      data: { currentPassword: testPassword, newPassword: newFixturePassword }
    });
    expect(changeRes.status()).toBe(200);

    // The very token used to change the password must now be rejected.
    const meAfter = await page.request.get('/api/auth/me', { headers: { Authorization: `Bearer ${oldToken}` } });
    expect(meAfter.status()).toBe(401);

    // A fresh login with the new password must issue a working token.
    const login = await page.request.post('/api/auth/login', {
      data: { email: testEmail, password: newFixturePassword }
    });
    expect(login.status()).toBe(200);
    const { token: newToken } = await login.json();
    const meNew = await page.request.get('/api/auth/me', { headers: { Authorization: `Bearer ${newToken}` } });
    expect(meNew.status()).toBe(200);
  });

  test('Registration rejects an invalid mobile number at the API layer (bug fix regression)', async ({ page }) => {
    const tooShort = await page.request.post('/api/auth/register', {
      data: { name: 'Bad Phone User', email: testEmail, phone: '12345', password: testPassword }
    });
    expect(tooShort.status()).toBe(400);
  });

  test('Password fields have a show/hide toggle (UX improvement)', async ({ page }) => {
    await page.getByRole('button', { name: /^Form$/i }).click();
    await page.getByRole('main').getByRole('button', { name: /^Register$/i }).click();
    const passwordInput = page.locator('#auth-password');
    const confirmInput = page.locator('#auth-confirm');

    await expect(passwordInput).toHaveAttribute('type', 'password');
    await expect(confirmInput).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: 'Show password' }).first().click();
    await expect(passwordInput).toHaveAttribute('type', 'text');
    // Confirm-password field is independent — toggling one must not affect the other.
    await expect(confirmInput).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: 'Hide password' }).click();
    await expect(passwordInput).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: 'Show password' }).nth(1).click();
    await expect(confirmInput).toHaveAttribute('type', 'text');
    await expect(passwordInput).toHaveAttribute('type', 'password');
  });
});
