// Explicit offline adapter. It never creates events or makes provider requests.
import { priceMinor } from './razorpay-client.js';
import { paymentsTransaction, providerError } from './provider-integration.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const plans = Object.freeze({ Pro: 'plan_fixturePro', Scale: 'plan_fixtureScale' });
const fail = () => { throw providerError(503, 'fixture_configuration_required'); };

export function fixtureEnvironment(env) {
  if (!env || env.GROWTH_PAYMENT_MODE !== 'provider_fixture' ||
      !['test', 'development'].includes(env.NODE_ENV)) fail();
  return { ...env, GROWTH_PAYMENT_MODE: 'razorpay_test',
    RZP_PRO_PLAN_ID: plans.Pro, RZP_SCALE_PLAN_ID: plans.Scale, RZP_ACCOUNT_ID: 'acc_fixture' };
}

export function createProviderFixture({ pool, env } = {}) {
  const localEnv = fixtureEnvironment(env);
  if (typeof pool?.connect !== 'function') fail();
  const guard = options => {
    const candidate = options?.env;
    if (!candidate || candidate.NODE_ENV !== localEnv.NODE_ENV ||
        candidate.GROWTH_PAYMENT_MODE !== 'razorpay_test' || candidate.RZP_ACCOUNT_ID !== 'acc_fixture' ||
        candidate.RZP_PRO_PLAN_ID !== plans.Pro || candidate.RZP_SCALE_PLAN_ID !== plans.Scale) fail();
  };
  const compact = id => {
    if (typeof id !== 'string' || !uuid.test(id)) throw providerError(422, 'fixture_input');
    return id.replaceAll('-', '');
  };
  async function read(id, prefix, options) {
    guard(options);
    if (typeof id !== 'string' || !new RegExp(`^${prefix}_[0-9a-f]{32}$`, 'i').test(id))
      throw providerError(422, 'fixture_input');
    const providerId = `sub_${id.slice(prefix.length + 1)}`;
    return paymentsTransaction(pool, async db => {
      const compactId = providerId.slice(4);
      const intentId = `${compactId.slice(0,8)}-${compactId.slice(8,12)}-${compactId.slice(12,16)}-${compactId.slice(16,20)}-${compactId.slice(20)}`;
      const { rows: [intent] } = await db.query("select * from provider_intents where provider_id=$1 or (id=$2 and state='uncertain' and provider_id is null)", [providerId,intentId]);
      if (!intent || `sub_${compact(intent.id)}` !== providerId || plans[intent.plan] !== intent.provider_plan_id)
        throw providerError(422, 'fixture_intent_missing');
      const created = Math.floor(new Date(intent.created).getTime() / 1000);
      if (!Number.isSafeInteger(created) || created <= 60) throw providerError(422, 'fixture_intent_time');
      return { intent, created, suffix: compact(intent.id), providerId };
    });
  }
  return Object.freeze({
    async createTestSubscription({ intent, plan } = {}, options) {
      guard(options);
      if (!Object.hasOwn(plans, plan)) throw providerError(422, 'fixture_input');
      return { providerId: `sub_${compact(intent)}`, url: 'https://rzp.io/i/fixture' };
    },
    async fetchTestSubscription(id, options) {
      const { intent, created, providerId } = await read(id, 'sub', options);
      return { id: providerId, plan_id: intent.provider_plan_id, notes: { intent: intent.id },
        status: 'active', current_start: created - 60, current_end: created + 30 * 86400 };
    },
    async fetchTestPayment(id, options) {
      const { intent, created, suffix } = await read(id, 'pay', options);
      return { id, invoice_id: `inv_${suffix}`, status: 'captured', captured: true,
        amount: priceMinor(intent.plan, intent.cycle), currency: 'INR', created_at: created };
    },
    async fetchTestInvoice(id, options) {
      const { intent, suffix, providerId } = await read(id, 'inv', options);
      return { id, subscription_id: providerId, payment_id: `pay_${suffix}`, status: 'paid',
        amount_paid: priceMinor(intent.plan, intent.cycle), currency: 'INR' };
    },
  });
}
