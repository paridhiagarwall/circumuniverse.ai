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
  const { workspace, token: workspaceToken } = await ws.json();
  return { name, slug: workspace.slug, ownerToken: workspaceToken };
}

// Adds one real catalogue product to a business created by createBusiness,
// using its owner's token (same account, now scoped to that workspace).
async function addProduct(request, ownerToken, productName) {
  const cat = await request.post('/api/categories', {
    headers: { Authorization: `Bearer ${ownerToken}` },
    data: { nameEn: 'Test Category', nameHi: 'टेस्ट श्रेणी', icon: '📦' },
  });
  if (!cat.ok()) throw new Error(`addProduct: category failed: ${cat.status()} ${await cat.text()}`);
  const category = await cat.json();
  const sub = await request.post(`/api/categories/${category.id}/subcategories`, {
    headers: { Authorization: `Bearer ${ownerToken}` },
    data: { nameEn: 'Test Subcategory', nameHi: 'टेस्ट उप-श्रेणी' },
  });
  if (!sub.ok()) throw new Error(`addProduct: subcategory failed: ${sub.status()} ${await sub.text()}`);
  const subcategory = await sub.json();
  const prod = await request.post('/api/products', {
    headers: { Authorization: `Bearer ${ownerToken}` },
    data: { nameEn: productName, nameHi: 'टेस्ट प्रोडक्ट', categoryId: category.id, subcategoryId: subcategory.id, price: 99 },
  });
  if (!prod.ok()) throw new Error(`addProduct: product failed: ${prod.status()} ${await prod.text()}`);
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

  test('an already-logged-in buyer who discovers a new business can add its product to cart (auto-joins)', async ({ page, request }) => {
    const { name, slug, ownerToken } = await createBusiness(request, 'discoverspec_e2e');
    const productName = `E2E Test Widget ${Date.now()}`;
    await addProduct(request, ownerToken, productName);

    await registerAndLoginViaUI(page, 'discoverspec_buyer');
    await page.goto('/discover');
    await page.getByPlaceholder(/search businesses by name/i).fill(name);
    await page.getByText(name).click();
    await expect(page).toHaveURL(new RegExp(`/t/${slug}`));

    await page.goto('/catalogue');
    const card = page.getByTestId('product-card').filter({ hasText: productName });
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: /add to cart/i }).click();

    // Addition succeeded (no thrown/alerted error) and the stepper appears,
    // proving the auto-join + cart POST both went through for this new tenant.
    await expect(card.getByText('1', { exact: true })).toBeVisible();

    const token = await page.evaluate(() => localStorage.getItem('sne_token'));
    const cartRes = await page.request.get('/api/cart', { headers: { Authorization: `Bearer ${token}` } });
    const cartItems = await cartRes.json();
    expect(cartItems.some((i) => i.nameEn === productName)).toBe(true);
  });
});
