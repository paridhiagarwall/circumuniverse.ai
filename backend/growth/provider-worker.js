import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { paymentsTransaction, paymentConfig, providerError } from './provider-integration.js';

const BATCH = 20;
const statuses = new Set(['created','authenticated','active','pending','halted','cancelled','completed','expired','paused']);
const seconds = value => Number.isSafeInteger(value) && value > 0;
const valid = condition => { if (!condition) throw providerError(422, 'verification_failed'); };

async function recordRefund(db, intent, payment, refunded) {
  const { rowCount } = await db.query(`insert into provider_refunds(payment_id,intent,paidminor,refundedminor) values($1,$2,$3,$4)
    on conflict(payment_id) do update set refundedminor=excluded.refundedminor,state='open',reviewer=null,note=null,decided=null
    where provider_refunds.intent=excluded.intent and excluded.refundedminor>provider_refunds.refundedminor`, [payment.id,intent,payment.amount,refunded]);
  if (rowCount) await db.query('update provider_intents set review_required=true where id=$1', [intent]);
}
// One bounded pass. Creation has no retry path once its claim has committed.
export async function processPaymentJobs(pool, { client, env = process.env, progress = async () => {} } = {}) {
  const { termsOf } = paymentConfig(env);
  const fetchPayment = client?.fetchTestPayment || client?.fetchPayment;
  const fetchInvoice = client?.fetchTestInvoice || client?.fetchInvoice;
  if (!client || ['createTestSubscription','fetchTestSubscription'].some(k => typeof client[k] !== 'function') ||
      typeof fetchPayment !== 'function' || typeof fetchInvoice !== 'function')
    throw providerError(503, 'provider_client_required');
  const counts = { claimed: 0, ready: 0, uncertain: 0, failed: 0, processed: 0, ignored: 0, queued: 0, settled: 0 };
  const options = { env };
  await progress();
  await paymentsTransaction(pool, db => db.query(`update provider_intents set state='uncertain',
    last_error='creation_uncertain' where state='working' and coalesce(claimed_at,created)<now()-interval '10 minutes'`));
  for (let n = 0; n < BATCH; n++) {
    const intent = await paymentsTransaction(pool, async db => {
      const { rows: [row] } = await db.query(`select * from provider_intents where state='queued'
        order by created,id for update skip locked limit 1`);
      if (row) await db.query("update provider_intents set state='working',claimed_at=clock_timestamp() where id=$1", [row.id]);
      return row;
    });
    if (!intent) break;
    counts.claimed++;
    let result;
    let errorCode;
    let state = 'ready';
    try {
      if (termsOf(intent)?.id !== intent.provider_plan_id) {
        state = 'failed'; errorCode = 'creation_failed';
      } else {
        result = await client.createTestSubscription({ intent: intent.id, plan: intent.plan, cycle: intent.cycle }, options);
        let url;
        try { url = new URL(result?.url); } catch { /* Invalid response is ambiguous. */ }
        if (!/^sub_[A-Za-z0-9_-]+$/.test(result?.providerId || '') ||
            !url || url.protocol !== 'https:' || url.hostname !== 'rzp.io' || url.port || url.username || url.password || result.url.length > 2048) {
          state = 'uncertain'; errorCode = 'invalid_response'; result = null;
        }
      }
    } catch (error) {
      // Only an explicit adapter guarantee of no creation can fail definitively.
      state = error?.uncertain === false ? 'failed' : 'uncertain';
      errorCode = state === 'failed' ? 'creation_failed' : 'creation_uncertain';
    }
    try {
      await paymentsTransaction(pool, async db => {
        const resultWrite = await db.query(`update provider_intents
          set state=$2,provider_id=$3,url=$4,last_error=$5 where id=$1 and state in ('working','uncertain')`,
          [intent.id,state,result?.providerId || null,result?.url || null,errorCode || null]);
        if (resultWrite.rowCount !== 1) throw providerError(409, 'claim_changed');
      });
    } catch {
      // A duplicate provider identifier or failed persistence must never trigger creation again.
      state = 'uncertain';
      await paymentsTransaction(pool, db => db.query(`update provider_intents set state='uncertain',
        last_error='creation_uncertain' where id=$1 and state='working'`, [intent.id]));
    }
    counts[state]++;
    await progress();
  }
  for (let n = 0; n < BATCH; n++) {
    const outcome = await paymentsTransaction(pool, async db => {
      const { rows: [event] } = await db.query(`select * from provider_events where state='queued' and attempts<5 and next_attempt<=now()
        order by created,id for update skip locked limit 1`);
      if (!event) return null;
      // Serializing the intent also serializes independent events for a subscription.
      const { rows: [intent] } = await db.query(`select * from provider_intents
        where provider_id=$1 and state in ('ready','closed') for update`, [event.subscription_id]);
      let state = 'processed';
      let settled = false;
      // A savepoint prevents partial settlement if any validation/write fails.
      await db.query('savepoint verification');
      try {
        valid(!!intent);
        const subscription = await client.fetchTestSubscription(event.subscription_id, options);
        valid(subscription?.id === intent.provider_id && subscription.plan_id === intent.provider_plan_id &&
          termsOf(intent)?.id === intent.provider_plan_id && subscription.notes?.intent === intent.id && statuses.has(subscription.status));
        if (event.event.startsWith('refund.')) {
          const payment = await fetchPayment.call(client, event.payment_id, options);
          valid(payment?.id === event.payment_id && payment.currency === 'INR' && Number.isSafeInteger(payment.amount));
          const refunded = payment.status === 'refunded' ? payment.amount : payment.amount_refunded ?? 0;
          if (refunded > 0) await recordRefund(db, intent.id, payment, refunded);
          else state = 'ignored';
        } else if (event.event === 'subscription.charged') {
          valid(!!event.payment_id);
          // The owner started over, so a person must decide what happens to this payment.
          if (intent.abandoned) throw providerError(422, 'abandoned_payment');
          const payment = await fetchPayment.call(client, event.payment_id, options);
          valid(payment?.id === event.payment_id && typeof payment.invoice_id === 'string' && /^inv_[A-Za-z0-9_-]+$/.test(payment.invoice_id));
          const invoice = await fetchInvoice.call(client, payment.invoice_id, options);
          const start = invoice?.billing_start ?? subscription.current_start;
          const end = invoice?.billing_end ?? subscription.current_end;
          const now = Date.now() / 1000;
          valid(invoice?.id === payment.invoice_id && invoice.subscription_id === intent.provider_id && invoice.payment_id === payment.id &&
            invoice.status === 'paid' && invoice.amount_paid === termsOf(intent).amount && invoice.currency === 'INR');
          if (payment.status === 'refunded' || (payment.amount_refunded ?? 0) > 0) throw Object.assign(providerError(422, 'refund_review_required'), { payment });
          // An older refund stays under review, but it does not stop a later, unrefunded payment.
          valid(payment.status === 'captured' && payment.captured === true && payment.currency === 'INR' &&
            payment.amount === termsOf(intent).amount && Number.isSafeInteger(payment.amount));
          valid(seconds(start) && seconds(end) && seconds(payment.created_at) && start < end &&
            start <= payment.created_at && payment.created_at < end && payment.created_at <= now &&
            start <= now && end <= now + termsOf(intent).days * 86400 && end - start <= termsOf(intent).days * 86400 &&
            event.created_at.getTime() / 1000 >= payment.created_at);
          const { rows: [org] } = await db.query('select plan,ends,trial from organizations where id=$1 for update', [intent.org]);
          valid(org && !(end > now && org.ends && org.ends.getTime() > Date.now() && org.plan !== 'Free' && !org.trial && org.plan !== intent.plan));
          const { rows: [prior] } = await db.query('select intent,amountminor,period_start,period_end,invoice_id from provider_settlements where payment_id=$1', [payment.id]);
          valid(!prior || (prior.intent === intent.id && Number(prior.amountminor) === payment.amount &&
            (!prior.invoice_id || prior.invoice_id === invoice.id) &&
            (!prior.period_start || prior.period_start.getTime() / 1000 === start) && prior.period_end.getTime() / 1000 === end));
          const { rowCount } = await db.query(`insert into provider_settlements(payment_id,intent,amountminor,currency,period_end,period_start,invoice_id)
            values($1,$2,$3,'INR',to_timestamp($4),to_timestamp($5),$6) on conflict(payment_id) do nothing`,
            [payment.id,intent.id,payment.amount,end,start,invoice.id]);
          // Recheck a concurrent payment collision (including a different subscription).
          const { rows: [bound] } = await db.query('select intent from provider_settlements where payment_id=$1', [payment.id]);
          valid(bound?.intent === intent.id);
          settled = !!rowCount;
          if (settled) await db.query('select provider_event($1,$2)', [intent.id, org.plan === 'Free' || org.trial || !org.ends || org.ends.getTime() <= Date.now()]);
          if (settled) await db.query(`update organizations set plan=$2,cycle=$5,ends=to_timestamp($3),period_start=to_timestamp($4),trial=false,grace_until=null,revision=revision+1
            where id=$1 and (trial or plan='Free' or ends is null or ends<to_timestamp($3)) and to_timestamp($3)>now()`, [intent.org,intent.plan,end,start,intent.cycle]);
        } else state = 'ignored';
        // Current fetched status is authoritative; historical webhook names cannot revoke earned time.
        await db.query(`update provider_intents set provider_status=$2,
          state=case when $2 in ('cancelled','completed','expired') then 'closed' else state end
          where id=$1`, [intent.id,subscription.status]);
        // Grace runs from the unpaid period end, never from the time of the failure notice.
        await db.query(`update organizations set grace_until=case when $2='pending' then ends+(select grace_days from billing_settings where singleton)*interval '1 day' end
          where id=$1 and plan=$3`, [intent.org,subscription.status,intent.plan]);
      } catch (error) {
        await db.query('rollback to savepoint verification');
        if (error?.code === 'refund_review_required' && intent)
          await recordRefund(db, intent.id, error.payment, error.payment.status === 'refunded' ? error.payment.amount : error.payment.amount_refunded);
        if (error?.code === 'abandoned_payment') await db.query('update provider_intents set review_required=true where id=$1', [intent.id]);
        state = ['verification_failed','refund_review_required','abandoned_payment','23505'].includes(error?.code) || event.attempts >= 4 ? 'failed' : 'queued';
        settled = false;
      }
      await db.query('release savepoint verification');
      await db.query(`update provider_events set state=$2,attempts=attempts+1,
        next_attempt=now()+make_interval(secs=>least(3600,30*power(2,attempts))::int) where id=$1`, [event.id,state]);
      return { state, settled };
    });
    if (!outcome) break;
    counts[outcome.state]++;
    if (outcome.settled) counts.settled++;
    await progress();
  }
  // A missed notice must not leave an old status for ever. This updates the status only, never access.
  const { rows: old } = await paymentsTransaction(pool, db => db.query(`update provider_intents set checked=now() where id in (
    select id from provider_intents where state='ready' and provider_id is not null and coalesce(checked,created)<now()-interval '6 hours'
    order by coalesce(checked,created),id for update skip locked limit 5) returning id,provider_id,provider_plan_id`));
  for (const intent of old) {
    try {
      const subscription = await client.fetchTestSubscription(intent.provider_id, options);
      valid(subscription?.id === intent.provider_id && subscription.plan_id === intent.provider_plan_id && subscription.notes?.intent === intent.id && statuses.has(subscription.status));
      await paymentsTransaction(pool, db => db.query(`update provider_intents set provider_status=$2,
        state=case when $2 in ('cancelled','completed','expired') then 'closed' else state end where id=$1 and state='ready'`, [intent.id,subscription.status]));
    } catch { /* The next check is six hours later. */ }
    await progress();
  }
  return counts;
}
export default processPaymentJobs;

// No implicit executable adapter. Only explicitly injected callers can process jobs.
async function main() {
  throw providerError(503, 'provider_client_required');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.code || 'provider_worker_failed'); process.exitCode = 1; });
}
