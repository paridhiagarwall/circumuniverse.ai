import { test, expect } from '@playwright/test';

test.describe('Authentication Flow', () => {
  let testEmail;
  const testPassword = 'Password123!';
  const devOtp = '0000';

  test.beforeEach(async ({ page }) => {
    testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
    let testPhone = Math.floor(1000000000 + Math.random() * 9000000000).toString();
    // Navigate to auth page before each test if not already there
    await page.goto('/auth');
  });

  test('Successful Registration & OTP Verification (SNE-TC-0061, SNE-TC-0076)', async ({ page }) => {
    // Switch to Register view
    // Using simple text locators as there might not be explicit buttons mapped
    await page.getByRole('button', { name: /^Register$/i }).click();
    
    // Fill in registration form
    await page.getByLabel(/full name/i).fill('Test User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/mobile number/i).fill(testPhone);
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByLabel(/confirm password/i).fill(testPassword);
    
    // Submit registration
    await page.getByRole('button', { name: /^Register$/i }).click();

    // Verify we are on the OTP screen
    await expect(page.getByRole('heading', { name: /verify your email/i })).toBeVisible();

    // Fill in the development OTP
    await page.getByLabel(/verification code/i).fill(devOtp);
    await page.getByRole('button', { name: /verify email/i }).click();

    // Verify success message and redirection to home
    await expect(page.getByText(/email verified successfully/i)).toBeVisible();
    await expect(page).toHaveURL('http://localhost:5173/');
  });

  test('Missing JWT / Protected Route Access (SNE-TC-0002, SNE-TC-0009)', async ({ page, context }) => {
    // Clear any existing state
    await context.clearCookies();
    
    // Try to access cart directly without login
    await page.goto('/cart');
    
    // Should be redirected to auth
    await expect(page).toHaveURL(/.*\/auth.*/);
  });

  test('Login & Logout (SNE-TC-0096, SNE-TC-0007)', async ({ page }) => {
    // Attempt login with wrong password first (SNE-TC-0097)
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/^password$/i).fill('WrongPassword123!');
    await page.getByRole('button', { name: /sign in/i }).click();
    
    await expect(page.getByText(/email or password is incorrect/i)).toBeVisible();
    
    // Attempt valid login
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByRole('button', { name: /sign in/i }).click();
    
    // Verify successful redirection to home
    await expect(page).toHaveURL('http://localhost:5173/');
    
    // Test Logout session cleanup
    // We assume the logout button has a specific class or role. In TopBar it's a LogOut icon.
    // Try clicking the button inside the top bar
    await page.locator('header').getByRole('button').last().click(); // Fallback if no specific role
    
    // Should be back at auth (or auth overlay triggered, assume redirected for now)
    await expect(page).toHaveURL(/.*\/auth.*/);
    
    // Test Back navigation after logout (SNE-TC-0010)
    await page.goto('/'); // Try to go back directly
    await expect(page).toHaveURL(/.*\/auth.*/);
  });
});
