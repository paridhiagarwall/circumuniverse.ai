import { Op } from 'sequelize';
import { Plan, Subscription, UsageRecord, Product, TenantMembership, Order, Category } from '../models/index.js';
import { STAFF_ROLES } from './permissions.js';

// What a tenant's plan allows, and whether it still may use the platform.
// Controllers ask this module; they never look at plan names. Nothing here
// deletes data: a lapsed or downgraded tenant keeps everything and is only
// refused NEW usage, and an upgrade restores access at once.

const DAY_MS = 24 * 60 * 60 * 1000;
// After a trial or paid period lapses, the tenant keeps working for this long
// so customers' orders are not cut off the moment a card fails.
export const GRACE_DAYS = 7;

export class PlanLimitError extends Error {
  constructor(message, limitKey) { super(message); this.name = 'PlanLimitError'; this.code = 'PLAN_LIMIT'; this.limitKey = limitKey; }
}

// { plan, subscription, limits, state } where state is one of
// 'active' | 'trial' | 'grace' | 'restricted' | 'suspended'.
export const getEntitlements = async (tenantId, now = new Date()) => {
  const subscription = await Subscription.findOne({ where: { tenantId }, include: [{ model: Plan, as: 'plan' }] });
  if (!subscription) {
    // A tenant with no subscription row has no entitlements at all (fail closed).
    return { plan: null, subscription: null, limits: {}, state: 'restricted' };
  }
  const limits = subscription.plan?.limits || {};
  let state = 'active';
  if (subscription.status === 'suspended') state = 'suspended';
  else if (subscription.status === 'trial' || subscription.status === 'active' || subscription.status === 'past_due') {
    const endsAt = subscription.status === 'trial' ? subscription.trialEndsAt : subscription.currentPeriodEnd;
    if (endsAt && new Date(endsAt) < now) {
      state = now - new Date(endsAt) <= GRACE_DAYS * DAY_MS ? 'grace' : 'restricted';
    } else {
      state = subscription.status === 'trial' ? 'trial' : 'active';
    }
  } else {
    // cancelled | expired
    state = 'restricted';
  }
  return { plan: subscription.plan, subscription, limits, state };
};

const monthStart = (now = new Date()) => new Date(now.getFullYear(), now.getMonth(), 1);

export const currentUsage = async (tenantId, now = new Date()) => {
  const [products, categories, staff, customers, ordersThisMonth, aiThisMonth] = await Promise.all([
    Product.count({ where: { tenantId, deletedAt: null } }),
    Category.count({ where: { tenantId } }),
    TenantMembership.count({ where: { tenantId, status: 'active', role: { [Op.in]: STAFF_ROLES } } }),
    TenantMembership.count({ where: { tenantId, status: 'active', role: 'customer' } }),
    Order.count({ where: { tenantId, createdAt: { [Op.gte]: monthStart(now) } } }),
    UsageRecord.sum('quantity', { where: { tenantId, metric: 'ai_request', createdAt: { [Op.gte]: monthStart(now) } } }),
  ]);
  return { products, categories, users: staff, customers, ordersThisMonth, aiRequestsThisMonth: aiThisMonth || 0 };
};

const RESTRICTED_STATES = ['restricted', 'suspended'];

// Throws PlanLimitError when the tenant may not add `adding` more of something.
//   kind: 'product' | 'user' | 'customer' | 'order' | 'ai' | 'bulkImport'
export const assertWithinPlan = async (tenantId, kind, { adding = 1, now = new Date() } = {}) => {
  const ent = await getEntitlements(tenantId, now);
  if (RESTRICTED_STATES.includes(ent.state)) {
    // Orders from customers keep flowing during grace, but not once restricted.
    throw new PlanLimitError(
      ent.state === 'suspended' ? 'This workspace is suspended.' : 'This workspace\'s plan has lapsed. Renew or upgrade to continue.',
      'state'
    );
  }
  const limits = ent.limits;
  const check = async (limitKey, counter, label) => {
    const limit = limits[limitKey];
    if (limit === null || limit === undefined) return;
    const used = await counter();
    if (used + adding > limit) {
      throw new PlanLimitError(`Your plan allows ${limit} ${label}. Upgrade to add more.`, limitKey);
    }
  };
  const usage = () => currentUsage(tenantId, now);
  switch (kind) {
    case 'product': await check('maxProducts', async () => (await usage()).products, 'products'); break;
    case 'user': await check('maxUsers', async () => (await usage()).users, 'team members'); break;
    case 'customer': await check('maxCustomers', async () => (await usage()).customers, 'customers'); break;
    case 'order': await check('maxOrdersPerMonth', async () => (await usage()).ordersThisMonth, 'orders per month'); break;
    case 'ai': await check('aiRequestsPerMonth', async () => (await usage()).aiRequestsThisMonth, 'AI requests per month'); break;
    case 'bulkImport':
      if (limits.bulkImport === false) throw new PlanLimitError('Bulk import is not included in your plan.', 'bulkImport');
      break;
    default: throw new Error(`Unknown plan limit kind: ${kind}`);
  }
  return ent;
};

export const recordUsage = (tenantId, metric, quantity = 1, meta = null) =>
  UsageRecord.create({ tenantId, metric, quantity, meta });

// Express helper: answers 403 with a machine-readable code when a plan check
// fails, otherwise rethrows.
export const sendPlanLimit = (res, error) => {
  if (error instanceof PlanLimitError) {
    res.status(403).json({ message: error.message, code: error.code, limit: error.limitKey });
    return true;
  }
  return false;
};
