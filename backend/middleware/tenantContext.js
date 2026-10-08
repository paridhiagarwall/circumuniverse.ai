import jwt from 'jsonwebtoken';
import { Op } from 'sequelize';
import { Tenant, TenantMembership, TenantRole, SupportAccessGrant } from '../models/index.js';
import { isPlatformAdmin } from '../utils/platform.js';
import { DEFAULT_TENANT_ID } from '../models/tenantColumn.js';

const USABLE_TENANT_STATUSES = ['trial', 'active'];

// Finds the workspace a signed-in user is acting in, from the database only.
// `requestedTenantId` is a hint from the token; it is honoured only when the
// user really has an active membership there, so a forged value gains nothing.
// Returns { membership, tenant } or { error: { status, message } }.
export const resolveMembership = async (userId, requestedTenantId, user = null) => {
  const memberships = await TenantMembership.findAll({
    where: { userId, status: 'active' },
    include: [{ model: Tenant, as: 'tenant' }],
    order: [['joinedAt', 'ASC'], ['id', 'ASC']],
  });
  // A platform administrator with an active support grant for the requested
  // workspace gets a read-only view of it (role 'viewer', flagged `support`).
  // Without a grant the hint is ignored like any other non-membership.
  if (requestedTenantId && user && isPlatformAdmin(user) && !memberships.some((m) => m.tenantId === requestedTenantId)) {
    const grant = await SupportAccessGrant.findOne({
      where: { tenantId: requestedTenantId, platformUserId: user.id, revokedAt: null, expiresAt: { [Op.gt]: new Date() } },
    });
    const tenant = grant && await Tenant.findByPk(requestedTenantId);
    if (tenant) {
      return { membership: { userId: user.id, tenantId: tenant.id, role: 'viewer', status: 'active', support: true, grantId: grant.id }, tenant, support: true };
    }
  }
  if (!memberships.length) {
    return { error: { status: 403, message: 'No active workspace for this account' } };
  }
  const chosen = (requestedTenantId && memberships.find((m) => m.tenantId === requestedTenantId)) || memberships[0];
  if (!chosen.tenant || !USABLE_TENANT_STATUSES.includes(chosen.tenant.status)) {
    return { error: { status: 403, message: 'This workspace is not active' } };
  }
  // A custom-role member's permissions come from their TenantRole, looked up by
  // id AND workspace so a role id from another workspace gives nothing.
  if (chosen.role === 'custom') {
    const role = chosen.roleId && await TenantRole.findOne({ where: { id: chosen.roleId, tenantId: chosen.tenantId } });
    chosen.customPermissions = role?.permissions || [];
  }
  return { membership: chosen, tenant: chosen.tenant };
};

export const applyTenantContext = (req, { membership, tenant, support = false }) => {
  req.support = support;
  req.membership = membership;
  req.tenant = tenant;
  req.tenantId = tenant.id;
};

// For public routes (catalogue browsing without signing in). A visitor with a
// valid token sees their own workspace's public data; anyone else sees the
// default workspace, which stays the only public storefront until tenant
// storefront addressing (/t/:slug) lands. It never rejects: a bad or missing
// token just means "default workspace".
export const publicTenant = async (req, res, next) => {
  req.tenantId = DEFAULT_TENANT_ID;
  // A storefront page (/t/:slug) names its store in this header. It only chooses
  // which store's public catalogue is read; it never grants any access. An
  // unknown or closed store is a 404 rather than silently showing another's goods.
  let storeId = null;
  const slug = req.headers['x-tenant-slug'];
  if (typeof slug === 'string' && slug) {
    const store = await Tenant.findOne({ where: { slug: slug.toLowerCase().slice(0, 80) } });
    if (!store || !USABLE_TENANT_STATUSES.includes(store.status)) {
      return res.status(404).json({ message: 'Store not found' });
    }
    storeId = store.id;
    req.tenantId = storeId;
  }
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer')) {
    try {
      const decoded = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET);
      // Ask for the store's membership when one was named, so a member browsing
      // their own store keeps their member context (prices, role).
      const resolved = await resolveMembership(decoded.id, storeId || decoded.tenantId);
      if (!resolved.error && (!storeId || resolved.tenant.id === storeId)) applyTenantContext(req, resolved);
    } catch {
      // Invalid token on a public route: treat as a guest.
    }
  }
  next();
};
