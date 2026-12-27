// Offline only: injected pools/workers; no pg import or provider requests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runProviderWorker, main } from './provider-runner.js';
import { createProviderFixture, fixtureEnvironment } from './provider-fixture.js';

const env = { NODE_ENV: 'test', GROWTH_PAYMENT_MODE: 'provider_fixture' };
const actual = { NODE_ENV: 'development', GROWTH_PAYMENT_MODE: 'razorpay_test',
  GROWTH_PROVIDER_NETWORK: 'approved_test', RZP_TEST_KEY_ID: 'rzp_test_synthetic',
  RZP_TEST_KEY_SECRET: 'synthetic-only', RZP_WEBHOOK_SECRET: 'synthetic-only',
  RZP_ACCOUNT_ID: 'acc_fixture', RZP_PRO_PLAN_ID: 'plan_fixturePro', RZP_SCALE_PLAN_ID: 'plan_fixtureScale' };
const id = '12345678-1234-1234-1234-123456789abc';
const suffix = id.replaceAll('-', '');
const role = { current_user: 'growth_payments', session_user: 'growth_payments',
  rolsuper: false, rolcreatedb: false, rolcreaterole: false, rolinherit: false,
  rolbypassrls: false, rolreplication: false, memberships: false };
function fakePool(plan = 'Pro', identity = role, mode = 'provider_fixture') {
  const queries = []; let closed = 0, released = 0;
  const intent = { id, plan, provider_id: `sub_${suffix}`, provider_plan_id: `plan_fixture${plan}`,
    created: new Date('2026-12-26T00:00:00.999Z') };
  return { queries, intent, get closed() { return closed; }, get released() { return released; },
    async end() { closed++; }, async connect() { return {
      async query(sql, args) {
        queries.push({ sql, args });
        if (sql.startsWith('select mode from billing_settings')) return { rows: [{ mode }] };
        if (sql.includes('from pg_roles')) return { rows: identity ? [identity] : [] };
        if (sql.startsWith('select * from provider_intents')) return { rows: [intent] };
        assert.ok(['begin', 'set local search_path=growth,pg_catalog', 'commit', 'rollback'].includes(sql));
        return { rows: [] };
      }, release() { released++; },
    }; },
  };
}
const noCall = async () => assert.fail('unexpected adapter invocation');
const client = { createTestSubscription: noCall, fetchTestSubscription: noCall,
  fetchTestPayment: noCall, fetchTestInvoice: noCall };

