import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHmac } from 'node:crypto';
import pg from 'pg';
if (process.env.NODE_ENV !== 'test' || process.env.GROWTH_PAYMENT_MODE !== 'provider_fixture' || !process.env.PGHOST?.startsWith('/tmp/') || process.env.PGDATABASE !== 'growth') throw Error('Private provider fixture required');
const url = process.env.GROWTH_URL;
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url)) throw Error('Local fixture URL required');
function client() {
  let cookie = '';
  return async (action, body, expected = 200, key) => {
    const res = await fetch(url + '/v1/' + action, { method: body ? 'POST' : 'GET', headers: { cookie, 'Content-Type': 'application/json', 'X-Workspace': 'growth', ...(key ? { 'Idempotency-Key': key } : {}) }, body: JSON.stringify(body) });
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    const result = await res.json(); assert.equal(res.status, expected, JSON.stringify(result)); return result;
  };
}
async function until(work, predicate) {
  for (let i = 0; i < 60; i++) { const value = await work(); if (predicate(value)) return value; await new Promise(r => setTimeout(r, 100)); }
  assert.fail('Fixture worker did not finish');
}
const webhook = async (body, eventId = randomUUID(), signature) => {
  const raw = JSON.stringify(body);
  const res = await fetch(url + '/webhooks/razorpay', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-razorpay-event-id': eventId, 'x-razorpay-signature': signature || createHmac('sha256', process.env.RZP_WEBHOOK_SECRET).update(raw).digest('hex') }, body: raw });
  return { status: res.status, body: await res.json() };
};
test('HTTP checkout is owned, idempotent, queued, signed and independently settled', async () => {
  const owner = client(), vendor = client(), sales = client(), anon = client();
  await anon('provider_checkout', { plan: 'Pro' }, 401, randomUUID());
  await owner('login', { email: 'owner@example.test', password: process.env.DEMO_PASSWORD });
  await vendor('login', { email: 'vendor@example.test', password: process.env.DEMO_PASSWORD });
  await sales('login', { email: 'sales@example.test', password: process.env.DEMO_PASSWORD });
  await sales('provider_checkout', { plan: 'Pro' }, 403, randomUUID());
  await owner('provider_checkout', { plan: 'Pro' }, 400);
  await owner('provider_checkout', { plan: 'Pro', org: 999 }, 400, randomUUID());
  await owner('provider_checkout', { plan: 'Free' }, 400, randomUUID());
  const key = randomUUID(), first = await owner('provider_checkout', { plan: 'Pro' }, 200, key);
  const repeated = await owner('provider_checkout', { plan: 'Pro' }, 200, key);
  assert.equal(repeated.id, first.id); assert.equal(repeated.replayed, true);
  await owner('provider_checkout', { plan: 'Scale' }, 409, key);
  await owner('provider_checkout', { plan: 'Pro' }, 409, randomUUID());
  assert.equal((await vendor('state')).checkout.intents.length, 0);
  assert.equal((await sales('state')).checkout.intents.length, 0);
  const state = await until(() => owner('state'), s => s.checkout.intents[0]?.state === 'ready');
  assert.equal(state.me.plan, 'Free');
  const intent = state.checkout.intents[0], suffix = intent.id.replaceAll('-', '');
  const body = { entity: 'event', account_id: 'acc_fixture', event: 'subscription.charged', created_at: Math.floor(Date.now() / 1000), payload: {
    subscription: { entity: { id: 'sub_' + suffix, plan_id: 'plan_fixturePro' } },
    payment: { entity: { id: 'pay_' + suffix, status: 'captured', captured: true, amount: 149900, currency: 'INR', created_at: Math.floor(Date.now() / 1000) } },
  } };
  const eventId = randomUUID();
  const originRejected = await fetch(url + '/webhooks/razorpay', { method: 'POST', headers: { Origin: 'https://foreign.example', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal(originRejected.status, 403);
  assert.equal((await webhook(body, eventId, '0'.repeat(64))).status, 400);
  assert.equal((await webhook({ ...body, account_id: 'acc_wrong' })).status, 400);
  const good = await webhook(body, eventId); assert.equal(good.status, 200); assert.equal(good.body.replayed, false);
  assert.equal((await webhook(body, eventId)).body.replayed, true);
  assert.equal((await webhook(body)).body.replayed, true);
  assert.equal((await webhook({ ...body, created_at: body.created_at + 1 }, eventId)).status, 409);
  const paid = await until(() => owner('state'), s => s.me.plan === 'Pro');
  assert.equal(paid.checkout.settlements.length, 1);
  assert.equal(paid.checkout.settlements[0].amountminor, '149900');
  assert.equal((await vendor('state')).me.plan, 'Free');
  await owner('billing', { plan: 'Scale', revision: paid.me.revision }, 409);
  await owner('reconcile', {}, 409);
  const admin = new pg.Pool({ options: '-c search_path=growth' });
  const runtime = new pg.Pool({ user: 'growth_runtime', options: '-c search_path=growth' });
  try {
    for (const column of ['plan','ends','revision']) {
      const result = await admin.query("select has_column_privilege('growth_runtime','growth.organizations',$1,'UPDATE') allowed", [column]);
      assert.equal(result.rows[0].allowed, false);
    }
    await assert.rejects(runtime.query("update organizations set plan='Scale'"), { code: '42501' });
    const digest = (await admin.query("select s.digest from sessions s join members m on m.id=s.member where m.email='owner@example.test' order by s.expires desc limit 1")).rows[0].digest;
    const db = await runtime.connect();
    try {
      await db.query('begin');
      await db.query("select set_config('growth.digest',$1,true)", [digest]);
      await db.query("create temporary table billing_settings(singleton boolean,mode text)");
      await db.query("insert into pg_temp.billing_settings values(true,'fixture')");
      await db.query("create temporary table members(id int,org int,role text,disabled boolean)");
      await db.query("create temporary table sessions(digest text,member int,expires timestamptz)");
      await db.query("insert into pg_temp.members values(999999,999999,'admin',false)");
      await db.query("insert into pg_temp.sessions values($1,999999,now()+interval '1 day')",[digest]);
      assert.equal((await db.query('select growth.actor_role() role')).rows[0].role, 'owner');
      await assert.rejects(db.query("select apply_fixture_entitlement(0,false,'Scale',false)"), { code: '42501' });
    } finally { await db.query('rollback'); db.release(); }
    await assert.rejects(runtime.query("update billing_settings set mode='fixture'"), { code: '42501' });
  } finally { await Promise.all([admin.end(),runtime.end()]); }
});
