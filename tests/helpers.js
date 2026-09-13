import { expect } from '@playwright/test';
import { execSync } from 'node:child_process';

// Fast path for tests that need an authenticated account but don't care about
// exercising the registration UI itself: hits the API directly (register + the
// fixed-OTP verify), matching how the real UI's own registration flow leaves
// an account — verified, not just created — so pages gated on isVerified
// behave the same as they would for a real signup.
export async function registerAndGetToken(request, namePrefix) {
  const email = `${namePrefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}@example.com`;
  const phone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
  const res = await request.post('/api/auth/register', {
    data: { name: namePrefix, email, phone, password: 'Password123!' }
  });
  const body = await res.json();
  await request.post('/api/auth/verify', {
    headers: { Authorization: `Bearer ${body.token}` }, data: { otp: '0000' }
  });
  return { token: body.token, id: body.id, email, password: 'Password123!' };
}

// Full UI registration, for tests that need a real logged-in browser session
// (file inputs, client-side validation, navigation) rather than just an API
// token. Every spec file in this suite had its own copy of this before now.
export async function registerAndLoginViaUI(page, namePrefix) {
  const email = `${namePrefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}@example.com`;
  const phone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
  const password = 'Password123!';

  await page.goto('/auth');
  await page.getByRole('button', { name: /^Register$/i }).click();
  await page.getByLabel(/full name/i).fill(namePrefix);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/mobile number/i).fill(phone);
  await page.getByLabel(/^password$/i).fill(password);
  await page.getByLabel(/confirm password/i).fill(password);
  await page.getByRole('button', { name: /^Register$/i }).click();
  await page.getByLabel(/verification code/i).fill('0000');
  await page.getByRole('button', { name: /verify email/i }).click();
  await expect(page).toHaveURL('http://localhost:5173/');

  return { email, password, phone };
}

// For a session that only needs an already-registered account logged in via
// the real UI (registration itself already covered elsewhere).
export async function loginViaUI(page, email, password) {
  await page.goto('/auth');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/^password$/i).fill(password);
  await page.getByRole('main').getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL('http://localhost:5173/');
}

// pay_now/advance at checkout now go through a real (test-mode) Razorpay
// round-trip instead of completing instantly — E2E specs that click through
// to "Place Order" need this stubbed, or they'd hang waiting for a real
// checkout.js popup and fail without real Razorpay keys configured locally.
// Signature verification itself is covered by backend/tests/razorpay.p0.test.js;
// these specs are about the checkout UI flow, not gateway crypto — so the
// stubbed /verify call forwards to the existing, already-tested /pay endpoint
// so the order genuinely ends up paid, keeping every downstream assertion
// (paid status, cleared cart, timeline) honest rather than hand-faked.
export async function mockRazorpaySuccess(page) {
  await page.addInitScript(() => {
    window.Razorpay = function (options) {
      this.open = () => setTimeout(() => options.handler({
        razorpay_order_id: options.order_id,
        razorpay_payment_id: 'pay_e2e_mock',
        razorpay_signature: 'e2e-mock-signature'
      }), 50);
      this.on = () => {};
    };
  });
  await page.route('**/api/orders/*/razorpay/create', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ razorpayOrderId: 'order_e2e_mock', amount: 100, currency: 'INR', keyId: 'rzp_test_e2e_mock' })
    });
  });
  await page.route('**/api/orders/*/razorpay/verify', async (route) => {
    const req = route.request();
    const orderId = req.url().match(/orders\/([^/]+)\/razorpay\/verify/)[1];
    const { paymentMethod } = JSON.parse(req.postData());
    const payRes = await page.request.post(`http://localhost:5001/api/orders/${orderId}/pay`, {
      headers: { Authorization: req.headers()['authorization'] },
      data: { paymentMethod }
    });
    await route.fulfill({ status: payRes.status(), contentType: 'application/json', body: await payRes.text() });
  });
}

// Date-range filter tests need rows at known, different dates, but createdAt
// is server-set at insert time — the only way to get a genuinely old row is
// to move it after the fact, same pattern this suite already uses to promote
// a user to admin (frontend_p0.spec.js).
export function backdateOrderCreatedAt(orderId, daysAgo) {
  execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"Order\\" SET \\"createdAt\\"=NOW() - INTERVAL '${daysAgo} days' WHERE id='${orderId}';"`);
}

// Buffers, not fixture files on disk — the upload endpoint's fileFilter only
// checks the filename extension and the multipart field's declared Content-Type
// (see backend/middleware/uploadMiddleware.js), not the actual byte content, so
// a real JPEG/PDF signature isn't needed to exercise either the accept or the
// reject path. (That gap — no magic-byte verification — is itself a documented
// finding, not something these helpers are working around silently.)
export const makeFileBuffer = (sizeBytes = 1024) => Buffer.alloc(sizeBytes, 'a');

export const testFiles = {
  validJpg: { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: makeFileBuffer(2048) },
  validPdf: { name: 'quote.pdf', mimeType: 'application/pdf', buffer: makeFileBuffer(4096) },
  invalidTxt: { name: 'notes.txt', mimeType: 'text/plain', buffer: makeFileBuffer(512) },
  exactly10MB: { name: 'max-size.jpg', mimeType: 'image/jpeg', buffer: makeFileBuffer(10 * 1024 * 1024) },
  over10MB: { name: 'too-big.jpg', mimeType: 'image/jpeg', buffer: makeFileBuffer(10 * 1024 * 1024 + 1) },
};
