// Run after provider-http.js and provider-journey.mjs in the fresh provider drill.
// This journey records reviews only; the fixture worker does not execute them.
import { chromium, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { fixtureOtp } from '../backend/growth/fixture-mail.js';

const origin = new URL(process.env.GROWTH_URL || 'http://127.0.0.1:4328');
const password = process.env.DEMO_PASSWORD;
if (!['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) ||
    !origin.port || origin.port === '4317' || origin.username || origin.password ||
    !['http:', 'https:'].includes(origin.protocol))
  throw Error('A loopback provider fixture server is required');
if (process.env.NODE_ENV !== 'test' || process.env.GROWTH_PAYMENT_MODE !== 'provider_fixture' || !password)
  throw Error('NODE_ENV=test, GROWTH_PAYMENT_MODE=provider_fixture and DEMO_PASSWORD required');

const browser = await chromium.launch();
const errors = [];
const run = randomUUID();
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const click = (page, name) => page.getByRole('button', { name, exact: true }).last().click();
const read = async page => {
  const response = await page.request.get(new URL('/v1/state', origin).href);
  expect(response.ok()).toBe(true);
  return response.json();
};
const post = (page, action, data, key = randomUUID()) => page.request.post(new URL('/v1/' + action, origin).href, {
  headers: { 'X-Workspace': 'growth', 'Idempotency-Key': key }, data,
});
const access = data => ({
  plan: data.me.plan, ends: data.me.ends, revision: data.me.revision,
  billing_status: data.checkout.billing_status,
  intents: data.checkout.intents, settlements: data.checkout.settlements,
});
const requestCard = (page, id) => page.locator('[data-testid="billing-review-request"][data-review-id="' + id + '"]');
async function login(email, admin = false) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin.origin) return route.continue();
    errors.push('Outbound request blocked');
    return route.abort();
  });
  await page.goto(new URL("/app/", origin).href);
  await click(page, 'Sign in');
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=password]').fill(password);
  if (admin) await page.locator('[name=otp]').fill(await fixtureOtp(email));
  await click(page, 'Sign in');
  await expect(page.getByRole('status')).toContainText('Signed in');
  await click(page, admin ? 'Review' : 'Membership');
  return page;
}
async function submitReview(page, kind, reason, payment) {
  const label = kind === 'refund' ? 'Request refund review' : 'Request cancellation review';
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: label, exact: true }) }).first();
  await form.locator('[name=reason]').fill(reason);
  await expect(form.locator('[name=reason]')).toHaveAttribute('maxlength', '300');
  if (payment) await form.locator('[name=payment]').selectOption(payment);
  const sent = page.waitForRequest(request => new URL(request.url()).pathname === '/v1/provider_review_request' && request.method() === 'POST');
  await form.getByRole('button', { name: label, exact: true }).click();
  const request = await sent;
  const key = request.headers()['idempotency-key'];
  expect(key).toMatch(uuid);
  const body = request.postDataJSON();
  expect(body.kind).toBe(kind);
  expect(body.intent).toMatch(uuid);
  expect(body.reason).toBe(reason);
  if (kind === 'cancellation') expect(body).not.toHaveProperty('payment');
  else expect(body.payment).toBe(payment);
  await expect(page.getByRole('status')).toContainText(kind === 'refund' ? 'Refund review requested' : 'Cancellation review requested');
  const replay = await post(page, 'provider_review_request', body, key);
  expect(replay.ok()).toBe(true);
  const state = await read(page);
  const matches = state.checkout.requests.filter(row => row.reason === reason);
  expect(matches).toHaveLength(1);
  expect(matches[0]).toMatchObject({ kind, intent: body.intent, reason, state: 'pending' });
  await expect(requestCard(page, matches[0].id)).toContainText('Pending');
  return matches[0];
}
try {
  const owner = await login('owner@example.test');
  const vendor = await login('vendor@example.test');
  const packaging = await login('packaging@example.test');
  const beforeOwner = await read(owner);
  const beforeVendor = await read(vendor);
  const beforePackaging = await read(packaging);
  for (const data of [beforeOwner, beforeVendor, beforePackaging]) {
    expect(data.checkout.mode).toBe('provider_fixture');
    expect(Array.isArray(data.checkout.requests)).toBe(true);
    expect(data.checkout.requests.length).toBeLessThanOrEqual(25);
  }
  expect(beforeOwner.me.plan).toBe('Pro');
  expect(beforeVendor.me.plan).toBe('Pro');
  expect(beforePackaging.me.plan).toBe('Free');
  expect(beforeOwner.checkout.settlements.length).toBeGreaterThan(0);
  // The provider journey left one closed checkout here. Nobody paid it, so it has no review form.
  expect(beforePackaging.checkout.intents.map(row => row.state)).toEqual(['closed']);
  await expect(packaging.getByRole('button', { name: /Request (cancellation|refund) review/ })).toHaveCount(0);
  await expect(owner.getByText(/Requests and reviews alone do NOT stop renewals/).first()).toBeVisible();
  await expect(owner.getByText('Billing status: Active', { exact: true })).toBeVisible();
  await expect(owner.getByRole('heading', { name: 'Billing review requests · pending first', exact: true })).toBeVisible();
  await expect(owner.getByText('Payment confirmation can take a moment. Refresh membership to check the latest status.', { exact: true })).toBeVisible();
  const paymentOptions = owner.locator('[name=payment] option');
  for (const label of await paymentOptions.allTextContents()) {
    expect(label).toContain('Growth');
    expect(label).toContain('Paid access until');
    expect(label).not.toMatch(/pay_/);
  }
  const cancellation = await submitReview(owner, 'cancellation', 'Cancellation policy review ' + run);
  const refund = await submitReview(owner, 'refund', 'Refund policy review ' + run, beforeOwner.checkout.settlements[0].payment_id);
  const vendorRequest = await submitReview(vendor, 'cancellation', 'Other organization review ' + run);
  const foreign = await post(vendor, 'provider_review_request', {
    kind: 'cancellation', intent: cancellation.intent, reason: 'Foreign intent denial ' + run,
  });
  expect([403, 404]).toContain(foreign.status());
  const ownerDecide = await post(owner, 'provider_review_decide', { id: cancellation.id, note: 'Owner cannot review' });
  expect(ownerDecide.status()).toBe(403);
  expect(access(await read(owner))).toEqual(access(beforeOwner));
  expect(access(await read(vendor))).toEqual(access(beforeVendor));

  const admin = await login('admin@example.test', true);
  await expect(admin.getByRole('heading', { name: 'Pending billing reviews · oldest 25', exact: true })).toBeVisible();
  const global = await read(admin);
  expect(global.checkout.requests.every(row => row.state === 'pending')).toBe(true);
  expect(await admin.getByTestId('billing-review-request').evaluateAll(cards => cards.map(card => card.dataset.reviewId)))
    .toEqual(global.checkout.requests.map(row => row.id));
  expect(global.checkout.requests.length).toBeLessThanOrEqual(25);
  for (const request of [cancellation, refund, vendorRequest]) {
    expect(global.checkout.requests.some(row => row.id === request.id)).toBe(true);
    await expect(requestCard(admin, request.id)).toContainText(request.reason);
  }
  for (const request of [cancellation, refund]) {
    const card = requestCard(admin, request.id);
    const note = 'Policy review recorded; execution disabled ' + request.kind + ' ' + run;
    await card.getByLabel('Review note').fill(note);
    await expect(card.getByLabel('Review note')).toHaveAttribute('maxlength', '300');
    const submitted = admin.waitForRequest(req => new URL(req.url()).pathname === '/v1/provider_review_decide' && req.method() === 'POST');
    await card.getByRole('button', { name: 'Record review only', exact: true }).click();
    const decision = await submitted;
    expect(decision.postDataJSON()).toEqual({ id: request.id, note });
    expect(decision.headers()['idempotency-key']).toMatch(uuid);
    await expect(admin.getByRole('status')).toContainText('Review recorded only');
    await expect(requestCard(admin, request.id)).toHaveCount(0);
    expect((await read(admin)).checkout.requests.some(row => row.id === request.id)).toBe(false);
  }
  await click(owner, 'Refresh membership');
  for (const request of [cancellation, refund]) {
    await expect(requestCard(owner, request.id)).toContainText('Reviewed');
    const reviewed = (await read(owner)).checkout.requests.find(row => row.id === request.id);
    expect(reviewed.review_note).toContain('execution disabled');
    await expect(requestCard(owner, request.id)).toContainText(reviewed.review_note);
    await expect(requestCard(owner, request.id)).not.toContainText(request.id);
    expect(Number.isFinite(Date.parse(reviewed.reviewed))).toBe(true);
  }
  for (const [page, before, forbidden] of [
    [owner, beforeOwner, [vendorRequest.id]],
    [vendor, beforeVendor, [cancellation.id, refund.id]],
    [packaging, beforePackaging, [cancellation.id, refund.id, vendorRequest.id]],
  ]) {
    await click(page, 'Refresh membership');
    const after = await read(page);
    expect(access(after)).toEqual(access(before));
    expect(await page.getByTestId('billing-review-request').evaluateAll(cards => cards.map(card => card.dataset.reviewId)))
      .toEqual(after.checkout.requests.map(row => row.id));
    for (const id of forbidden) {
      expect(after.checkout.requests.some(row => row.id === id)).toBe(false);
      await expect(requestCard(page, id)).toHaveCount(0);
    }
    await expect(page.locator('a[href^="https://rzp.io"]')).toHaveCount(0);
  }
  expect((await read(vendor)).checkout.requests.find(row => row.id === vendorRequest.id).state).toBe('pending');
  expect(errors).toEqual([]);
  console.log('Lifecycle journey passed: review-only requests/replay, admin MFA/review, owner refresh, unchanged access and tenant isolation');
} finally {
  await browser.close();
}
