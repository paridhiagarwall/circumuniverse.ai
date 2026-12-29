import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { razorpayConfig } from './razorpay-client.js';
const id = (v, prefix) => typeof v === 'string' && new RegExp(`^${prefix}_[A-Za-z0-9]{1,100}$`).test(v);
const integer = v => Number.isSafeInteger(v) && v >= 0;
const events = new Set(['charged','pending','halted','cancelled','completed','activated','authenticated','paused','resumed'].map(s => `subscription.${s}`));
const refunds = new Set(['refund.created','refund.processed']);
export function verifyWebhook(raw, headers, env = process.env) {
  const config = razorpayConfig(env);
  const reject = () => { throw Object.assign(new Error('Razorpay webhook rejected'), { code: 'webhook', status: null, uncertain: false }); };
  const header = name => {
    if (typeof headers?.get === 'function') return headers.get(name);
    const keys = Object.keys(headers ?? {}).filter(k => k.toLowerCase() === name);
    return keys.length === 1 ? headers[keys[0]] : null;
  };
  if (!Buffer.isBuffer(raw) || raw.length === 0 || raw.length > 200 * 1024) reject();
  const signature = header('x-razorpay-signature'), eventId = header('x-razorpay-event-id');
  if (typeof signature !== 'string' || !/^[a-fA-F0-9]{64}$/.test(signature) || typeof eventId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(eventId)) reject();
  if (!timingSafeEqual(createHmac('sha256', config.webhookSecret).update(raw).digest(), Buffer.from(signature, 'hex'))) reject();
  let data;
  try { data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)); } catch { reject(); }
  if (data?.entity !== 'event' || data.account_id !== config.accountId || typeof data.event !== 'string' || !integer(data.created_at)) reject();
  const base = { id: eventId, bodyHash: createHash('sha256').update(raw).digest('hex'), event: data.event };
  // Another product can share this merchant account. Its genuine events are acknowledged and dropped.
  if (!events.has(data.event) && !refunds.has(data.event)) return { ...base, ignored: true };
  if (refunds.has(data.event)) {
    const refund = data.payload?.refund?.entity;
    if (!id(refund?.id, 'rfnd') || !id(refund.payment_id, 'pay')) reject();
    return { ...base, subscriptionId: null, paymentId: refund.payment_id, createdAt: data.created_at };
  }
  const sub = data?.payload?.subscription?.entity, payment = data?.payload?.payment?.entity;
  if (!id(sub?.id, 'sub') || !id(sub.plan_id, 'plan')) reject();
  for (const field of ['current_start','current_end','ended_at','charge_at','start_at','end_at','created_at','expire_by','quantity','total_count','paid_count','remaining_count','auth_attempts']) {
    if (Object.hasOwn(sub, field) && sub[field] !== null && !integer(sub[field])) reject();
  }
  if (data.payload.payment !== undefined && (!payment || !id(payment.id, 'pay') || !integer(payment.amount) || payment.currency !== 'INR' || !integer(payment.created_at) || typeof payment.captured !== 'boolean')) reject();
  if (payment && payment.invoice_id !== undefined && payment.invoice_id !== null && !id(payment.invoice_id, 'inv')) reject();
  if (data.event === 'subscription.charged' && (!payment || payment.status !== 'captured' || payment.captured !== true)) reject();
  return { ...base, subscriptionId: sub.id, paymentId: payment?.id ?? null, createdAt: data.created_at, intent: typeof sub.notes?.intent === 'string' ? sub.notes.intent : null };
}
