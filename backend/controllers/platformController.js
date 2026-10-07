import { Op } from 'sequelize';
import jwt from 'jsonwebtoken';
import { sequelize, Tenant, TenantMembership, Subscription, Plan, BillingEvent, SupportAccessGrant, User, Order, Product } from '../models/index.js';
import { getEntitlements, currentUsage } from '../utils/entitlements.js';
import { recordAdminAction } from '../utils/auditLog.js';
import { MAX_SUPPORT_GRANT_HOURS } from '../utils/platform.js';

const TENANT_STATUSES = ['trial', 'active', 'suspended', 'closed'];
const SUBSCRIPTION_STATUSES = ['trial', 'active', 'past_due', 'cancelled', 'expired', 'suspended'];
const NUMERIC_LIMITS = ['maxUsers', 'maxProducts', 'maxCustomers', 'maxOrdersPerMonth', 'aiRequestsPerMonth', 'storageMb'];

const audit = (req, tenantId, action, targetType, targetId, details) =>
  recordAdminAction({ tenantId, adminId: req.user.id, action, targetType, targetId, details: { platform: true, ...details } });

const parseDate = (v) => {
  if (v === null) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

// @route GET /api/platform/summary — counts only, from real rows
export const getSummary = async (req, res) => {
  try {
    const [tenants, subs, users, orders, products] = await Promise.all([
      Tenant.findAll({ attributes: ['status', [sequelize.fn('count', sequelize.col('id')), 'n']], group: ['status'], raw: true }),
      Subscription.findAll({ attributes: ['planKey', 'status', [sequelize.fn('count', sequelize.col('id')), 'n']], group: ['planKey', 'status'], raw: true }),
      User.count(), Order.count(), Product.count({ where: { deletedAt: null } }),
    ]);
    res.json({
      tenants: Object.fromEntries(tenants.map((t) => [t.status, Number(t.n)])),
      subscriptions: subs.map((s) => ({ planKey: s.planKey, status: s.status, count: Number(s.n) })),
      totals: { users, orders, products },
    });
  } catch (error) {
    console.error('Error building platform summary:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route GET /api/platform/tenants?search=&status=&page=&pageSize=
export const listTenants = async (req, res) => {
  try {
    const pageSize = Math.min(Number(req.query.pageSize) || 25, 100);
    const page = Math.max(Number(req.query.page) || 1, 1);
    const where = {};
    const search = (req.query.search || '').trim();
    if (search) where[Op.or] = [{ name: { [Op.iLike]: `%${search}%` } }, { slug: { [Op.iLike]: `%${search}%` } }];
    if (req.query.status) where.status = String(req.query.status);

    const { count, rows } = await Tenant.findAndCountAll({
      where, limit: pageSize, offset: (page - 1) * pageSize, order: [['createdAt', 'DESC']],
      include: [{ model: Subscription, as: 'subscription', include: [{ model: Plan, as: 'plan', attributes: ['key', 'name'] }] }],
    });
    const owners = await TenantMembership.findAll({
      where: { tenantId: rows.map((t) => t.id), role: 'owner', status: 'active' },
      include: [{ model: User, as: 'user', attributes: ['email', 'name'] }],
    });
    const ownerOf = {};
    for (const o of owners) (ownerOf[o.tenantId] ||= []).push({ name: o.user.name, email: o.user.email });

    res.json({
      tenants: rows.map((t) => ({
        id: t.id, slug: t.slug, name: t.name, status: t.status, industryTemplate: t.industryTemplate, createdAt: t.createdAt,
        plan: t.subscription?.plan ? { key: t.subscription.plan.key, name: t.subscription.plan.name } : null,
        subscriptionStatus: t.subscription?.status || null,
        owners: ownerOf[t.id] || [],
      })),
      page, pages: Math.ceil(count / pageSize), total: count,
    });
  } catch (error) {
    console.error('Error listing tenants:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route GET /api/platform/tenants/:id
export const getTenant = async (req, res) => {
  try {
    const tenant = await Tenant.findByPk(req.params.id);
    if (!tenant) return res.status(404).json({ message: 'Tenant not found' });
    const ent = await getEntitlements(tenant.id);
    res.json({
      tenant,
      subscription: ent.subscription, plan: ent.plan, state: ent.state, limits: ent.limits,
      usage: await currentUsage(tenant.id),
      billingEvents: await BillingEvent.findAll({ where: { tenantId: tenant.id }, order: [['createdAt', 'DESC']], limit: 20 }),
      supportGrants: await SupportAccessGrant.findAll({ where: { tenantId: tenant.id }, order: [['grantedAt', 'DESC']], limit: 20 }),
    });
  } catch (error) {
    console.error('Error loading tenant:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route PUT /api/platform/tenants/:id/status   body: { status, reason }
export const setTenantStatus = async (req, res) => {
  try {
    const { status } = req.body || {};
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!TENANT_STATUSES.includes(status)) return res.status(400).json({ message: `status must be one of: ${TENANT_STATUSES.join(', ')}` });
    if (['suspended', 'closed'].includes(status) && reason.length < 3) {
      return res.status(400).json({ message: 'A reason is required to suspend or close a workspace' });
    }
    const tenant = await Tenant.findByPk(req.params.id);
    if (!tenant) return res.status(404).json({ message: 'Tenant not found' });
    const previous = tenant.status;
    if (previous !== status) {
      await tenant.update({ status, updatedAt: new Date() });
      await BillingEvent.create({ tenantId: tenant.id, type: `tenant_${status}`, payload: { from: previous, reason: reason || null }, actor: req.user.id });
      await audit(req, tenant.id, 'set_tenant_status', 'Tenant', tenant.id, { from: previous, to: status, reason: reason || null });
    }
    res.json({ id: tenant.id, status: tenant.status });
  } catch (error) {
    console.error('Error setting tenant status:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route PUT /api/platform/tenants/:id/subscription   body: { planKey?, status?, trialEndsAt?, currentPeriodEnd? }
export const setTenantSubscription = async (req, res) => {
  try {
    const { planKey, status } = req.body || {};
    const changes = {};
    if (planKey !== undefined) {
      const plan = await Plan.findByPk(planKey);
      if (!plan) return res.status(400).json({ message: 'Unknown plan' });
      changes.planKey = planKey;
    }
    if (status !== undefined) {
      if (!SUBSCRIPTION_STATUSES.includes(status)) return res.status(400).json({ message: `status must be one of: ${SUBSCRIPTION_STATUSES.join(', ')}` });
      changes.status = status;
    }
    for (const field of ['trialEndsAt', 'currentPeriodEnd']) {
      if (req.body?.[field] !== undefined) {
        const d = parseDate(req.body[field]);
        if (d === undefined) return res.status(400).json({ message: `${field} is not a valid date` });
        changes[field] = d;
      }
    }
    if (!Object.keys(changes).length) return res.status(400).json({ message: 'Nothing to change' });

    const sub = await Subscription.findOne({ where: { tenantId: req.params.id } });
    if (!sub) return res.status(404).json({ message: 'Subscription not found' });
    const before = { planKey: sub.planKey, status: sub.status };
    await sub.update({ ...changes, updatedAt: new Date() });
    await BillingEvent.create({ tenantId: sub.tenantId, type: 'subscription_changed', payload: { before, changes }, actor: req.user.id });
    await audit(req, sub.tenantId, 'set_subscription', 'Subscription', sub.id, { before, changes });
    res.json(sub);
  } catch (error) {
    console.error('Error changing subscription:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route GET /api/platform/plans
export const listPlans = async (req, res) => {
  try {
    res.json(await Plan.findAll({ order: [['key', 'ASC']] }));
  } catch (error) {
    console.error('Error listing plans:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route PUT /api/platform/plans/:key   body: { name?, priceMonthly?, trialDays?, active?, limits? }
export const updatePlan = async (req, res) => {
  try {
    const plan = await Plan.findByPk(req.params.key);
    if (!plan) return res.status(404).json({ message: 'Plan not found' });
    const body = req.body || {};
    const changes = {};
    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || body.name.trim().length < 2) return res.status(400).json({ message: 'name is too short' });
      changes.name = body.name.trim().slice(0, 60);
    }
    if (body.priceMonthly !== undefined) {
      if (body.priceMonthly !== null && !(Number.isInteger(body.priceMonthly) && body.priceMonthly >= 0)) return res.status(400).json({ message: 'priceMonthly must be a whole number of paise, or null' });
      changes.priceMonthly = body.priceMonthly;
    }
    if (body.trialDays !== undefined) {
      if (!(Number.isInteger(body.trialDays) && body.trialDays >= 0 && body.trialDays <= 365)) return res.status(400).json({ message: 'trialDays must be 0 to 365' });
      changes.trialDays = body.trialDays;
    }
    if (body.active !== undefined) {
      if (typeof body.active !== 'boolean') return res.status(400).json({ message: 'active must be true or false' });
      changes.active = body.active;
    }
    if (body.limits !== undefined) {
      const limits = { ...plan.limits };
      for (const [k, v] of Object.entries(body.limits || {})) {
        if (NUMERIC_LIMITS.includes(k)) {
          if (v !== null && !(Number.isInteger(v) && v >= 0)) return res.status(400).json({ message: `${k} must be a whole number or null (unlimited)` });
        } else if (k === 'bulkImport') {
          if (typeof v !== 'boolean') return res.status(400).json({ message: 'bulkImport must be true or false' });
        } else {
          return res.status(400).json({ message: `Unknown limit: ${k}` });
        }
        limits[k] = v;
      }
      changes.limits = limits;
    }
    if (!Object.keys(changes).length) return res.status(400).json({ message: 'Nothing to change' });
    await plan.update(changes);
    // A plan edit affects many tenants, so it is a platform-wide event (no tenant).
    await audit(req, null, 'update_plan', 'Plan', plan.key, { changes });
    res.json(plan);
  } catch (error) {
    console.error('Error updating plan:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Grant the caller read-only access to one tenant for a limited time.
// @route   POST /api/platform/tenants/:id/support-access   body: { reason, hours }
export const grantSupportAccess = async (req, res) => {
  try {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reason.length < 10) return res.status(400).json({ message: 'Give a reason of at least 10 characters (it is shown to the workspace owner)' });
    const hours = Number(req.body?.hours ?? 1);
    if (!(hours > 0 && hours <= MAX_SUPPORT_GRANT_HOURS)) return res.status(400).json({ message: `hours must be between 0 and ${MAX_SUPPORT_GRANT_HOURS}` });
    const tenant = await Tenant.findByPk(req.params.id);
    if (!tenant) return res.status(404).json({ message: 'Tenant not found' });

    const grant = await SupportAccessGrant.create({
      tenantId: tenant.id, platformUserId: req.user.id, reason, expiresAt: new Date(Date.now() + hours * 3600 * 1000),
    });
    await audit(req, tenant.id, 'support_access_granted', 'Tenant', tenant.id, { grantId: grant.id, reason, hours });
    // A token that points at the tenant; the middleware honours it only while a grant is active.
    const token = jwt.sign(
      { id: req.user.id, tokenVersion: req.user.tokenVersion, sessionId: req.sessionId, tenantId: tenant.id },
      process.env.JWT_SECRET, { expiresIn: `${Math.ceil(hours)}h` }
    );
    res.status(201).json({ grant, token });
  } catch (error) {
    console.error('Error granting support access:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route DELETE /api/platform/support-access/:grantId
export const revokeSupportAccess = async (req, res) => {
  try {
    const grant = await SupportAccessGrant.findByPk(req.params.grantId);
    if (!grant || grant.platformUserId !== req.user.id) return res.status(404).json({ message: 'Grant not found' });
    if (!grant.revokedAt) {
      await grant.update({ revokedAt: new Date() });
      await audit(req, grant.tenantId, 'support_access_revoked', 'Tenant', grant.tenantId, { grantId: grant.id });
    }
    res.json({ id: grant.id, revokedAt: grant.revokedAt });
  } catch (error) {
    console.error('Error revoking support access:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
