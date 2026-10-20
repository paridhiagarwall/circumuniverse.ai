import jwt from 'jsonwebtoken';
import { sequelize, Tenant, TenantMembership, Subscription, Plan, BillingEvent, AppSetting, Category, Subcategory, ProductAttributeDefinition, Product } from '../models/index.js';
import { uniqueSlug, slugify } from '../utils/slug.js';
import { validateSetting, getSetting } from '../utils/settings.js';
import { INDUSTRY_TEMPLATES, templateKeys } from '../utils/industryTemplates.js';
import { getEntitlements, currentUsage, assertWithinPlan, sendPlanLimit } from '../utils/entitlements.js';
import { recordAdminAction } from '../utils/auditLog.js';
import { resolveMembership } from '../middleware/tenantContext.js';
import { tenantDb } from '../utils/tenantScope.js';
import { STAFF_ROLES } from '../utils/permissions.js';
import { Op } from 'sequelize';
import { validateBrand, presentStorefront } from '../utils/brand.js';

const MAX_OWNED_WORKSPACES = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

const isTimeZone = (tz) => {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
};
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const present = (tenant, membership) => ({
  id: tenant.id, slug: tenant.slug, name: tenant.name, status: tenant.status,
  industryTemplate: tenant.industryTemplate, country: tenant.country, currency: tenant.currency, timezone: tenant.timezone,
  brand: tenant.brand || {},
  ...(membership ? { role: membership.role } : {}),
});

const signToken = (req, tenantId) => jwt.sign(
  { id: req.user.id, tokenVersion: req.user.tokenVersion, sessionId: req.sessionId, tenantId },
  process.env.JWT_SECRET,
  { expiresIn: '30d' }
);

// @route GET /api/workspaces/templates   (public)
export const listTemplates = (req, res) => {
  res.json(templateKeys().map((key) => ({ key, name: INDUSTRY_TEMPLATES[key].name })));
};

