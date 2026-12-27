// Offline fixtures only: every provider operation injects a fetcher.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { razorpayConfig, createTestSubscription, fetchTestSubscription, fetchTestPayment, fetchTestInvoice } from './razorpay-client.js';
import { verifyWebhook } from './razorpay-webhook.js';
const env = { GROWTH_PAYMENT_MODE: 'razorpay_test', RZP_TEST_KEY_ID: 'rzp_test_fixture', RZP_TEST_KEY_SECRET: 'synthetic-secret', RZP_WEBHOOK_SECRET: 'synthetic-webhook', RZP_ACCOUNT_ID: 'acc_fixture', RZP_PRO_PLAN_ID: 'plan_pro', RZP_SCALE_PLAN_ID: 'plan_scale' };
const subscription = { id: 'sub_fixture', status: 'created', plan_id: 'plan_pro', quantity: 1, total_count: 12, current_start: null, current_end: null, notes: { intent: 'intent_fixture', email: 'discard' }, short_url: 'https://rzp.io/i/fixture' };
const payment = { id: 'pay_fixture', status: 'captured', captured: true, amount: 149900, currency: 'INR', invoice_id: 'inv_fixture', created_at: 123 };
const invoice = { id: 'inv_fixture', subscription_id: subscription.id, payment_id: payment.id, status: 'paid', amount_paid: 149900, currency: 'INR' };
const response = (data, status = 200) => new Response(JSON.stringify(data), { status });
const plan = name => ({ id: env[name === 'Pro' ? 'RZP_PRO_PLAN_ID' : 'RZP_SCALE_PLAN_ID'], period: 'monthly', interval: 1, item: { currency: 'INR', amount: name === 'Pro' ? 149900 : 399900 } });
test('configuration defaults off, requires all values and rejects live key', () => {
  assert.throws(() => razorpayConfig({}), { code: 'disabled' });
  for (const key of Object.keys(env)) assert.throws(() => razorpayConfig({ ...env, [key]: '' }));
  assert.throws(() => razorpayConfig({ ...env, RZP_TEST_KEY_ID: 'rzp_live_fixture' }), { code: 'configuration' });
  assert.throws(() => razorpayConfig({ ...env, RZP_SCALE_PLAN_ID: 'plan_pro' }));
});
test('both plans checked before exact single POST; safe minimal result', async () => {
  for (const name of ['Pro','Scale']) {
    const calls = [];
    const result = await createTestSubscription({ intent: 'intent_fixture', plan: name }, { env, fetcher: async (url, options) => {
      calls.push(options.method);
      assert.equal(new URL(url).origin, 'https://api.razorpay.com');
      assert.equal(options.redirect, 'error'); assert.ok(options.signal);
      if (options.method === 'GET') return response(plan(name));
      assert.deepEqual(JSON.parse(options.body), { plan_id: plan(name).id, quantity: 1, total_count: 12, customer_notify: 0, notes: { intent: 'intent_fixture' } });
      return response({ ...subscription, plan_id: plan(name).id });
    } });
    assert.deepEqual(calls, ['GET','POST']);
    assert.deepEqual(result, { providerId: 'sub_fixture', url: subscription.short_url });
  }
});
test('plan mismatch prevents POST and invalid input prevents fetch', async () => {
  let calls = 0;
  const options = { env, fetcher: async () => { calls++; return response({ ...plan('Pro'), interval: 2 }); } };
  await assert.rejects(createTestSubscription({ intent: 'intent_fixture', plan: 'Pro' }, options), { code: 'plan', uncertain: false });
  assert.equal(calls, 1);
  await assert.rejects(fetchTestPayment('../secret', options), { code: 'input' }); assert.equal(calls, 1);
});
test('HTTP, transport and ambiguous creation errors sanitized, no retry', async () => {
  for (const [kind, uncertain] of [[400,false],[401,false],[429,false],[500,true],['transport',true],['json',true],['oversize',true],['url',true],['mismatch',true]]) {
    let posts = 0;
    const options = { env, fetcher: async (_, req) => {
      if (req.method === 'GET') return response(plan('Pro'));
      posts++;
      if (kind === 'transport') throw Error('private-provider-secret');
      if (kind === 'json') return new Response('{');
      if (kind === 'oversize') return new Response(' '.repeat(65537));
      if (kind === 'url') return response({ ...subscription, short_url: 'https://rzp.io.evil.test/i/a' });
      if (kind === 'mismatch') return response({ ...subscription, notes: { intent: 'other' } });
      return response({ error: 'private-provider-secret' }, kind);
    } };
    await assert.rejects(createTestSubscription({ intent: 'intent_fixture', plan: 'Pro' }, options), error => error.uncertain === uncertain && !JSON.stringify(error).includes('private-provider-secret'));
    assert.equal(posts, 1);
  }
});
test('fetch projections discard PII and reject malformed authoritative fields', async () => {
  for (const [fn, sample] of [[fetchTestSubscription,subscription],[fetchTestPayment,payment],[fetchTestInvoice,invoice]]) {
    const result = await fn(sample.id, { env, fetcher: async () => response({ ...sample, email: 'discard' }) });
    assert.equal(result.email, undefined); assert.equal(result.short_url, undefined);
    assert.equal(result.notes?.email, undefined);
    await assert.rejects(fn(sample.id, { env, fetcher: async () => response({ ...sample, id: 'wrong' }) }), { code: 'response' });
  }
  await assert.rejects(fetchTestPayment(payment.id, { env, fetcher: async () => response({ ...payment, amount: '149900' }) }), { code: 'response' });
});
const eventBody = (event = 'subscription.charged') => ({ entity: 'event', account_id: env.RZP_ACCOUNT_ID, event, created_at: 123, payload: { subscription: { entity: subscription }, payment: { entity: payment } } });
const signed = data => {
  const raw = Buffer.from(JSON.stringify(data));
  return { raw, headers: { 'x-razorpay-signature': createHmac('sha256', env.RZP_WEBHOOK_SECRET).update(raw).digest('hex'), 'x-razorpay-event-id': 'fixture_event' } };
};
test('webhook verifies seven events and omits raw data', () => {
  for (const suffix of ['charged','pending','halted','cancelled','completed','activated','authenticated']) {
    const data = eventBody(`subscription.${suffix}`);
    if (suffix !== 'charged') delete data.payload.payment;
    const { raw, headers } = signed(data);
    const result = verifyWebhook(raw, headers, env);
    assert.deepEqual(Object.keys(result), ['id','bodyHash','event','subscriptionId','paymentId','createdAt']);
    assert.equal(result.paymentId, suffix === 'charged' ? payment.id : null);
    assert.match(result.bodyHash, /^[a-f0-9]{64}$/);
  }
});
test('webhook rejects tampering, wrong account, unsupported events, IDs and numeric coercion', () => {
  const sample = signed(eventBody());
  assert.throws(() => verifyWebhook(Buffer.concat([sample.raw, Buffer.from(' ')]), sample.headers, env));
  assert.throws(() => verifyWebhook(Buffer.alloc(200 * 1024 + 1), sample.headers, env));
  assert.throws(() => verifyWebhook(sample.raw, { ...sample.headers, 'x-razorpay-signature': 'bad' }, env));
  const changes = [d => d.account_id = 'acc_other', d => d.event = 'payment.captured', d => d.created_at = '123', d => d.payload.subscription.entity = { ...subscription, id: '../x' }, d => d.payload.payment.entity = { ...payment, amount: '149900' }, d => delete d.payload.payment];
  for (const change of changes) { const d = eventBody(); change(d); const s = signed(d); assert.throws(() => verifyWebhook(s.raw, s.headers, env), { code: 'webhook' }); }
});
test('deadline includes stalled response and marks POST uncertain', async () => {
  await assert.rejects(createTestSubscription({ intent: 'intent_fixture', plan: 'Pro' }, { env, fetcher: async (_, req) => req.method === 'GET' ? response(plan('Pro')) : new Promise(() => {}) }), { code: 'timeout', uncertain: true });
});
