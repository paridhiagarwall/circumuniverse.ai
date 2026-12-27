// Offline boundaries only. No pg import, database connection or provider requests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { paymentConfig, paymentsTransaction } from './provider-integration.js';
import { processPaymentJobs } from './provider-worker.js';

const env = {
  NODE_ENV: 'test', GROWTH_PAYMENT_MODE: 'razorpay_test',
  RZP_PRO_PLAN_ID: 'plan_fixturePro', RZP_SCALE_PLAN_ID: 'plan_fixtureScale',
};
const role = {
  current_user: 'growth_payments', session_user: 'growth_payments',
  rolsuper: false, rolcreatedb: false, rolcreaterole: false, rolinherit: false,
  rolbypassrls: false, rolreplication: false, memberships: false,
};
function poolFixture(identity, rollbackFails = false) {
  const queries = []; let releases = 0;
  const db = {
    async query(sql) {
      queries.push(sql);
      if (sql.includes('from pg_roles')) return { rows: identity ? [identity] : [] };
      if (sql === 'rollback' && rollbackFails) throw Error('synthetic rollback failure');
      assert.ok(['begin', 'set local search_path=growth,pg_catalog', 'commit', 'rollback'].includes(sql));
      return { rows: [] };
    },
    release() { releases++; },
  };
  return { pool: { async connect() { return db; } }, queries, releases: () => releases };
}

test('payment config defaults disabled and denies production or other modes', () => {
  for (const candidate of [{}, { ...env, NODE_ENV: 'production' },
    { ...env, NODE_ENV: undefined }, { ...env, GROWTH_PAYMENT_MODE: undefined },
    { ...env, GROWTH_PAYMENT_MODE: 'razorpay_live' }])
    assert.throws(() => paymentConfig(candidate), { code: 'provider_disabled', status: 503 });
  for (const NODE_ENV of ['test', 'development'])
    assert.deepEqual(paymentConfig({ ...env, NODE_ENV }).plans, {
      Pro: { id: env.RZP_PRO_PLAN_ID, amount: 149900, days: 45 },
      Scale: { id: env.RZP_SCALE_PLAN_ID, amount: 399900, days: 45 },
    });
  const annual = { ...env, RZP_PRO_ANNUAL_PLAN_ID: 'plan_proYear', RZP_SCALE_ANNUAL_PLAN_ID: 'plan_scaleYear' };
  assert.equal(paymentConfig(annual).termsOf({ plan: 'Pro', cycle: 'annual' }).amount, 1798800);
  // Half a configuration, or one identifier for two terms, is refused.
  for (const id of [undefined, env.RZP_PRO_PLAN_ID])
    assert.throws(() => paymentConfig({ ...annual, RZP_SCALE_ANNUAL_PLAN_ID: id }), { code: 'provider_config_invalid' });
});

test('payment config rejects missing, malformed and duplicate plan IDs', () => {
  for (const key of ['RZP_PRO_PLAN_ID', 'RZP_SCALE_PLAN_ID'])
    for (const value of [undefined, '', '../plan', 'plan_', 'plan_bad/id', 'plan_bad\n'])
      assert.throws(() => paymentConfig({ ...env, [key]: value }), { code: 'provider_config_invalid', status: 503 });
  assert.throws(() => paymentConfig({ ...env, RZP_SCALE_PLAN_ID: env.RZP_PRO_PLAN_ID }), { code: 'provider_config_invalid' });
});

test('wrong identities, privileges and memberships roll back and release without work', async () => {
  const denied = [null, { ...role, current_user: 'growth_runtime' },
    { ...role, session_user: 'growth_runtime' },
    ...['rolsuper', 'rolcreatedb', 'rolcreaterole', 'rolinherit', 'rolbypassrls', 'rolreplication', 'memberships']
      .map(key => ({ ...role, [key]: true }))];
  for (const identity of denied) {
    const fixture = poolFixture(identity); let worked = false;
    await assert.rejects(paymentsTransaction(fixture.pool, async () => { worked = true; }),
      { code: 'payments_role_required', status: 503 });
    assert.equal(worked, false);
    assert.equal(fixture.queries.at(-1), 'rollback');
    assert.equal(fixture.queries.includes('commit'), false);
    assert.equal(fixture.releases(), 1);
  }
  const fixture = poolFixture({ ...role, current_user: 'growth_runtime' }, true);
  await assert.rejects(paymentsTransaction(fixture.pool, async () => assert.fail('work ran')),
    { code: 'payments_role_required' });
  assert.equal(fixture.releases(), 1);
});

test('authorized transaction commits; work failure rolls back and always releases', async () => {
  const success = poolFixture(role);
  assert.equal(await paymentsTransaction(success.pool, async () => 'fixture-result'), 'fixture-result');
  assert.equal(success.queries.at(-1), 'commit'); assert.equal(success.releases(), 1);
  const failed = poolFixture(role), error = Error('synthetic work failure');
  await assert.rejects(paymentsTransaction(failed.pool, async () => { throw error; }), value => value === error);
  assert.equal(failed.queries.at(-1), 'rollback'); assert.equal(failed.releases(), 1);
});

test('missing or incomplete provider client fails before any database access', async () => {
  let connections = 0;
  const pool = { async connect() { connections++; assert.fail('database access'); } };
  const fn = async () => assert.fail('provider call');
  const complete = { createTestSubscription: fn, fetchTestSubscription: fn, fetchTestPayment: fn, fetchTestInvoice: fn };
  const clients = [undefined, null, {}, ...Object.keys(complete).map(key => ({ ...complete, [key]: undefined }))];
  for (const client of clients)
    await assert.rejects(processPaymentJobs(pool, { env, client }), { code: 'provider_client_required', status: 503 });
  assert.equal(connections, 0);
});

test('standalone CLI fails closed even with synthetic enabled configuration', () => {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('./provider-worker.js', import.meta.url))], {
    env, encoding: 'utf8', timeout: 3000, maxBuffer: 4096,
  });
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr.trim(), 'provider_client_required');
});
