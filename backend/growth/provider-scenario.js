// Private PostgreSQL only. Every provider request is an injected offline fixture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import pg from 'pg';
import { processPaymentJobs } from './provider-worker.js';
import { enqueueEvent } from './provider-integration.js';
if (process.env.NODE_ENV !== 'test' || !process.env.PGHOST?.startsWith('/tmp/') || process.env.PGDATABASE !== 'growth')
  throw Error('Private test database required');
const env = { NODE_ENV: 'test', GROWTH_PAYMENT_MODE: 'razorpay_test', RZP_PRO_PLAN_ID: 'plan_fixturePro', RZP_SCALE_PLAN_ID: 'plan_fixtureScale', RZP_PRO_ANNUAL_PLAN_ID: 'plan_fixtureProYear', RZP_SCALE_ANNUAL_PLAN_ID: 'plan_fixtureScaleYear' };
const options = { options: '-c search_path=growth', max: 2, connectionTimeoutMillis: 4000 };
const admin = new pg.Pool(options);
const payments = new pg.Pool({ ...options, user: 'growth_payments' });
const runtime = new pg.Pool({ ...options, user: 'growth_runtime' });
const one = async (sql, args = []) => (await admin.query(sql, args)).rows[0];
const uuid = () => randomUUID();
const external = prefix => prefix + '_' + randomBytes(10).toString('hex');
async function fixture(cycle = 'monthly') {
  const annual = cycle === 'annual', planId = annual ? env.RZP_PRO_ANNUAL_PLAN_ID : env.RZP_PRO_PLAN_ID, amount = annual ? 1798800 : 149900, days = annual ? 365 : 30;
  const org = await one("insert into organizations(name,city,kind,status) values($1,'Pune','supplier','verified') returning id", ['Provider ' + uuid()]);
  const member = await one("insert into members(email,hash,org,role) values($1,'disabled',$2,'owner') returning id", [uuid() + '@example.test', org.id]);
  const digest = randomBytes(32).toString('hex');
  await admin.query('insert into sessions(digest,member) values($1,$2)', [digest, member.id]);
  const id = uuid(), providerId = external('sub');
  await admin.query("insert into provider_intents(id,org,plan,client_key,provider_plan_id,cycle) values($1,$2,'Pro',$3,$4,$5)", [id, org.id, uuid(), planId, cycle]);
  const now = Math.floor(Date.now() / 1000), paymentId = external('pay'), invoiceId = external('inv');
  const records = {
    subscription: { id: providerId, plan_id: planId, notes: { intent: id }, status: 'active', current_start: now - 60, current_end: now + days * 86400 },
    payment: { id: paymentId, invoice_id: invoiceId, amount, currency: 'INR', status: 'captured', captured: true, created_at: now - 1 },
    invoice: { id: invoiceId, subscription_id: providerId, payment_id: paymentId, status: 'paid', amount_paid: amount, currency: 'INR' },
  };
  let posts = 0, failGet = false, createHook;
  const client = {
    async createTestSubscription() { posts++; if (createHook) await createHook(); return { providerId, url: 'https://rzp.io/i/fixture' }; },
    async fetchTestSubscription() { if (failGet) throw Object.assign(Error('synthetic timeout'), { code: 'timeout' }); return records.subscription; },
    async fetchTestPayment() { return records.payment; },
    async fetchTestInvoice() { return records.invoice; },
  };
  const event = () => ({ id: external('event'), bodyHash: createHash('sha256').update(uuid()).digest('hex'), event: 'subscription.charged', subscriptionId: providerId, paymentId, createdAt: now });
  return { org: org.id, digest, id, providerId, records, client, event, posts: () => posts, failGet: value => { failGet = value; }, createHook: value => { createHook = value; } };
}
async function run(f) { return processPaymentJobs(payments, { env, client: f.client }); }
async function runtimeTransaction(digest, work) {
  const db = await runtime.connect();
  try {
    await db.query('begin');
    await db.query("select set_config('growth.digest',$1,true)", [digest]);
    return await work(db);
  } finally { await db.query('rollback'); db.release(); }
}

