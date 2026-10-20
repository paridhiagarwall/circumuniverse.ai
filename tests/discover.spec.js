import { test, expect } from '@playwright/test';
import { registerAndLoginViaUI, getDevOtp } from './helpers.js';

// Creates a real second business (workspace) via the API — register as a
// business account, verify (createWorkspace requires isVerified), then
// create the workspace — so Discover has more than the single default
// tenant to search across.
async function createBusiness(request, namePrefix) {
  const email = `${namePrefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}@example.com`;
  const phone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
  const reg = await request.post('/api/auth/register', {
    data: { name: namePrefix, email, phone, password: 'Password123!', accountType: 'business' },
  });
  const { token } = await reg.json();
  const otp = await getDevOtp(email);
  await request.post('/api/auth/verify', { headers: { Authorization: `Bearer ${token}` }, data: { otp } });

  const name = `${namePrefix} Co ${Date.now()}`;
  const ws = await request.post('/api/workspaces', {
    headers: { Authorization: `Bearer ${token}` },
    data: { name },
  });
  if (!ws.ok()) throw new Error(`createBusiness failed: ${ws.status()} ${await ws.text()}`);
  return { name };
}

test.describe('Discover businesses', () => {
  test('a logged-out visitor with no store session lands on Discover at "/"', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /discover businesses/i })).toBeVisible();
    await expect(page.getByPlaceholder(/search businesses by name/i)).toBeVisible();
  });

  test('search narrows the list to a matching business', async ({ page, request }) => {
    const { name } = await createBusiness(request, 'discoverspec_search');
    await page.goto('/discover');
    await expect(page.getByText(name)).toBeVisible();
    await page.getByPlaceholder(/search businesses by name/i).fill('zzz_no_such_business_zzz');
    await expect(page.getByText(/no businesses found/i)).toBeVisible();
    await page.getByPlaceholder(/search businesses by name/i).fill(name);
    await expect(page.getByText(name)).toBeVisible();
  });

  test('clicking a business card goes to its storefront', async ({ page, request }) => {
    const { name } = await createBusiness(request, 'discoverspec_click');
    await page.goto('/discover');
    await page.getByPlaceholder(/search businesses by name/i).fill(name);
    await page.getByText(name).click();
    await expect(page).toHaveURL(/\/t\//);
    await expect(page.getByRole('heading', { name })).toBeVisible();
  });

  test('an already-logged-in user still sees Home at "/", not Discover', async ({ page }) => {
    await registerAndLoginViaUI(page, 'discoverspec_home');
    await expect(page).toHaveURL('http://localhost:5173/');
    await expect(page.getByRole('heading', { name: /discover businesses/i })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /categories/i })).toBeVisible();
  });
});
