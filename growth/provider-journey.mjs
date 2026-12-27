// Run separately against a fresh, isolated provider_fixture server.
// The server and its offline payment worker must share this test environment.
import { chromium, expect } from '@playwright/test';
import { createHmac, randomUUID } from 'node:crypto';

const origin = new URL(process.env.GROWTH_URL || 'http://127.0.0.1:4328');
const password = process.env.DEMO_PASSWORD;
const secret = process.env.RZP_WEBHOOK_SECRET;
if (!['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) ||
    !origin.port || origin.port === '4317' || origin.username || origin.password ||
    !['http:', 'https:'].includes(origin.protocol))
  throw Error('A loopback fixture server is required');
if (process.env.NODE_ENV !== 'test' || process.env.GROWTH_PAYMENT_MODE !== 'provider_fixture' ||
    process.env.RZP_ACCOUNT_ID !== 'acc_fixture' || !secret || !password)
  throw Error('NODE_ENV=test, provider_fixture, acc_fixture, fixture webhook secret and DEMO_PASSWORD required');
const browser = await chromium.launch();
const errors = [];
const click = (page, name) => page.getByRole('button', { name, exact: true }).last().click();
const state = async page => {
  const response = await page.request.get(new URL('/v1/state', origin).href);
  expect(response.ok()).toBe(true);
  return response.json();
};
async function login(email) {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  // Fail closed: even an accidental fixture link cannot make an outbound request.
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin.origin) return route.continue();
    errors.push('Outbound request blocked');
    return route.abort();
  });
  await page.goto(new URL("/app/", origin).href);
  await click(page, 'Sign in');
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=password]').fill(password);
  await click(page, 'Sign in');
  await expect(page.getByRole('status')).toContainText('Signed in');
  await click(page, 'Membership');
  return page;
}
async function refreshUntil(page, check) {
  await expect.poll(async () => {
    await click(page, 'Refresh membership');
    return check(await state(page));
  }, { timeout: 30000, intervals: [250, 500, 1000] }).toBe(true);
}
try {
  const owner = await login('vendor@example.test');
  const other = await login('packaging@example.test');
  const initial = await state(owner);
  expect(initial.checkout.mode).toBe('provider_fixture');
  expect(initial.checkout.available).toBe(true);
  expect(initial.checkout.intents).toEqual([]);
  const otherInitial = await state(other);
  expect(otherInitial.me.org).not.toBe(initial.me.org);
  expect(otherInitial.checkout.intents).toEqual([]);
  await expect(owner.getByText(/Offline provider fixture/)).toBeVisible();
  await expect(owner.getByRole('button', { name: /Refund|Renew|Cancel subscription|capture/i })).toHaveCount(0);
  const submitted = owner.waitForRequest(request => new URL(request.url()).pathname === '/v1/provider_checkout' && request.method() === 'POST');
  // The exact price shows before the checkout is prepared.
  await owner.getByRole('button', { name: 'Choose Growth' }).click();
  const preview = owner.getByRole('dialog', { name: 'Change to Growth' });
  await expect(preview).toContainText('₹1,499 a month');
  await preview.getByRole('button', { name: 'Prepare checkout' }).click();
  const request = await submitted;
  const body = request.postDataJSON();
  expect(body.plan).toBe('Pro');
  const requestKey = request.headers()['idempotency-key'];
  expect(requestKey).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i);
  await expect(owner.getByRole('status')).toContainText('Checkout preparation pending');
  const prepared = await state(owner);
  expect(prepared.checkout.intents).toHaveLength(1);
  const intent = prepared.checkout.intents[0];
  expect(intent.plan).toBe('Pro');
  expect(['pending', 'queued', 'working', 'ready']).toContain(intent.state);
  const replay = await owner.request.post(new URL('/v1/provider_checkout', origin).href, {
    headers: { 'X-Workspace': 'growth', 'Idempotency-Key': requestKey }, data: body,
  });
  expect(replay.ok()).toBe(true);
  expect((await state(owner)).checkout.intents.map(row => row.id)).toEqual([intent.id]);
  await refreshUntil(owner, data => data.checkout.intents.some(row => row.id === intent.id && row.state === 'ready'));
  // The worker can finish between the page load and the check above, so the page is refreshed again.
  await expect(async () => {
    await click(owner, 'Refresh membership');
    await expect(owner.getByTestId('checkout-intent')).toContainText('Checkout ready', { timeout: 1000 });
  }).toPass({ timeout: 15000 });
  await expect(owner.getByRole('button', { name: 'Choose Professional' })).toBeDisabled();
  await expect(owner.locator('a[href^="https://rzp.io"]')).toHaveCount(0);
  const ready = (await state(owner)).checkout.intents.find(row => row.id === intent.id);
  const suffix = intent.id.replaceAll('-', '');
  expect(ready.provider_id).toBe('sub_' + suffix);
  const now = Math.floor(Date.now() / 1000);
  // Signing and injection happen only in Node; the browser never receives the secret.
  const payload = JSON.stringify({ entity: 'event', account_id: 'acc_fixture',
    event: 'subscription.charged', created_at: now,
    payload: {
      subscription: { entity: { id: 'sub_' + suffix, plan_id: process.env.RZP_PRO_PLAN_ID || 'plan_fixturePro' } },
      payment: { entity: { id: 'pay_' + suffix, invoice_id: 'inv_' + suffix,
        amount: 149900, currency: 'INR', status: 'captured', captured: true, created_at: now } },
    },
  });
  const webhookPath = process.env.GROWTH_WEBHOOK_PATH || '/webhooks/razorpay';
  const webhookURL = new URL(webhookPath, origin);
  if (webhookURL.origin !== origin.origin) throw Error('Webhook must stay on fixture origin');
  const eventId = 'evt_' + randomUUID().replaceAll('-', '');
  const headers = { 'Content-Type': 'application/json', 'X-Razorpay-Event-Id': eventId,
    'X-Razorpay-Signature': createHmac('sha256', secret).update(payload).digest('hex') };
  const rejected = await fetch(webhookURL, { method: 'POST', redirect: 'error',
    headers: { ...headers, 'X-Razorpay-Signature': '0'.repeat(64) }, body: payload });
  expect(rejected.ok).toBe(false);
  expect((await state(owner)).checkout.settlements).toHaveLength(0);
  for (let delivery = 0; delivery < 2; delivery++) {
    const response = await fetch(webhookURL, { method: 'POST', redirect: 'error', headers, body: payload });
    expect(response.ok).toBe(true);
  }
  await refreshUntil(owner, data => data.me.plan === 'Pro' &&
    data.checkout.settlements.some(row => row.payment_id === 'pay_' + suffix));
  const paid = await state(owner);
  const settlement = paid.checkout.settlements.filter(row => row.payment_id === 'pay_' + suffix);
  expect(settlement).toHaveLength(1);
  expect(settlement[0]).toMatchObject({ plan: 'Pro', currency: 'INR' });
  expect(Number(settlement[0].amountminor)).toBe(149900);
  expect(Date.parse(settlement[0].period_end)).toBeGreaterThan(Date.now());
  await expect(owner.getByRole('heading', { name: 'Growth plan', exact: true })).toBeVisible();
  await expect(owner.getByTestId('checkout-settlement')).toContainText('paid');
  await expect(owner.getByRole('button', { name: 'Choose Professional' })).toBeDisabled();
  // An unpaid checkout can start over, and the plans open again.
  await other.getByRole('button', { name: 'Choose Professional' }).click();
  await other.getByRole('dialog').getByRole('button', { name: 'Prepare checkout' }).click();
  await refreshUntil(other, data => data.checkout.intents[0]?.state === 'ready');
  await expect(other.getByRole('button', { name: 'Choose Growth' })).toBeDisabled();
  await other.getByRole('button', { name: 'Start over', exact: true }).click();
  await other.getByRole('dialog', { name: 'Start over' }).getByRole('button', { name: 'Close this checkout' }).click();
  await expect(other.getByRole('status')).toContainText('Checkout closed');
  await expect(other.getByTestId('checkout-intent')).toContainText('Professional · Checkout closed');
  await expect(other.getByRole('button', { name: 'Choose Growth' })).toBeEnabled();
  const closed = (await state(other)).checkout.intents;
  expect(closed.map(row => row.state)).toEqual(['closed']);
  await click(other, 'Refresh membership');
  const foreign = await state(other);
  expect(foreign.checkout.intents).toEqual(closed);
  expect(foreign.checkout.settlements).toEqual(otherInitial.checkout.settlements);
  await expect(other.getByTestId('checkout-intent')).toHaveCount(1);
  expect(errors).toEqual([]);
  console.log('Provider journey passed: owner prepare/replay, ready, start over, signed webhook/replay, paid refresh, tenant isolation, offline links');
} finally {
  await browser.close();
}
