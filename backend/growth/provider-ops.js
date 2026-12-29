import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { paymentsTransaction, paymentConfig, providerError } from './provider-integration.js';
import { createProviderFixture, fixtureEnvironment } from './provider-fixture.js';
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
function settings(env) {
  if (!['development','test'].includes(env.NODE_ENV)) throw providerError(503,'operator_disabled');
  if (env.GROWTH_PAYMENT_MODE === 'provider_fixture') return fixtureEnvironment(env);
  if (env.GROWTH_PAYMENT_MODE !== 'razorpay_test' || env.GROWTH_PROVIDER_NETWORK !== 'approved_test') throw providerError(503,'operator_disabled');
  return env;
}
async function transaction(pool, env, work) {
  return paymentsTransaction(pool, async db => {
    const { rows: [config] } = await db.query('select mode from billing_settings where singleton');
    if (config?.mode !== env.GROWTH_PAYMENT_MODE) throw providerError(503,'provider_database_mode');
    return work(db);
  });
}
export async function operate(pool, { operation, target, providerId, operator, reason, client, env = process.env } = {}) {
  const local = settings(env), { termsOf } = paymentConfig(local);
  if (operation === 'inspect') return transaction(pool,env,async db => ({
    intents: (await db.query('select state,count(*)::int count from provider_intents group by state order by state')).rows,
    events: (await db.query('select state,count(*)::int count from provider_events group by state order by state')).rows,
    reviewHolds: (await db.query('select count(*)::int count from provider_intents where review_required')).rows[0].count,
    attention: (await db.query("select id,org,provider_id,state,review_required from provider_intents where review_required or state='uncertain' order by created,id limit 25")).rows,
    failures: (await db.query("select id,event,subscription_id,payment_id,attempts,state from provider_events where state='failed' order by created,id limit 25")).rows,
  }));
  if (!['retry_event','bind_intent','clear_review','release_intent'].includes(operation) || typeof operator !== 'string' || !/^[A-Za-z0-9@._-]{1,100}$/.test(operator) || typeof reason !== 'string' || !reason.trim() || reason.length > 300 || /[\x00-\x1f\x7f]/.test(reason)) throw providerError(400,'operator_input');
  let subscription;
  if (operation === 'bind_intent') {
    if (!uuid(target) || !/^sub_[A-Za-z0-9]{1,100}$/.test(providerId || '') || typeof client?.fetchTestSubscription !== 'function') throw providerError(400,'operator_input');
    await transaction(pool,env,async db => {
      const { rowCount } = await db.query("select id from provider_intents where id=$1 and state='uncertain' and provider_id is null",[target]);
      if (!rowCount) throw providerError(409,'binding_rejected');
    });
    // GET only. Binding never creates a subscription or grants paid access.
    subscription = await client.fetchTestSubscription(providerId,{ env: local });
  } else if (typeof target !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(target)) throw providerError(400,'operator_input');
  return transaction(pool,env,async db => {
    if (operation === 'bind_intent') {
      const { rows: [intent] } = await db.query("select * from provider_intents where id=$1 and state='uncertain' and provider_id is null for update",[target]);
      if (!intent || subscription?.id !== providerId || subscription.notes?.intent !== intent.id || subscription.plan_id !== intent.provider_plan_id || termsOf(intent)?.id !== intent.provider_plan_id || !['created','authenticated','active','pending','halted','paused','cancelled','completed','expired'].includes(subscription.status)) throw providerError(409,'binding_rejected');
      let checkoutURL = null;
      if (subscription.checkout_url) {
        const url = new URL(subscription.checkout_url);
        if (url.protocol !== 'https:' || url.hostname !== 'rzp.io' || url.port || url.username || url.password || url.hash || url.href.length > 2048) throw providerError(409,'binding_rejected');
        checkoutURL = url.href;
      }
      if (['created','authenticated'].includes(subscription.status) && !checkoutURL) throw providerError(409,'binding_rejected');
      await db.query("update provider_intents set provider_id=$2,provider_status=$3,state=case when $3 in ('cancelled','completed','expired') then 'closed' else 'ready' end,last_error=null,url=$4 where id=$1",[target,providerId,subscription.status,checkoutURL]);
    } else if (operation === 'release_intent') {
      // The operator confirms in the provider dashboard that no subscription exists for this checkout.
      if (!uuid(target)) throw providerError(400,'operator_input');
      const { rowCount } = await db.query("update provider_intents set state='closed',abandoned=now() where id=$1 and state='uncertain' and provider_id is null",[target]);
      if (!rowCount) throw providerError(409,'release_rejected');
    } else if (operation === 'clear_review') {
      if (!uuid(target)) throw providerError(400,'operator_input');
      const { rowCount } = await db.query('update provider_intents set review_required=false where id=$1 and review_required',[target]);
      if (!rowCount) throw providerError(409,'review_clear_rejected');
    } else {
      const { rows: [event] } = await db.query("select id from provider_events where id=$1 and state='failed' for update",[target]);
      if (!event) throw providerError(409,'event_retry_rejected');
      await db.query("update provider_events set state='queued',attempts=0,next_attempt=now() where id=$1",[target]);
    }
    await db.query('insert into provider_operations(operation,target,operator,reason) values($1,$2,$3,$4)',[operation,target,operator,reason.trim()]);
    return { ok: true, operation, target };
  });
}
export async function main({ env = process.env, argv = process.argv.slice(2) } = {}) {
  settings(env);
  if (env.PGUSER !== 'growth_payments' || env.PGDATABASE !== 'growth' || !env.PGHOST || env.DATABASE_URL || env.PGSERVICE || env.PGSERVICEFILE) throw providerError(503,'operator_database');
  const [operation,target,providerId] = argv;
  if ((operation === 'inspect' && argv.length !== 1) || (['retry_event','clear_review','release_intent'].includes(operation) && argv.length !== 2) || (operation === 'bind_intent' && argv.length !== 3) || !['inspect','retry_event','bind_intent','clear_review','release_intent'].includes(operation)) throw providerError(400,'operator_arguments');
  const { Pool } = await import('pg');
  const pool = new Pool({ user:'growth_payments',database:'growth',host:env.PGHOST,port:env.PGPORT ? Number(env.PGPORT) : 5432,password:env.PGPASSWORD,max:2,connectionTimeoutMillis:5000,statement_timeout:15000 });
  try {
    let client;
    if (operation === 'bind_intent') client = env.GROWTH_PAYMENT_MODE === 'provider_fixture' ? createProviderFixture({ pool,env }) : await import('./razorpay-client.js');
    const result = await operate(pool,{ operation,target,providerId,operator:env.GROWTH_OPERATOR,reason:env.GROWTH_OPERATOR_REASON,client,env });
    console.log(JSON.stringify(result));
    return result;
  } finally { await pool.end(); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(() => { console.error('provider_operation_failed'); process.exitCode=1; });