test('private provider creation, replay, settlement, retries and tenant restrictions', async t => {
  try {
    const f = await fixture();
    assert.equal((await run(f)).ready, 1);
    const event = f.event();
    assert.deepEqual(await enqueueEvent(payments, event), { ok: true, replayed: false });
    assert.deepEqual(await enqueueEvent(payments, event), { ok: true, replayed: true });
    assert.equal((await enqueueEvent(payments, { ...event, id: external('event') })).replayed, true);
    await assert.rejects(enqueueEvent(payments, { ...event, bodyHash: 'a'.repeat(64) }), { status: 409 });
    // Unrelated products share the merchant account. Their objects are acknowledged and change nothing.
    const untouched = await one('select (select count(*)::int from provider_events) events,(select count(*)::int from provider_settlements) paid,(select sum(revision)::int from organizations) revisions');
    for (const foreign of [{ subscriptionId: external('sub') }, { subscriptionId: external('sub'), intent: uuid() },
      { event: 'refund.processed', subscriptionId: null, paymentId: external('pay') }, { ignored: true }])
      assert.deepEqual(await enqueueEvent(payments, { ...f.event(), ...foreign }), { ok: true, ignored: true });
    assert.deepEqual(await one('select (select count(*)::int from provider_events) events,(select count(*)::int from provider_settlements) paid,(select sum(revision)::int from organizations) revisions'), untouched);
    // Our own subscription, announced before its identifier is stored, is retried instead of dropped.
    const early = await fixture();
    await assert.rejects(enqueueEvent(payments, { ...early.event(), intent: early.id }), { status: 404 });
    await admin.query("update provider_intents set state='failed' where id=$1", [early.id]);
    assert.equal((await run(f)).settled, 1);
    assert.equal((await one('select plan from organizations where id=$1', [f.org])).plan, 'Pro');
    const earned = await one('select ends,revision from organizations where id=$1', [f.org]);
    await enqueueEvent(payments, f.event());
    assert.equal((await run(f)).settled, 0);
    assert.deepEqual(await one('select ends,revision from organizations where id=$1', [f.org]), earned);
    f.records.subscription.status = 'cancelled';
    await enqueueEvent(payments, { ...f.event(), event: 'subscription.cancelled', paymentId: null });
    assert.equal((await run(f)).ignored, 1);
    assert.deepEqual(await one('select ends,revision from organizations where id=$1', [f.org]), earned);
    // An annual payment gives one year. A monthly amount can never buy it.
    const yearly = await fixture('annual');
    await admin.query("update organizations set plan='Scale',trial=true,trial_started=now(),ends=now()+interval '5 days' where id=$1", [yearly.org]);
    await run(yearly);
    yearly.records.payment.amount = yearly.records.invoice.amount_paid = 149900;
    await enqueueEvent(payments, yearly.event());
    assert.equal((await run(yearly)).failed, 1);
    yearly.records.payment.amount = yearly.records.invoice.amount_paid = 1798800;
    await enqueueEvent(payments, yearly.event());
    assert.equal((await run(yearly)).settled, 1);
    const year = await one("select plan,cycle,trial,extract(day from ends-now())::int days from organizations where id=$1", [yearly.org]);
    assert.deepEqual([year.plan, year.cycle, year.trial, year.days >= 363], ['Pro', 'annual', false, true]);
    // A monthly subscription cannot claim a year of access.
    const long = await fixture();
    await run(long);
    long.records.subscription.current_end += 335 * 86400;
    await enqueueEvent(payments, long.event());
    assert.equal((await run(long)).failed, 1);
    const other = await fixture();
    await runtimeTransaction(f.digest, async db => {
      assert.deepEqual((await db.query('select id from provider_intents')).rows.map(r => r.id), [f.id]);
      assert.equal((await db.query('select count(*)::int n from provider_settlements')).rows[0].n, 1);
    });
    for (const [sql, args] of [
      ["update provider_intents set state='ready' where id=$1", [f.id]],
      ["insert into provider_intents(id,org,plan,client_key,provider_plan_id) values($1,$2,'Pro',$3,$4)", [uuid(), other.org, uuid(), env.RZP_PRO_PLAN_ID]],
      ['select * from provider_events', []],
      ["insert into provider_settlements(payment_id,intent,amountminor,currency,period_end) values($1,$2,149900,'INR',now())", [external('pay'), f.id]],
    ]) await assert.rejects(runtimeTransaction(f.digest, db => db.query(sql, args)), { code: '42501' });
    for (const sql of ['select hash from members', 'select * from sessions', 'select * from outbox'])
      await assert.rejects(payments.query(sql), { code: '42501' });
    // Other was queued only for an ownership check; process it before changing fixtures.
    assert.equal((await run(other)).ready, 1);
    await enqueueEvent(payments, other.event());
    other.failGet(true);
    assert.equal((await run(other)).queued, 1);
    const pending = await one('select state,attempts from provider_events where subscription_id=$1', [other.providerId]);
    assert.deepEqual(pending, { state: 'queued', attempts: 1 });
    other.failGet(false);
    await admin.query("update provider_events set next_attempt=now()-interval '1 second' where subscription_id=$1", [other.providerId]);
    assert.equal((await run(other)).settled, 1);
    await t.test('mismatched authoritative invoice rolls back entitlement and settlement', async () => {
      const bad = await fixture(); await run(bad);
      bad.records.invoice.amount_paid--;
      await enqueueEvent(payments, bad.event());
      assert.equal((await run(bad)).failed, 1);
      assert.equal((await one('select plan from organizations where id=$1', [bad.org])).plan, 'Free');
      assert.equal((await one('select count(*)::int n from provider_settlements where intent=$1', [bad.id])).n, 0);
    });
    await t.test('verification retries stop at five attempts; active cross-plan changes are rejected', async () => {
      const retry = await fixture(); await run(retry);
      await enqueueEvent(payments, retry.event()); retry.failGet(true);
      for (let attempt = 1; attempt <= 5; attempt++) {
        await admin.query("update provider_events set next_attempt=now()-interval '1 second' where subscription_id=$1", [retry.providerId]);
        const result = await run(retry);
        assert.equal(result[attempt < 5 ? 'queued' : 'failed'], 1);
      }
      assert.equal((await run(retry)).processed, 0);
      assert.deepEqual(await one('select state,attempts from provider_events where subscription_id=$1', [retry.providerId]), { state: 'failed', attempts: 5 });
      const cross = await fixture(); await run(cross);
      await admin.query("update organizations set plan='Scale',ends=now()+interval '30 days' where id=$1", [cross.org]);
      await enqueueEvent(payments, cross.event());
      assert.equal((await run(cross)).failed, 1);
      assert.equal((await one('select count(*)::int n from provider_settlements where intent=$1', [cross.id])).n, 0);
    });
    await t.test('historical invoices, renewal failures and delayed replay never invent or shorten access', async () => {
      const history = await fixture(); await run(history);
      const now = Math.floor(Date.now()/1000);
      const old = structuredClone(history.records);
      old.invoice.billing_start = now-60*86400;
      old.invoice.billing_end = now-30*86400;
      old.payment.created_at = now-59*86400;
      Object.assign(history.records,old);
      await enqueueEvent(payments,history.event());
      assert.equal((await run(history)).settled,1);
      assert.equal((await one('select plan from organizations where id=$1',[history.org])).plan,'Free');
      const fresh = structuredClone(old);
      fresh.invoice.id=external('inv'); fresh.payment.id=external('pay');
      fresh.payment.invoice_id=fresh.invoice.id; fresh.invoice.payment_id=fresh.payment.id;
      fresh.invoice.billing_start=now-86400; fresh.invoice.billing_end=now+29*86400;
      fresh.payment.created_at=now-1;
      Object.assign(history.records,fresh);
      await enqueueEvent(payments,{...history.event(),paymentId:fresh.payment.id});
      assert.equal((await run(history)).settled,1);
      const paid = await one('select ends,revision from organizations where id=$1',[history.org]);
      history.records.subscription.status='pending';
      await enqueueEvent(payments,{...history.event(),event:'subscription.pending',paymentId:null});
      assert.equal((await run(history)).ignored,1);
      assert.equal((await one('select provider_status from provider_intents where id=$1',[history.id])).provider_status,'pending');
      assert.deepEqual(await one('select ends,revision from organizations where id=$1',[history.org]),paid);
      Object.assign(history.records,old);
      await enqueueEvent(payments,history.event());
      assert.equal((await run(history)).settled,0);
      assert.deepEqual(await one('select ends,revision from organizations where id=$1',[history.org]),paid);
    });
    await t.test('observed refunds stop further entitlement grants pending policy review', async () => {
      const refund = await fixture(); await run(refund);
      refund.records.payment.amount_refunded=1;
      await enqueueEvent(payments,refund.event());
      assert.equal((await run(refund)).failed,1);
      assert.equal((await one('select review_required from provider_intents where id=$1',[refund.id])).review_required,true);
      assert.equal((await one('select plan from organizations where id=$1',[refund.org])).plan,'Free');
      assert.equal((await one('select count(*)::int n from provider_settlements where intent=$1',[refund.id])).n,0);
    });
    await t.test('a partial refund is recorded once and does not block the next renewal', async () => {
      const f = await fixture(); await run(f);
      await enqueueEvent(payments, f.event());
      assert.equal((await run(f)).settled, 1);
      const refund = { ...f.event(), event: 'refund.processed', subscriptionId: null };
      f.records.payment.amount_refunded = 50000;
      await enqueueEvent(payments, refund);
      await enqueueEvent(payments, { ...refund, id: external('event') });
      assert.equal((await run(f)).processed, 1);
      const row = () => one('select refundedminor::int,state from provider_refunds where payment_id=$1', [refund.paymentId]);
      assert.deepEqual(await row(), { refundedminor: 50000, state: 'open' });
      const held = await one('select plan,ends from organizations where id=$1', [f.org]);
      assert.equal(held.plan, 'Pro');
      // Next month is paid in full.
      const start = Math.floor(Date.now()/1000) - 60, next = structuredClone(f.records);
      Object.assign(next.payment, { id: external('pay'), invoice_id: external('inv'), amount_refunded: 0 });
      Object.assign(next.invoice, { id: next.payment.invoice_id, payment_id: next.payment.id, billing_start: start, billing_end: start + 44*86400 });
      Object.assign(f.records, next);
      await enqueueEvent(payments, { ...f.event(), paymentId: next.payment.id });
      assert.equal((await run(f)).settled, 1);
      assert.ok((await one('select ends from organizations where id=$1', [f.org])).ends > held.ends);
      // Ending the refunded month must not remove the later paid month.
      const reviewer = await one("with o as (insert into organizations(name,city,kind,status) values($1,'Pune','platform','verified') returning id) insert into members(email,hash,org,role) select $2,'disabled',id,'admin' from o returning id", ['Ops ' + uuid(), uuid() + '@example.test']);
      const digest = randomBytes(32).toString('hex');
      await admin.query('insert into sessions(digest,member) values($1,$2)', [digest, reviewer.id]);
      const decide = async (who, decision) => { const db = await runtime.connect(); try {
        await db.query('begin'); await db.query("select set_config('growth.digest',$1,true)", [who]);
        const { rows } = await db.query('select decide_refund($1,$2,$3) done', [refund.paymentId, decision, 'Synthetic review']); await db.query('commit'); return rows[0].done;
      } catch (error) { await db.query('rollback'); throw error; } finally { db.release(); } };
      await assert.rejects(decide(f.digest, 'kept'), { code: '42501' });
      assert.equal(await decide(digest, 'ended'), true);
      assert.equal(await decide(digest, 'ended'), false);
      assert.equal((await one('select plan from organizations where id=$1', [f.org])).plan, 'Pro');
      assert.equal((await one('select review_required from provider_intents where id=$1', [f.id])).review_required, false);
    });
    await t.test('grace runs from the unpaid period end and repeated failures never extend it', async () => {
      const f = await fixture(); await run(f);
      await enqueueEvent(payments, f.event()); await run(f);
      const { ends } = await one('select ends from organizations where id=$1', [f.org]);
      f.records.subscription.status = 'pending';
      const grace = [];
      for (let n = 0; n < 3; n++) {
        await enqueueEvent(payments, { ...f.event(), event: 'subscription.pending', paymentId: null }); await run(f);
        grace.push((await one('select grace_until from organizations where id=$1', [f.org])).grace_until.getTime());
      }
      assert.deepEqual(grace, Array(3).fill(ends.getTime() + 3*86400000));
      f.records.subscription.status = 'halted';
      await enqueueEvent(payments, { ...f.event(), event: 'subscription.halted', paymentId: null }); await run(f);
      const stopped = await one('select ends,grace_until from organizations where id=$1', [f.org]);
      assert.deepEqual(stopped, { ends, grace_until: null });
    });
    await t.test('a blocked checkout starts over, and a late payment on the old one waits for a person', async () => {
      const f = await fixture(); await run(f);
      const abandon = async (digest, id) => { const db = await runtime.connect(); try {
        await db.query('begin'); await db.query("select set_config('growth.digest',$1,true)", [digest]);
        const { rows } = await db.query('select abandon_intent($1) done', [id]); await db.query('commit'); return rows[0].done;
      } catch (error) { await db.query('rollback'); throw error; } finally { db.release(); } };
      const other = await fixture();
      assert.equal(await abandon(other.digest, f.id), false);
      await admin.query("update provider_intents set provider_status='active' where id=$1", [f.id]);
      assert.equal(await abandon(f.digest, f.id), false);
      await admin.query("update provider_intents set provider_status='halted' where id=$1", [f.id]);
      assert.equal(await abandon(f.digest, f.id), true);
      await enqueueEvent(payments, f.event());
      assert.equal((await run(f)).settled, 0);
      assert.equal((await one('select plan from organizations where id=$1', [f.org])).plan, 'Free');
      assert.equal((await one('select review_required from provider_intents where id=$1', [f.id])).review_required, true);
    });
    await t.test('an old status is checked again, and a settlement is an event', async () => {
      const f = await fixture(); await run(f);
      await enqueueEvent(payments, f.event()); await run(f);
      assert.equal((await one("select count(*)::int n from events where org=$1 and action='subscription_started'", [f.org])).n, 1);
      await admin.query("update provider_intents set checked=now()-interval '7 hours' where id=$1", [f.id]);
      f.records.subscription.status = 'cancelled'; await run(f);
      assert.deepEqual(await one('select state,provider_status from provider_intents where id=$1', [f.id]), { state: 'closed', provider_status: 'cancelled' });
    });
    await t.test('uncertain creation never repeats POST and stale recovery preserves successful binding', async () => {
      const ambiguous = await fixture();
      ambiguous.client.createTestSubscription = async () => { throw Object.assign(Error('synthetic timeout'), { uncertain: true }); };
      assert.equal((await run(ambiguous)).uncertain, 1);
      assert.equal((await run(ambiguous)).claimed, 0);
      const stale = await fixture();
      await admin.query("update provider_intents set state='working',claimed_at=now()-interval '11 minutes' where id=$1", [stale.id]);
      assert.equal((await run(stale)).claimed, 0);
      assert.equal((await one('select state from provider_intents where id=$1', [stale.id])).state, 'uncertain');
      assert.equal(stale.posts(), 0);
      const raced = await fixture();
      await admin.query("update provider_intents set created=now()-interval '1 day' where id=$1", [raced.id]);
      raced.createHook(async () => {
        const row = await one('select claimed_at from provider_intents where id=$1', [raced.id]);
        assert.ok(Date.now() - row.claimed_at.getTime() < 5000);
        // Model recovery during a suspended external operation. It cannot create a second claim.
        await admin.query("update provider_intents set state='uncertain' where id=$1", [raced.id]);
      });
      assert.equal((await run(raced)).ready, 1);
      assert.equal(raced.posts(), 1);
      assert.equal((await one('select provider_id from provider_intents where id=$1', [raced.id])).provider_id, raced.providerId);
      assert.equal((await run(raced)).claimed, 0);
    });
  } finally { await Promise.all([admin.end(), payments.end(), runtime.end()]); }
});
