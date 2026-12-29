import test from 'node:test';
import assert from 'node:assert/strict';
import { checkoutConfig, readCheckout, prepareCheckout } from './provider-api.js';
const env = { NODE_ENV: 'test', GROWTH_PAYMENT_MODE: 'provider_fixture', RZP_WEBHOOK_SECRET: 'ab'.repeat(32) };
test('checkout configuration isolates offline mode and does not expose keys in state', async () => {
  assert.deepEqual(checkoutConfig({}), { mode: 'fixture', available: false });
  assert.throws(() => checkoutConfig({ ...env, NODE_ENV: 'production' }));
  assert.throws(() => checkoutConfig({ ...env, RZP_WEBHOOK_SECRET: '' }));
  const config = checkoutConfig(env);
  const noQuery = async () => assert.fail('Unexpected private feed read');
  for (const me of [null, { role: 'sales' }]) {
    const state = await readCheckout(noQuery, me, config);
    assert.deepEqual(state, { mode: 'provider_fixture', available: true, annual: false, intents: [], settlements: [], requests: [], billing_status: null });
    assert.ok(!JSON.stringify(state).includes(env.RZP_WEBHOOK_SECRET));
  }
});
test('checkout validation denies foreign fields, nonowners, missing keys and changed replay', async () => {
  const check = (ok, status = 400) => { if (!ok) throw Object.assign(Error('denied'), { status }); };
  const base = { body: { plan: 'Pro' }, me: { role: 'owner', kind: 'supplier', status: 'verified', org: 7, plan: 'Free' }, key: '12345678-1234-4234-8234-123456789abc', rows: async () => assert.fail('write'), one: async () => null, check, allow: ok => check(ok,403), conflict: ok => check(ok,409), config: checkoutConfig(env) };
  await assert.rejects(prepareCheckout({ ...base, me: { ...base.me, role: 'sales' } }), { status: 403 });
  for (const body of [{ plan: 'Free' }, { plan: 'Pro', org: 8 }, { plan: 'Pro', simulateFailure: true }])
    await assert.rejects(prepareCheckout({ ...base, body }), { status: 400 });
  await assert.rejects(prepareCheckout({ ...base, key: undefined }), { status: 400 });
  await assert.rejects(prepareCheckout({ ...base, one: async () => ({ plan: 'Scale' }) }), { status: 409 });
  await assert.rejects(prepareCheckout({ ...base, me: { ...base.me, plan: 'Pro' } }), { status: 409 });
});
test('payment heartbeat requires private owned paths and refuses symlinks', async () => {
  const { publishPaymentHealth } = await import('./payment-health.js');
  const { mkdtemp, readFile, symlink, unlink, rm } = await import('node:fs/promises');
  const dir = await mkdtemp('/tmp/growth-payment-health-');
  try {
    await publishPaymentHealth(dir);
    assert.equal(await readFile(dir + '/heartbeat','utf8'), 'ok\n');
    await unlink(dir + '/heartbeat');
    await symlink(dir + '/elsewhere', dir + '/heartbeat');
    await assert.rejects(publishPaymentHealth(dir));
    await assert.rejects(publishPaymentHealth('relative'));
  } finally { await rm(dir, { recursive: true, force: true }); }
});
