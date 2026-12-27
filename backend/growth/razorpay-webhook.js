import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { razorpayConfig } from './razorpay-client.js';
const id = (v, prefix) => typeof v === 'string' && new RegExp(`^${prefix}_[A-Za-z0-9]{1,100}$`).test(v);
const integer = v => Number.isSafeInteger(v) && v >= 0;
const events = new Set(['charged','pending','halted','cancelled','completed','activated','authenticated'].map(s => `subscription.${s}`));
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
  const sub = data?.payload?.subscription?.entity, payment = data?.payload?.payment?.entity;
  if (data?.entity !== 'event' || data.account_id !== config.accountId || !events.has(data.event) || !integer(data.created_at) || !id(sub?.id, 'sub') || !id(sub.plan_id, 'plan')) reject();
  for (const field of ['current_start','current_end','ended_at','charge_at','start_at','end_at','created_at','expire_by','quantity','total_count','paid_count','remaining_count','auth_attempts']) {
    if (Object.hasOwn(sub, field) && sub[field] !== null && !integer(sub[field])) reject();
  }
  if (data.payload.payment !== undefined && (!payment || !id(payment.id, 'pay') || !integer(payment.amount) || payment.currency !== 'INR' || !integer(payment.created_at) || typeof payment.captured !== 'boolean')) reject();
  if (payment && payment.invoice_id !== undefined && payment.invoice_id !== null && !id(payment.invoice_id, 'inv')) reject();
  if (data.event === 'subscription.charged' && (!payment || payment.status !== 'captured' || payment.captured !== true)) reject();
  return { id: eventId, bodyHash: createHash('sha256').update(raw).digest('hex'), event: data.event, subscriptionId: sub.id, paymentId: payment?.id ?? null, createdAt: data.created_at };
}
