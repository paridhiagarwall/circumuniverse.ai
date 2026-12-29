import { annualPlans, priceMinor } from './razorpay-client.js';
// This module never sends a network request.
const subID = /^sub_[A-Za-z0-9_-]+$/;
const payID = /^pay_[A-Za-z0-9_-]+$/;
export function providerError(status, code) {
  return Object.assign(new Error(code), { status, code });
}
export async function paymentsTransaction(pool, work) {
  const db = await pool.connect();
  try {
    await db.query('begin');
    await db.query('set local search_path=growth,pg_catalog');
    const { rows: [role] } = await db.query(`select current_user,session_user,
      r.rolsuper,r.rolcreatedb,r.rolcreaterole,r.rolinherit,r.rolbypassrls,r.rolreplication,
      exists(select from pg_auth_members where member=r.oid or roleid=r.oid) memberships
      from pg_roles r where r.rolname=current_user`);
    if (!role || role.current_user !== 'growth_payments' || role.session_user !== 'growth_payments' ||
      ['rolsuper','rolcreatedb','rolcreaterole','rolinherit','rolbypassrls','rolreplication','memberships'].some(k => role[k]))
      throw providerError(503, 'payments_role_required');
    const result = await work(db);
    await db.query('commit');
    return result;
  } catch (error) {
    await db.query('rollback').catch(() => {});
    throw error;
  } finally { db.release(); }
}
export async function enqueueEvent(pool, verified) {
  if (verified?.ignored) return { ok: true, ignored: true };
  const { id, bodyHash, event, paymentId = null, createdAt, intent = null } = verified || {};
  let { subscriptionId } = verified || {};
  const refund = typeof event === 'string' && event.startsWith('refund.');
  const sourceTime = typeof createdAt === 'number' ? new Date(createdAt * 1000) : new Date(createdAt);
  if (typeof id !== 'string' || !id.length || id.length > 200 ||
      typeof bodyHash !== 'string' || !/^[a-f0-9]{64}$/.test(bodyHash) ||
      typeof event !== 'string' || !event.length || event.length > 100 ||
      (refund ? paymentId === null : typeof subscriptionId !== 'string' || !subID.test(subscriptionId)) ||
      (paymentId !== null && (typeof paymentId !== 'string' || !payID.test(paymentId))) ||
      createdAt == null || !Number.isFinite(sourceTime.getTime())) throw providerError(400, 'invalid_event');
  return paymentsTransaction(pool, async db => {
    // Serialize both replay keys, including concurrent deliveries with different headers.
    for (const key of [`event:${id}`, `body:${bodyHash}`].sort())
      await db.query('select pg_advisory_xact_lock(hashtextextended($1,11011))', [key]);
    const { rows } = await db.query('select id,body_hash from provider_events where id=$1 or body_hash=$2', [id,bodyHash]);
    if (rows.some(row => row.id === id && row.body_hash !== bodyHash)) throw providerError(409, 'event_conflict');
    if (rows.length) return { ok: true, replayed: true };
    if (refund) {
      // A refund names only a payment. Accept it when that payment is already tied to one of our subscriptions.
      const { rows: [known] } = await db.query(`select i.provider_id from provider_settlements s join provider_intents i on i.id=s.intent where s.payment_id=$1
        union select subscription_id from provider_events where payment_id=$1 limit 1`, [paymentId]);
      if (!known) return { ok: true, ignored: true };
      subscriptionId = known.provider_id;
    } else {
      const { rowCount } = await db.query("select id from provider_intents where provider_id=$1 and state in ('ready','closed')", [subscriptionId]);
      if (!rowCount) {
        // Our own subscription can be announced before it is stored. Only then ask the provider to retry.
        const { rowCount: ours } = await db.query("select id from provider_intents where id::text=$1 and provider_id is null", [intent]);
        if (ours) throw providerError(404, 'subscription_not_bound');
        return { ok: true, ignored: true };
      }
    }
    await db.query(`insert into provider_events(id,body_hash,event,subscription_id,payment_id,created_at)
      values($1,$2,$3,$4,$5,$6)`, [id,bodyHash,event,subscriptionId,paymentId,sourceTime]);
    return { ok: true, replayed: false };
  });
}
export function paymentConfig(env = process.env) {
  if (!['development','test'].includes(env.NODE_ENV) || env.GROWTH_PAYMENT_MODE !== 'razorpay_test') throw providerError(503, 'provider_disabled');
  const plans = {}, annual = {}, yearly = annualPlans(env);
  for (const [target, ids, cycle] of [[plans, { Pro: env.RZP_PRO_PLAN_ID, Scale: env.RZP_SCALE_PLAN_ID }, 'monthly'], [annual, yearly, 'annual']])
    for (const [plan, id] of Object.entries(ids)) {
      const amount = priceMinor(plan, cycle);
      if (!/^plan_[A-Za-z0-9_-]+$/.test(id || '') || !Number.isSafeInteger(amount) || amount <= 0)
        throw providerError(503, 'provider_config_invalid');
      target[plan] = { id, amount, days: cycle === 'annual' ? 380 : 45 };
    }
  const all = [...Object.values(plans), ...Object.values(annual)].map(plan => plan.id);
  if (new Set(all).size !== all.length) throw providerError(503, 'provider_config_invalid');
  // The stored intent decides which price and period length a payment must match.
  return { plans, annual, termsOf: intent => (intent.cycle === 'annual' ? annual : plans)[intent.plan] };
}
export default { enqueueEvent, paymentConfig };