test('default, production, unapproved network and invalid config reject and close', async () => {
  for (const candidate of [{}, { ...env, NODE_ENV: 'production' },
    { ...actual, GROWTH_PROVIDER_NETWORK: undefined }, { ...actual, RZP_TEST_KEY_ID: 'rzp_live_denied' }]) {
    const pool = fakePool();
    await assert.rejects(runProviderWorker({ pool, env: candidate, worker: noCall }));
    assert.equal(pool.closed, 1); assert.equal(pool.queries.length, 0);
  }
});
test('fixture normalizes a copy, reports a single pass and closes', async () => {
  const pool = fakePool(), reports = [], original = { ...env };
  const result = await runProviderWorker({ pool, env, report: value => reports.push(value),
    worker: async (received, options) => {
      assert.equal(received, pool);
      assert.equal(options.env.GROWTH_PAYMENT_MODE, 'razorpay_test');
      assert.equal(options.env.RZP_PRO_PLAN_ID, 'plan_fixturePro');
      assert.equal(options.env.RZP_ACCOUNT_ID, 'acc_fixture');
      assert.equal(typeof options.client.fetchTestInvoice, 'function');
      return { claimed: 0 };
    } });
  assert.deepEqual(env, original); assert.deepEqual(reports, [result]); assert.equal(pool.closed, 1);
});
test('actual test accepts an injected adapter only after validation', async () => {
  const pool = fakePool('Pro', role, 'razorpay_test');
  await runProviderWorker({ pool, env: actual, client, worker: async (_, options) => {
    assert.equal(options.client, client); return { claimed: 0 };
  } });
  assert.equal(pool.closed, 1);
  await assert.rejects(runProviderWorker({ pool: fakePool(), env: actual, client: {}, worker: noCall }),
    { code: 'provider_client_required' });
  await assert.rejects(runProviderWorker({ pool: fakePool(), env, client, worker: noCall }),
    { code: 'fixture_client_not_allowed' });
});
test('fixture requires explicit configuration and guarded call options', async () => {
  for (const candidate of [undefined, {}, actual, { ...env, NODE_ENV: 'production' }])
    assert.throws(() => createProviderFixture({ pool: fakePool(), env: candidate }));
  const fixture = createProviderFixture({ pool: fakePool(), env });
  await assert.rejects(fixture.createTestSubscription({ intent: id, plan: 'Pro' }));
  await assert.rejects(fixture.createTestSubscription({ intent: 'invalid', plan: 'Pro' }, { env: fixtureEnvironment(env) }));
});
test('fixture entities have exact IDs, timestamps, notes, amounts and read-only role checks', async () => {
  for (const plan of ['Pro', 'Scale']) {
    const pool = fakePool(plan), fixture = createProviderFixture({ pool, env });
    const options = { env: fixtureEnvironment(env) };
    assert.deepEqual(await fixture.createTestSubscription({ intent: id, plan }, options),
      { providerId: `sub_${suffix}`, url: 'https://rzp.io/i/fixture' });
    const sub = await fixture.fetchTestSubscription(`sub_${suffix}`, options);
    const payment = await fixture.fetchTestPayment(`pay_${suffix}`, options);
    const invoice = await fixture.fetchTestInvoice(`inv_${suffix}`, options);
    const time = Math.floor(pool.intent.created.getTime() / 1000);
    assert.deepEqual(sub, { id: `sub_${suffix}`, plan_id: `plan_fixture${plan}`, notes: { intent: id },
      status: 'active', current_start: time - 60, current_end: time + 30 * 86400 });
    assert.deepEqual(payment, { id: `pay_${suffix}`, invoice_id: `inv_${suffix}`, status: 'captured',
      captured: true, amount: plan === 'Pro' ? 149900 : 399900, currency: 'INR', created_at: time });
    assert.deepEqual(invoice, { id: `inv_${suffix}`, subscription_id: sub.id, payment_id: payment.id,
      status: 'paid', amount_paid: payment.amount, currency: 'INR' });
    assert.equal(pool.released, 3);
    assert.equal(pool.queries.filter(q => q.sql.startsWith('select * from provider_intents')).length, 3);
    assert.ok(pool.queries.filter(q => q.args).every(q => q.args[0] === sub.id));
  }
  const pool = fakePool('Pro', { ...role, current_user: 'growth_runtime' });
  await assert.rejects(createProviderFixture({ pool, env }).fetchTestSubscription(`sub_${suffix}`,
    { env: fixtureEnvironment(env) }), { code: 'payments_role_required' });
  assert.equal(pool.queries.at(-1).sql, 'rollback');
});
test('watch cancellation interrupts idle wait and does not start another pass', async () => {
  const controller = new AbortController(), pool = fakePool(); let calls = 0;
  const started = performance.now();
  await runProviderWorker({ pool, env, watch: true, signal: controller.signal,
    worker: async () => { calls++; setTimeout(() => controller.abort(), 10); return {}; } });
  assert.equal(calls, 1); assert.equal(pool.closed, 1);
  assert.ok(performance.now() - started < 500);
});
test('pre-aborted signal skips work; errors and hanging close still clean up', async () => {
  const controller = new AbortController(); controller.abort();
  const pool = fakePool();
  await runProviderWorker({ pool, env, signal: controller.signal, worker: noCall });
  assert.equal(pool.closed, 1);
  for (const options of [{ worker: async () => { throw Error('synthetic'); } },
    { worker: async () => ({}), report: () => { throw Error('synthetic'); } }]) {
    const pool = fakePool(); await assert.rejects(runProviderWorker({ pool, env, ...options }));
    assert.equal(pool.closed, 1);
  }
  const started = performance.now();
  await runProviderWorker({ pool: { connect: noCall, end: () => new Promise(() => {}) }, env,
    signal: controller.signal, worker: noCall });
  assert.ok(performance.now() - started < 800);
});
test('CLI database guards and arguments reject before pg import', async () => {
  const valid = { ...env, PGUSER: 'growth_payments', PGDATABASE: 'growth', PGHOST: 'localhost' };
  for (const candidate of [{ ...valid, PGUSER: 'growth_runtime' }, { ...valid, PGDATABASE: 'other' },
    { ...valid, PGHOST: '' }, { ...valid, DATABASE_URL: '' }, { ...valid, PGSERVICE: '' }])
    await assert.rejects(main({ env: candidate, argv: [] }), { code: 'provider_database_configuration' });
  await assert.rejects(main({ env: valid, argv: ['--unknown'] }), { code: 'provider_runner_arguments' });
});

test('database mode mismatch blocks both adapters before any job processing', async () => {
  for (const [configuration, stored] of [[env, 'razorpay_test'], [actual, 'provider_fixture']]) {
    const pool = fakePool('Pro', role, stored);
    await assert.rejects(runProviderWorker({ pool, env: configuration, ...(configuration === actual ? { client } : {}), worker: noCall }), { code: 'provider_database_mode' });
    assert.equal(pool.closed, 1);
    assert.equal(pool.queries.at(-1).sql, 'rollback');
  }
});
