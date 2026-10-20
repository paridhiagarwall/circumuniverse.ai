import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';
import { getDevOtp } from './helpers.js';

// Several tests below intentionally register with the same fixed, pre-verified-valid
// number per country (phone has a unique constraint on User) — clean those rows up
// afterward so a second local run of this file doesn't collide with the first.
test.afterAll(() => {
  execSync(`psql -U paridhiagarwal -d sne_platform -c "DELETE FROM \\"User\\" WHERE email LIKE 'phoneval_%@example.com';"`);
});

// Country-aware mobile number validation — replaces the old single "10-15 digits for
// every country" rule (Auth.jsx) and the hand-maintained partial PHONE_LENGTHS map
// (Checkout.jsx) with libphonenumber-js, validated independently on both frontend and
// backend (backend/utils/phoneValidation.js).

function uniqueEmail(tag) {
  return `phoneval_${tag}_${Date.now()}_${Math.floor(Math.random() * 10000)}@example.com`;
}

test.describe('Phone validation — API layer (backend independently re-validates)', () => {
  const password = 'Password123!';

  test('Valid numbers for India, US, UK, UAE and Madagascar are all accepted', async ({ page }) => {
    const cases = [
      { country: 'IN', phone: '9876543210' },
      { country: 'US', phone: '4155552671' },
      { country: 'GB', phone: '07911123456' },
      { country: 'AE', phone: '501234567' },
      { country: 'MG', phone: '321234567' },
    ];
    for (const c of cases) {
      const res = await page.request.post('/api/auth/register', {
        data: { name: 'Valid Phone', email: uniqueEmail(c.country), phone: c.phone, phoneCountry: c.country, password }
      });
      expect(res.status(), `${c.country} ${c.phone} should be accepted`).toBe(201);
    }
  });

  test('Too few digits for India is rejected', async ({ page }) => {
    const res = await page.request.post('/api/auth/register', {
      data: { name: 'Bad', email: uniqueEmail('short'), phone: '987654321', phoneCountry: 'IN', password }
    });
    expect(res.status()).toBe(400);
  });

  test('Too many digits for India is rejected (the runaway-typing bug)', async ({ page }) => {
    const res = await page.request.post('/api/auth/register', {
      data: { name: 'Bad', email: uniqueEmail('long'), phone: '8888888888888888888', phoneCountry: 'IN', password }
    });
    expect(res.status()).toBe(400);
  });

  test('A valid-length India number is rejected under a different country context', async ({ page }) => {
    // 9876543210 is a valid Indian mobile, but not a valid UK number — the same digit
    // string must be judged by whichever country was actually selected.
    const res = await page.request.post('/api/auth/register', {
      data: { name: 'Bad', email: uniqueEmail('crosscountry'), phone: '9876543210', phoneCountry: 'GB', password }
    });
    expect(res.status()).toBe(400);
  });

  test('Alphabetic characters are rejected', async ({ page }) => {
    const res = await page.request.post('/api/auth/register', {
      data: { name: 'Bad', email: uniqueEmail('alpha'), phone: '98765ABCDE', phoneCountry: 'IN', password }
    });
    expect(res.status()).toBe(400);
  });

  test('Empty phone number is rejected', async ({ page }) => {
    const res = await page.request.post('/api/auth/register', {
      data: { name: 'Bad', email: uniqueEmail('empty'), phone: '', phoneCountry: 'IN', password }
    });
    expect(res.status()).toBe(400);
  });

  test('A number with a redundantly re-typed country code is normalized, not double-prefixed', async ({ page }) => {
    const email = uniqueEmail('dupcode');
    const res = await page.request.post('/api/auth/register', {
      data: { name: 'Dup Code', email, phone: '+919876500099', phoneCountry: 'IN', password }
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    // Stored value must be the clean 10-digit national number, never "91" + itself.
    expect(body.phone).toBe('9876500099');
  });

  test('phoneCountry is missing entirely (older/direct API caller) falls back to India rules', async ({ page }) => {
    const validForIndia = await page.request.post('/api/auth/register', {
      data: { name: 'No Country Field', email: uniqueEmail('nocountry-ok'), phone: '9876543211', password }
    });
    expect(validForIndia.status()).toBe(201);

    const invalidForIndia = await page.request.post('/api/auth/register', {
      data: { name: 'No Country Field', email: uniqueEmail('nocountry-bad'), phone: '415555', password }
    });
    expect(invalidForIndia.status()).toBe(400);
  });
});

test.describe('Phone validation — Checkout shipping address (previously had zero backend validation)', () => {
  const password = 'Password123!';

  async function registerAndLogin(page) {
    const email = uniqueEmail('checkout');
    const phone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
    await page.goto('/auth');
    await page.getByRole('button', { name: /^Form$/i }).click();
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('Checkout Phone User');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(/mobile number/i).fill(phone);
    await page.getByLabel(/^password$/i).fill(password);
    await page.getByLabel(/confirm password/i).fill(password);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill(await getDevOtp(email));
    await page.getByRole('button', { name: /verify email/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');
  }

  test('Order creation rejects a shipping mobile invalid for the selected shipping country', async ({ page }) => {
    await registerAndLogin(page);
    const token = await page.evaluate(() => localStorage.getItem('sne_token'));
    const headers = { Authorization: `Bearer ${token}` };
    const { products } = await (await page.request.get('/api/products', { headers })).json();
    const productId = products[0].id;

    const res = await page.request.post('/api/orders', {
      headers,
      data: {
        orderType: 'now',
        items: [{ type: 'product', productId, qty: 1 }],
        idempotencyKey: `phoneval-key-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        shippingAddress: { name: 'X', mobile: '9876543210', country: 'US', stateCode: 'CA', city: 'SF', pincode: '94102', address: '1 Main St' },
        paymentMethod: 'pay_now'
      }
    });
    expect(res.status()).toBe(400);
  });

  test('Order creation accepts a shipping mobile valid for the selected shipping country', async ({ page }) => {
    await registerAndLogin(page);
    const token = await page.evaluate(() => localStorage.getItem('sne_token'));
    const headers = { Authorization: `Bearer ${token}` };
    const { products } = await (await page.request.get('/api/products', { headers })).json();
    const productId = products[0].id;

    const res = await page.request.post('/api/orders', {
      headers,
      data: {
        orderType: 'now',
        items: [{ type: 'product', productId, qty: 1 }],
        idempotencyKey: `phoneval-key-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        shippingAddress: { name: 'X', mobile: '4155552671', country: 'US', stateCode: 'CA', city: 'SF', pincode: '94102', address: '1 Main St' },
        paymentMethod: 'pay_now'
      }
    });
    expect(res.status()).toBe(201);
  });
});

test.describe('Phone validation — Registration UI (country-aware, real-time)', () => {
  const password = 'Password123!';

  test('Placeholder updates to a real example number when the country changes', async ({ page }) => {
    await page.goto('/auth');
    await page.getByRole('button', { name: /^Form$/i }).click();
    await page.getByRole('button', { name: /^Register$/i }).click();
    const phoneInput = page.getByLabel(/mobile number/i);
    const indiaPlaceholder = await phoneInput.getAttribute('placeholder');
    expect(indiaPlaceholder).toMatch(/e\.g\. \d{10}/); // a real India example number, not a fixed hardcoded string

    await page.getByLabel('Country code').selectOption('US');
    const usPlaceholder = await phoneInput.getAttribute('placeholder');
    expect(usPlaceholder).not.toBe(indiaPlaceholder);
  });

  test('Typing too many digits shows an inline invalid message instead of silently accepting it', async ({ page }) => {
    await page.goto('/auth');
    await page.getByRole('button', { name: /^Form$/i }).click();
    await page.getByRole('button', { name: /^Register$/i }).click();
    const phoneInput = page.getByLabel(/mobile number/i);
    await phoneInput.fill('8888888888888888888');
    await phoneInput.blur();
    await expect(page.getByText(/enter a valid mobile number/i)).toBeVisible();
  });

  test('A valid number becomes invalid after switching to a country it does not fit, and vice versa', async ({ page }) => {
    await page.goto('/auth');
    await page.getByRole('button', { name: /^Form$/i }).click();
    await page.getByRole('button', { name: /^Register$/i }).click();
    const phoneInput = page.getByLabel(/mobile number/i);

    await phoneInput.fill('9876543210'); // valid for India (default)
    await phoneInput.blur();
    await expect(page.getByText(/✓ valid mobile number/i)).toBeVisible();

    await page.getByLabel('Country code').selectOption('GB');
    await expect(page.getByText(/enter a valid mobile number/i)).toBeVisible();
  });

  test('Full end-to-end registration with a non-Indian country succeeds and persists across refresh + re-login', async ({ page }) => {
    const email = uniqueEmail('e2e-us');
    await page.goto('/auth');
    await page.getByRole('button', { name: /^Form$/i }).click();
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('US Phone User');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Country code').selectOption('US');
    await page.getByLabel(/mobile number/i).fill('4155552672');
    await page.getByLabel(/^password$/i).fill(password);
    await page.getByLabel(/confirm password/i).fill(password);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill(await getDevOtp(email));
    await page.getByRole('button', { name: /verify email/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');

    const tokenBefore = await page.evaluate(() => localStorage.getItem('sne_token'));
    const meBefore = await page.request.get('/api/auth/me', { headers: { Authorization: `Bearer ${tokenBefore}` } });
    const bodyBefore = await meBefore.json();
    expect(bodyBefore.phone).toBe('4155552672');
    expect(bodyBefore.phoneCountry).toBe('US');

    await page.reload();
    await expect(page).toHaveURL('http://localhost:5173/');
    const tokenAfterReload = await page.evaluate(() => localStorage.getItem('sne_token'));
    const meAfterReload = await page.request.get('/api/auth/me', { headers: { Authorization: `Bearer ${tokenAfterReload}` } });
    expect((await meAfterReload.json()).phone).toBe('4155552672');

    // Logout opens an app-styled ConfirmDialog (not a native window.confirm())
    // — click the icon to open it, then its own confirm button to proceed.
    await page.locator('header').getByRole('button', { name: /logout|लॉग आउट/i }).first().click();
    await page.getByRole('alertdialog').getByRole('button', { name: /log out|लॉग आउट/i }).click();
    await expect(page).toHaveURL(/.*\/auth.*/);
    // A fresh landing on /auth resets to the chatbot ('Chat' mode) default —
    // the classic form needs 'Form' selected again, same as the first visit.
    await page.getByRole('button', { name: /^Form$/i }).click();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(/^password$/i).fill(password);
    await page.getByRole('main').getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');
    const tokenAfterRelogin = await page.evaluate(() => localStorage.getItem('sne_token'));
    const meAfterRelogin = await page.request.get('/api/auth/me', { headers: { Authorization: `Bearer ${tokenAfterRelogin}` } });
    const bodyAfterRelogin = await meAfterRelogin.json();
    expect(bodyAfterRelogin.phone).toBe('4155552672');
    expect(bodyAfterRelogin.phoneCountry).toBe('US');
  });
});
