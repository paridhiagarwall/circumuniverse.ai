import { randomUUID } from 'node:crypto';
import { razorpayConfig } from './razorpay-client.js';
const modes = new Set(['fixture','provider_fixture','razorpay_test']);
export function checkoutConfig(env = process.env) {
  const mode = env.GROWTH_PAYMENT_MODE || 'fixture';
  if (!modes.has(mode) || (mode !== 'fixture' && !['development','test'].includes(env.NODE_ENV))) throw Error('Invalid local payment configuration');
  if (mode === 'fixture') return { mode, available: false };
  if (mode === 'provider_fixture') {
    if (!/^[a-f0-9]{64}$/i.test(env.RZP_WEBHOOK_SECRET || '')) throw Error('Set a random private fixture webhook secret');
    const verifyEnv = { NODE_ENV: env.NODE_ENV, GROWTH_PAYMENT_MODE: 'razorpay_test', RZP_TEST_KEY_ID: 'rzp_test_fixture', RZP_TEST_KEY_SECRET: 'offline-fixture-only', RZP_WEBHOOK_SECRET: env.RZP_WEBHOOK_SECRET, RZP_ACCOUNT_ID: 'acc_fixture', RZP_PRO_PLAN_ID: 'plan_fixturePro', RZP_SCALE_PLAN_ID: 'plan_fixtureScale' };
    return { mode, available: true, plans: razorpayConfig(verifyEnv).plans, annual: razorpayConfig(verifyEnv).annual, verifyEnv };
  }
  const config = razorpayConfig(env);
  return { mode, available: true, plans: config.plans, annual: config.annual, verifyEnv: env };
}
export async function readCheckout(rows, me, config = checkoutConfig()) {
  const base = { mode: config.mode, available: config.available, annual: Object.keys(config.annual ?? {}).length > 0 };
  if (!config.available || !['owner','admin'].includes(me?.role)) return { ...base, intents: [], settlements: [], requests: [], billing_status: null };
  const requests = await rows("select id,org,intent,kind,payment_id,reason,state,review_note,created,reviewed from provider_reviews where (org=$1 or $2) and (not $2 or state='pending') order by case when state='pending' then 0 else 1 end,case when state='pending' then created end asc,created desc,id desc limit 25", me.org,me.role === 'admin');
  if (me.role === 'admin') return { ...base, intents: [], settlements: [], requests, billing_status: null,
    refunds: await rows("select r.payment_id,r.paidminor,r.refundedminor,r.observed,o.name from provider_refunds r join provider_intents i on i.id=r.intent join organizations o on o.id=i.org where r.state='open' order by r.observed,r.payment_id limit 25") };
  const latest = (await rows('select provider_status,review_required from provider_intents where org=$1 order by created desc,id desc limit 1', me.org))[0];
  return { ...base, requests, billing_status: latest?.review_required ? 'needs_review' : latest?.provider_status || null,
    intents: await rows('select id,plan,state,provider_id,url,provider_status,last_error,review_required,created from provider_intents where org=$1 order by created desc,id desc limit 25', me.org),
    settlements: await rows('select s.intent,s.payment_id,s.amountminor,s.currency,s.period_start,s.period_end,s.invoice_id,i.plan,coalesce(r.refundedminor,0) refundedminor from provider_settlements s join provider_intents i on i.id=s.intent left join provider_refunds r on r.payment_id=s.payment_id where i.org=$1 order by s.created desc,s.payment_id desc limit 25', me.org),
  };
}
// Closes a checkout that nobody paid or that the provider halted, so the owner can start over.
export async function abandonCheckout({ body, me, one, check, allow, conflict, event, config = checkoutConfig() }) {
  check(config.available, 409, 'Provider checkout is disabled');
  allow(me?.role === 'owner' && me.kind === 'supplier' && me.status === 'verified');
  check(Object.keys(body).length === 1 && typeof body.intent === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.intent));
  conflict((await one('select abandon_intent($1) done', body.intent)).done);
  return event('checkout_abandoned');
}
export async function prepareCheckout({ body, me, key, rows, one, check, allow, conflict, config = checkoutConfig() }) {
  check(config.available, 409, 'Provider checkout is disabled');
  allow(me?.role === 'owner' && me.kind === 'supplier' && me.status === 'verified');
  const { plan, cycle = 'monthly', ...rest } = body;
  const offered = cycle === 'annual' ? config.annual ?? {} : cycle === 'monthly' ? config.plans : {};
  check(!Object.keys(rest).length && Object.hasOwn(offered, plan));
  check(typeof key === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key), 400, 'A checkout request key is required');
  const prior = await one('select id,plan,cycle,state from provider_intents where org=$1 and client_key=$2', me.org, key);
  if (prior) { conflict(prior.plan === plan && prior.cycle === cycle); return { ...prior, replayed: true }; }
  check(me.plan === 'Free' || me.trial, 409, 'Use the existing subscription; paid plan changes require review');
  const active = await one("select id from provider_intents where org=$1 and state in ('queued','working','ready','uncertain')", me.org);
  conflict(!active);
  const id = randomUUID();
  await rows('insert into provider_intents(id,org,plan,client_key,provider_plan_id,cycle) values($1,$2,$3,$4,$5,$6)', id, me.org, plan, key, offered[plan], cycle);
  return { id, plan, cycle, state: 'queued', replayed: false };
}