// @desc    Self-service signup of a business: creates the workspace, makes the
//          caller its owner, starts a trial and seeds the chosen template.
// @route   POST /api/workspaces
export const createWorkspace = async (req, res) => {
  try {
    if (!req.user.isVerified) {
      return res.status(403).json({ message: 'Verify your email before creating a workspace.' });
    }
    const name = str(req.body.name, 100);
    if (name.length < 2) return res.status(400).json({ message: 'Business name must be at least 2 characters.' });

    const industryTemplate = req.body.industryTemplate || 'general';
    if (!templateKeys().includes(industryTemplate)) {
      return res.status(400).json({ message: `industryTemplate must be one of: ${templateKeys().join(', ')}` });
    }
    const country = (str(req.body.country, 20) || 'IN').toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) return res.status(400).json({ message: 'country must be a 2-letter code' });
    const currency = (str(req.body.currency, 20) || 'INR').toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) return res.status(400).json({ message: 'currency must be a 3-letter code' });
    const timezone = str(req.body.timezone, 60) || 'Asia/Kolkata';
    if (!isTimeZone(timezone)) return res.status(400).json({ message: 'timezone is not valid' });

    // Seller details printed on invoices. Optional now; invoicing refuses to
    // issue until they are complete, so nothing wrong is ever printed.
    const seller = { legalName: name, gstin: str(req.body.gstin, 15), address: str(req.body.address, 400), invoicePrefix: '', stateCode: '' };
    if (seller.gstin) seller.stateCode = seller.gstin.slice(0, 2);
    const sellerCheck = validateSetting('seller', seller);
    if (sellerCheck.error) return res.status(400).json({ message: sellerCheck.error });

    const owned = await TenantMembership.count({ where: { userId: req.user.id, role: 'owner', status: 'active' } });
    if (owned >= MAX_OWNED_WORKSPACES) {
      return res.status(400).json({ message: `You can own at most ${MAX_OWNED_WORKSPACES} workspaces.` });
    }

    const trialPlan = await Plan.findByPk('trial');
    if (!trialPlan) return res.status(503).json({ message: 'Signup is not available right now.' });

    const tenant = await sequelize.transaction(async (transaction) => {
      const created = await Tenant.create({
        slug: await uniqueSlug(Tenant, name), name, status: 'trial', industryTemplate, country, currency, timezone,
      }, { transaction });
      await TenantMembership.create({ userId: req.user.id, tenantId: created.id, role: 'owner' }, { transaction });
      await AppSetting.upsert({ tenantId: created.id, key: 'seller', value: sellerCheck.value, updatedBy: req.user.id, updatedAt: new Date() }, { transaction });
      await Subscription.create({
        tenantId: created.id, planKey: trialPlan.key, status: 'trial',
        trialEndsAt: new Date(Date.now() + trialPlan.trialDays * DAY_MS),
      }, { transaction });
      await BillingEvent.create({ tenantId: created.id, type: 'trial_started', payload: { planKey: trialPlan.key, trialDays: trialPlan.trialDays }, actor: req.user.id }, { transaction });
      for (const [i, attr] of INDUSTRY_TEMPLATES[industryTemplate].attributes.entries()) {
        // eslint-disable-next-line no-await-in-loop
        await ProductAttributeDefinition.create({ ...attr, tenantId: created.id, sortOrder: i }, { transaction });
      }
      for (const cat of INDUSTRY_TEMPLATES[industryTemplate].categories) {
        // eslint-disable-next-line no-await-in-loop
        const c = await Category.create({ tenantId: created.id, slug: await uniqueSlugIn(Category, created.id, cat.nameEn, transaction), nameEn: cat.nameEn, nameHi: cat.nameHi, icon: cat.icon || null }, { transaction });
        for (const sub of cat.subcategories) {
          // eslint-disable-next-line no-await-in-loop
          await Subcategory.create({ tenantId: created.id, slug: await uniqueSlugIn(Subcategory, created.id, sub.nameEn, transaction), nameEn: sub.nameEn, nameHi: sub.nameHi, categoryId: c.id }, { transaction });
        }
      }
      return created;
    });

    await recordAdminAction({ tenantId: tenant.id, adminId: req.user.id, action: 'create_workspace', targetType: 'Tenant', targetId: tenant.id, details: { name, industryTemplate } });
    res.status(201).json({
      workspace: present(tenant, { role: 'owner' }),
      // A token that already points at the new workspace, so the client can switch at once.
      token: signToken(req, tenant.id),
    });
  } catch (error) {
    console.error('Error creating workspace:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// Slug unique within one tenant (slugs are per tenant now), for rows inserted
// inside a transaction before the tenant is visible to the scoped helper.
const uniqueSlugIn = async (Model, tenantId, name, transaction) => {
  const base = slugify(name);
  let slug = base; let n = 2;
  // eslint-disable-next-line no-await-in-loop
  while (await Model.findOne({ where: { tenantId, slug }, transaction })) { slug = `${base}-${n}`; n += 1; }
  return slug;
};

// @route GET /api/workspaces   — the workspaces the caller belongs to
export const listWorkspaces = async (req, res) => {
  try {
    const memberships = await TenantMembership.findAll({
      where: { userId: req.user.id, status: 'active' },
      include: [{ model: Tenant, as: 'tenant' }],
      order: [['joinedAt', 'ASC']],
    });
    res.json({
      activeWorkspaceId: req.tenantId || null,
      workspaces: memberships.map((m) => present(m.tenant, m)),
    });
  } catch (error) {
    console.error('Error listing workspaces:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route POST /api/workspaces/switch   body: { tenantId }
export const switchWorkspace = async (req, res) => {
  try {
    const { tenantId } = req.body || {};
    if (typeof tenantId !== 'string') return res.status(400).json({ message: 'tenantId is required' });
    const resolved = await resolveMembership(req.user.id, tenantId);
    // resolveMembership falls back to the first workspace when the hint is not
    // a membership; switching must be an exact match or it is refused.
    if (resolved.error || resolved.membership.tenantId !== tenantId) {
      return res.status(403).json({ message: 'You are not a member of that workspace' });
    }
    res.json({ workspace: present(resolved.tenant, resolved.membership), token: signToken(req, tenantId) });
  } catch (error) {
    console.error('Error switching workspace:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route GET /api/workspaces/current — plan, limits and usage for the active workspace
export const getCurrentWorkspace = async (req, res) => {
  try {
    if (!req.tenant) return res.status(403).json({ message: 'No active workspace for this account' });
    const ent = await getEntitlements(req.tenantId);
    res.json({
      workspace: present(req.tenant, req.membership),
      subscription: ent.subscription && {
        planKey: ent.subscription.planKey, planName: ent.plan?.name, status: ent.subscription.status, state: ent.state,
        trialEndsAt: ent.subscription.trialEndsAt, currentPeriodEnd: ent.subscription.currentPeriodEnd,
      },
      limits: ent.limits,
      usage: await currentUsage(req.tenantId),
    });
  } catch (error) {
    console.error('Error loading workspace:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route PUT /api/workspaces/current/brand   body: { tagline?, primaryColor?, logoUrl? }
// @access settings.write
export const updateBrand = async (req, res) => {
  try {
    const checked = validateBrand(req.body);
    if (checked.error) return res.status(400).json({ message: checked.error });
    // Merge: fields not sent stay; a field sent empty is cleared by validateBrand omitting it.
    const merged = { ...(req.tenant.brand || {}) };
    for (const key of ['tagline', 'primaryColor', 'logoUrl']) {
      if (req.body[key] !== undefined) {
        if (checked.value[key] === undefined) delete merged[key]; else merged[key] = checked.value[key];
      }
    }
    await Tenant.update({ brand: merged, updatedAt: new Date() }, { where: { id: req.tenantId } });
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'update_brand', targetType: 'Tenant', targetId: req.tenantId, details: { fields: Object.keys(checked.value) } });
    res.json({ brand: merged });
  } catch (error) {
    console.error('Error updating brand:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route GET /api/storefront/:slug   (public) — name and brand of an open storefront
export const getStorefront = async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ where: { slug: String(req.params.slug).toLowerCase().slice(0, 80) } });
    if (!tenant || !['trial', 'active'].includes(tenant.status)) return res.status(404).json({ message: 'Store not found' });
    res.json(presentStorefront(tenant));
  } catch (error) {
    console.error('Error loading storefront:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Public, cross-tenant business directory — the one place a buyer
//          can search across every business on the platform instead of
//          needing a direct /t/:slug link. Returns only what presentStorefront
//          already treats as public (never owners/billing, unlike the
//          platform-admin tenant list).
// @route   GET /api/businesses?search=&page=&pageSize=   (public)
export const listBusinesses = async (req, res) => {
  try {
    const pageSize = Math.min(Number(req.query.pageSize) || 20, 50);
    const page = Math.max(Number(req.query.page) || 1, 1);
    const where = { status: { [Op.in]: ['trial', 'active'] } };
    const search = (req.query.search || '').trim();
    if (search) where.name = { [Op.iLike]: `%${search}%` };

    const { count, rows } = await Tenant.findAndCountAll({
      where, limit: pageSize, offset: (page - 1) * pageSize, order: [['createdAt', 'DESC']],
    });

    // What a tenant sells (product/service/both) — a nice-to-have filter cue,
    // computed from real catalogue rows rather than a stored flag that could
    // drift out of date.
    const tenantIds = rows.map((t) => t.id);
    const typeCounts = tenantIds.length
      ? await Product.findAll({
          where: { tenantId: tenantIds, deletedAt: null },
          attributes: ['tenantId', 'type'],
          group: ['tenantId', 'type'], raw: true,
        })
      : [];
    const flagsByTenant = {};
    for (const row of typeCounts) {
      const flags = (flagsByTenant[row.tenantId] ||= { offersProducts: false, offersServices: false });
      if (row.type === 'service') flags.offersServices = true; else flags.offersProducts = true;
    }

    res.json({
      businesses: rows.map((t) => ({
        slug: t.slug, name: t.name,
        tagline: t.brand?.tagline || '', logoUrl: t.brand?.logoUrl || null, primaryColor: t.brand?.primaryColor || null,
        industryTemplate: t.industryTemplate,
        offersProducts: flagsByTenant[t.id]?.offersProducts ?? false,
        offersServices: flagsByTenant[t.id]?.offersServices ?? false,
      })),
      page, pages: Math.ceil(count / pageSize), total: count,
    });
  } catch (error) {
    console.error('Error listing businesses:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Lets an account that already exists become a customer of a
//          business it has no membership for yet — registerUser does this
//          for a brand-new account via `tenantSlug`; this is the equivalent
//          for someone who's already logged in and discovers a new business.
// @route   POST /api/workspaces/join   body: { tenantSlug }
// @access  Any authenticated account (not yet scoped to this tenant)
export const joinWorkspace = async (req, res) => {
  try {
    const { tenantSlug } = req.body || {};
    if (typeof tenantSlug !== 'string' || !tenantSlug.trim()) {
      return res.status(400).json({ message: 'tenantSlug is required' });
    }
    const tenant = await Tenant.findOne({ where: { slug: tenantSlug.trim().toLowerCase() } });
    if (!tenant || !['trial', 'active'].includes(tenant.status)) {
      return res.status(404).json({ message: 'Workspace not found' });
    }

    let membership = await TenantMembership.findOne({ where: { userId: req.user.id, tenantId: tenant.id } });
    if (!membership) {
      try { await assertWithinPlan(tenant.id, 'customer'); } catch (limitError) {
        if (sendPlanLimit(res, limitError)) return;
        throw limitError;
      }
      membership = await TenantMembership.create({ userId: req.user.id, tenantId: tenant.id, role: 'customer', status: 'active' });
    } else if (membership.status !== 'active') {
      membership.status = 'active';
      await membership.save();
    }

    res.json({ workspace: present(tenant, membership), token: signToken(req, tenant.id) });
  } catch (error) {
    console.error('Error joining workspace:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route GET /api/workspaces/current/checklist — first-steps list worked out from
// the workspace's real data, so a step is done only when it really is.
// @access admin.access
export const getChecklist = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const [seller, categories, products, orders, staff] = await Promise.all([
      getSetting('seller', req.tenantId),
      db.Category.count(),
      db.Product.count({ where: { deletedAt: null } }),
      db.Order.count(),
      TenantMembership.count({ where: { tenantId: req.tenantId, status: 'active', role: { [Op.in]: STAFF_ROLES } } }),
    ]);
    const brand = req.tenant.brand || {};
    const steps = [
      { key: 'seller', title: 'Add your business details', path: '/admin/settings', done: !!(seller.legalName && String(seller.legalName).trim()) },
      { key: 'category', title: 'Create a category', path: '/admin/categories', done: categories > 0 },
      { key: 'product', title: 'Add your first product', path: '/admin/products', done: products > 0 },
      { key: 'brand', title: 'Set up your storefront look', path: '/admin/settings', done: !!(brand.tagline || brand.primaryColor || brand.logoUrl) },
      { key: 'team', title: 'Add a teammate', path: '/admin/users', done: staff > 1 },
      { key: 'order', title: 'Receive your first order', path: `/t/${req.tenant.slug}`, done: orders > 0 },
    ];
    res.json({ steps, completed: steps.filter((s) => s.done).length, total: steps.length });
  } catch (error) {
    console.error('Error building checklist:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
