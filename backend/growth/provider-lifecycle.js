import { randomUUID } from 'node:crypto';
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
export async function lifecycleReview({ action, body, me, key, rows, one, check, allow, conflict, event, config }) {
  check(config.available, 409, 'Provider review is disabled');
  if (action === 'provider_review_decide') {
    allow(me?.role === 'admin');
    check(Object.keys(body).every(k => ['id','note'].includes(k)) && uuid(body.id) && typeof body.note === 'string' && body.note.trim().length > 0 && body.note.length <= 300 && !body.note.includes('\0'));
    const row = await one('select id,state,review_note,reviewer from provider_reviews where id=$1', body.id);
    check(row, 404, 'Review request unavailable');
    if (row.state === 'reviewed') { conflict(row.review_note === body.note.trim() && row.reviewer === me.id); return { ok: true, replayed: true }; }
    const changed = await one("update provider_reviews set state='reviewed',reviewer=$2,review_note=$3,reviewed=now() where id=$1 and state='pending' returning id", body.id, me.id, body.note.trim());
    conflict(changed);
    await event('subscription_review_recorded');
    return { ok: true, execution: 'disabled' };
  }
  // A suspended business can still ask to end its subscription.
  allow(me?.role === 'owner' && me.kind === 'supplier' && (me.status === 'verified' || (me.status === 'suspended' && body.kind === 'cancellation')));
  check(Object.keys(body).every(k => ['kind','intent','payment','reason'].includes(k)) && ['cancellation','refund'].includes(body.kind) && uuid(body.intent) && uuid(key) && typeof body.reason === 'string' && body.reason.trim().length > 0 && body.reason.length <= 300 && !body.reason.includes('\0'));
  check(body.kind === 'refund' ? typeof body.payment === 'string' && /^pay_[A-Za-z0-9]{1,100}$/.test(body.payment) : body.payment === undefined);
  const payment = body.payment || null, reason = body.reason.trim(), intentId = body.intent.toLowerCase();
  const prior = await one('select id,intent,kind,payment_id,reason from provider_reviews where org=$1 and client_key=$2', me.org,key);
  if (prior) { conflict(prior.intent === intentId && prior.kind === body.kind && prior.payment_id === payment && prior.reason === reason); return { id: prior.id, replayed: true }; }
  const intent = await one("select id from provider_intents where id=$1 and org=$2 and state in ('ready','closed')", intentId,me.org);
  check(intent,404,'Subscription unavailable');
  if (payment) check(await one('select payment_id from provider_settlements where payment_id=$1 and intent=$2',payment,intentId),404,'Payment unavailable');
  const id = randomUUID();
  await rows('insert into provider_reviews(id,org,intent,requester,client_key,kind,payment_id,reason) values($1,$2,$3,$4,$5,$6,$7,$8)',id,me.org,intentId,me.id,key,body.kind,payment,reason);
  await event('subscription_review_requested');
  return { id, state: 'pending', execution: 'disabled' };
}
