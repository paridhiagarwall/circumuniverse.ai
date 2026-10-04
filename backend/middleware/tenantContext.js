import jwt from 'jsonwebtoken';
import { Tenant, TenantMembership } from '../models/index.js';
import { DEFAULT_TENANT_ID } from '../models/tenantColumn.js';

const USABLE_TENANT_STATUSES = ['trial', 'active'];

// Finds the workspace a signed-in user is acting in, from the database only.
// `requestedTenantId` is a hint from the token; it is honoured only when the
// user really has an active membership there, so a forged value gains nothing.
// Returns { membership, tenant } or { error: { status, message } }.
export const resolveMembership = async (userId, requestedTenantId) => {
  const memberships = await TenantMembership.findAll({
    where: { userId, status: 'active' },
    include: [{ model: Tenant, as: 'tenant' }],
    order: [['joinedAt', 'ASC'], ['id', 'ASC']],
  });
  if (!memberships.length) {
    return { error: { status: 403, message: 'No active workspace for this account' } };
  }
  const chosen = (requestedTenantId && memberships.find((m) => m.tenantId === requestedTenantId)) || memberships[0];
  if (!chosen.tenant || !USABLE_TENANT_STATUSES.includes(chosen.tenant.status)) {
    return { error: { status: 403, message: 'This workspace is not active' } };
  }
  return { membership: chosen, tenant: chosen.tenant };
};

export const applyTenantContext = (req, { membership, tenant }) => {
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
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer')) {
    try {
      const decoded = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET);
      const resolved = await resolveMembership(decoded.id, decoded.tenantId);
      if (!resolved.error) applyTenantContext(req, resolved);
    } catch {
      // Invalid token on a public route: treat as a guest.
    }
  }
  next();
};
