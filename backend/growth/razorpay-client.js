import { planCatalog } from './plans.js';
// Opt-in test provider only. Never log configuration or provider response bodies.
const validId = (value, prefix) => typeof value === 'string' && new RegExp(`^${prefix}_[A-Za-z0-9]{1,100}$`).test(value);
const integer = value => Number.isSafeInteger(value) && value >= 0;
const token = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
function failure(code, status = null, uncertain = false) {
  return Object.assign(new Error(`Razorpay ${code}`), { code, status, uncertain });
}
export function razorpayConfig(env = process.env) {
  if (env.GROWTH_PAYMENT_MODE !== 'razorpay_test') throw failure('disabled');
  const keyId = env.RZP_TEST_KEY_ID, keySecret = env.RZP_TEST_KEY_SECRET,
    webhookSecret = env.RZP_WEBHOOK_SECRET, accountId = env.RZP_ACCOUNT_ID;
  const plans = { Pro: env.RZP_PRO_PLAN_ID, Scale: env.RZP_SCALE_PLAN_ID };
  const annual = annualPlans(env);
  if (!/^rzp_test_[A-Za-z0-9]+$/.test(keyId || '') ||
      ![keySecret, webhookSecret].every(v => typeof v === 'string' && v.trim() === v && v.length > 0 && v.length <= 1024 && !/rzp_live_/i.test(v)) ||
      !validId(accountId, 'acc') || ![...Object.values(plans), ...Object.values(annual)].every(v => validId(v, 'plan')) ||
      new Set([...Object.values(plans), ...Object.values(annual)]).size !== 2 + Object.keys(annual).length)
    throw failure('configuration');
  return { keyId, keySecret, webhookSecret, accountId, plans, annual };
}
// Annual plans are optional. Set both identifiers or neither.
export function annualPlans(env) {
  const ids = { Pro: env.RZP_PRO_ANNUAL_PLAN_ID, Scale: env.RZP_SCALE_ANNUAL_PLAN_ID };
  if (!ids.Pro && !ids.Scale) return {};
  return ids;
}
export const priceMinor = (plan, cycle = 'monthly') => planCatalog[plan][cycle] * 100;
async function request(path, method, body, options, config) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(failure('timeout', null, method === 'POST')); }, 5000);
  });
  const perform = async () => {
    let response;
    try {
      response = await (options.fetcher ?? globalThis.fetch)(`https://api.razorpay.com/v1/${path}`, {
        method, redirect: 'error', signal: controller.signal,
        headers: { Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64')}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch { throw failure('transport', null, method === 'POST'); }
    if (!Number.isInteger(response.status)) throw failure('response', null, method === 'POST');
    if (response.status < 200 || response.status >= 300) {
      try { await response.body?.cancel(); } catch { /* no provider error text */ }
      throw failure('http', response.status, method === 'POST' && (response.status >= 500 || response.status < 400 || response.status === 408));
    }
    try {
      const reader = response.body.getReader();
      const chunks = []; let size = 0;
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 65536) { void reader.cancel().catch(() => {}); throw Error(); }
          chunks.push(Buffer.from(value));
        }
      } finally { reader.releaseLock(); }
      const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error();
      return data;
    } catch { throw failure('response', response.status, method === 'POST'); }
  };
  try { return await Promise.race([perform(), timeout]); }
  finally { clearTimeout(timer); controller.abort(); }
}
export async function createTestSubscription({ intent, plan, cycle = 'monthly' }, options = {}) {
  const config = razorpayConfig(options.env);
  const offered = cycle === 'annual' ? config.annual : cycle === 'monthly' ? config.plans : {};
  if (!token(intent) || !Object.hasOwn(offered, plan)) throw failure('input');
  const planId = offered[plan], count = cycle === 'annual' ? 5 : 12;
  const remote = await request(`plans/${planId}`, 'GET', null, options, config);
  if (remote.id !== planId || remote.period !== (cycle === 'annual' ? 'yearly' : 'monthly') || remote.interval !== 1 || remote.item?.currency !== 'INR' || remote.item?.amount !== priceMinor(plan, cycle)) throw failure('plan');
  const data = await request('subscriptions', 'POST', { plan_id: planId, quantity: 1, total_count: count, customer_notify: 0, notes: { intent } }, options, config);
  try {
    const url = new URL(data.short_url);
    if (!validId(data.id, 'sub') || data.plan_id !== planId || data.notes?.intent !== intent || data.quantity !== 1 || data.total_count !== count || data.status !== 'created' || url.protocol !== 'https:' || url.hostname !== 'rzp.io' || url.port || url.username || url.password || url.hash) throw Error();
    return { providerId: data.id, url: url.href };
  } catch { throw failure('response', 200, true); }
}
async function fetchEntity(id, prefix, resource, options, project) {
  const config = razorpayConfig(options.env);
  if (!validId(id, prefix)) throw failure('input');
  const data = await request(`${resource}/${id}`, 'GET', null, options, config);
  try { if (data.id !== id) throw Error(); return project(data); }
  catch { throw failure('response'); }
}
const nullableId = (v, prefix) => v === null || validId(v, prefix);
const nullableTime = v => v === null || integer(v);
export function fetchTestSubscription(id, options = {}) {
  return fetchEntity(id, 'sub', 'subscriptions', options, d => {
    if (!validId(d.plan_id, 'plan') || !['created','authenticated','active','pending','halted','cancelled','completed','expired','paused'].includes(d.status) || !nullableTime(d.current_start) || !nullableTime(d.current_end) || !token(d.notes?.intent)) throw Error();
    let checkout;
    if (d.short_url != null) {
      if (typeof d.short_url !== 'string' || d.short_url.length > 2048) throw Error();
      const url = new URL(d.short_url);
      // Check the raw authority too: URL normalizes an explicit default port.
      if (!/^https:\/\/rzp\.io(?:[/?]|$)/.test(d.short_url) || /[\s\\#]/.test(d.short_url) ||
          url.protocol !== 'https:' || url.hostname !== 'rzp.io' || url.port || url.username || url.password || url.hash) throw Error();
      checkout = url.href;
    }
    return { id: d.id, status: d.status, plan_id: d.plan_id, current_start: d.current_start, current_end: d.current_end, notes: { intent: d.notes.intent },
      ...(checkout ? { checkout_url: checkout } : {}) };
  });
}
export function fetchTestPayment(id, options = {}) {
  return fetchEntity(id, 'pay', 'payments', options, d => {
    if (!['created','authorized','captured','refunded','failed'].includes(d.status) || typeof d.captured !== 'boolean' || !integer(d.amount) || d.currency !== 'INR' || !nullableId(d.invoice_id, 'inv') || !integer(d.created_at)) throw Error();
    const hasRefund = Object.hasOwn(d, 'amount_refunded');
    if (hasRefund && (!integer(d.amount_refunded) || d.amount_refunded > d.amount)) throw Error();
    return { id: d.id, status: d.status, captured: d.captured, amount: d.amount, currency: d.currency, invoice_id: d.invoice_id, created_at: d.created_at,
      ...(hasRefund ? { amount_refunded: d.amount_refunded } : {}) };
  });
}
export function fetchTestInvoice(id, options = {}) {
  return fetchEntity(id, 'inv', 'invoices', options, d => {
    if (!validId(d.subscription_id, 'sub') || !nullableId(d.payment_id, 'pay') || !['draft','issued','partially_paid','paid','cancelled','expired','deleted'].includes(d.status) || !integer(d.amount_paid) || d.currency !== 'INR') throw Error();
    const hasPeriod = d.billing_start != null || d.billing_end != null;
    if (hasPeriod && (!integer(d.billing_start) || d.billing_start <= 0 ||
        !integer(d.billing_end) || d.billing_end <= d.billing_start ||
        d.billing_end - d.billing_start > 45 * 86400)) throw Error();
    return { id: d.id, subscription_id: d.subscription_id, payment_id: d.payment_id, status: d.status, amount_paid: d.amount_paid, currency: d.currency,
      ...(hasPeriod ? { billing_start: d.billing_start, billing_end: d.billing_end } : {}) };
  });
}
