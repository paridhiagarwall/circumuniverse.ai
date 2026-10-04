import jwt from 'jsonwebtoken';
import { User, Session } from '../models/index.js';
import { resolveMembership, applyTenantContext } from './tenantContext.js';
import { roleHas } from '../utils/permissions.js';
import { isPlatformAdmin } from '../utils/platform.js';

// Only update lastActiveAt when it's gone stale by this much — avoids a
// write on every single request from an active session.
const SESSION_ACTIVITY_THROTTLE_MS = 5 * 60 * 1000;

// Verifies the bearer token (signature, user, tokenVersion, session) and sets
// req.user, req.sessionId and req.tokenTenantId. Returns { error } instead of
// throwing so the two wrappers below can decide what to do next.
const authenticate = async (req) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer')) {
    return { error: { status: 401, message: 'Not authorized, no token' } };
  }
  try {
    const decoded = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET);

    // The user, the session and the workspace membership are independent
    // lookups, so they run together: with the database in another datacentre each
    // round trip costs real time and this runs on every authenticated request.
    // The checks below happen in the same order as before.
    const [user, session] = await Promise.all([
      User.findByPk(decoded.id, {
        attributes: ['id', 'name', 'phone', 'phoneCountry', 'email', 'role', 'companyName', 'businessType', 'gstNumber', 'address', 'notificationPrefs', 'isVerified', 'tokenVersion']
      }),
      decoded.sessionId ? Session.findByPk(decoded.sessionId) : null,
    ]);
    req.user = user;

    if (!req.user) {
      return { error: { status: 401, message: 'Not authorized, user not found' } };
    }

    // Tokens embed the tokenVersion active at issue time; a password change/reset
    // bumps the stored version, which immediately invalidates every older token.
    if ((decoded.tokenVersion ?? 0) !== req.user.tokenVersion) {
      return { error: { status: 401, message: 'Session expired. Please log in again.' } };
    }

    // A token issued before per-session tracking shipped has no sessionId —
    // treat that as backward compatible rather than force-logging out every
    // existing session at once. Only tokens that do carry one (every login
    // going forward) get the single-device revoke check.
    if (decoded.sessionId) {
      if (!session || session.revokedAt) {
        return { error: { status: 401, message: 'Session expired. Please log in again.' } };
      }
      req.sessionId = decoded.sessionId;

      const staleMs = Date.now() - new Date(session.lastActiveAt).getTime();
      if (staleMs > SESSION_ACTIVITY_THROTTLE_MS) {
        session.lastActiveAt = new Date();
        await session.save();
      }
    }
    req.tokenTenantId = decoded.tenantId;
    return {};
  } catch (error) {
    console.error(error);
    return { error: { status: 401, message: 'Not authorized, token failed' } };
  }
};

// Any route that acts inside a workspace. The workspace comes from the user's
// memberships in the database and the request fails closed: no active
// membership, no access.
export const protect = async (req, res, next) => {
  const auth = await authenticate(req);
  if (auth.error) return res.status(auth.error.status).json({ message: auth.error.message });
  const resolved = await resolveMembership(req.user.id, req.tokenTenantId, req.user);
  if (resolved.error) return res.status(resolved.error.status).json({ message: resolved.error.message });
  applyTenantContext(req, resolved);
  // Support access is for looking, never for changing a tenant's data.
  if (req.support && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return res.status(403).json({ message: 'Support access is read-only' });
  }
  return next();
};

// Account-level routes that must work before a user has a workspace (verify
// email, create a workspace, list workspaces, sessions). The workspace is
// attached when there is one, but its absence is not an error here.
export const protectUser = async (req, res, next) => {
  const auth = await authenticate(req);
  if (auth.error) return res.status(auth.error.status).json({ message: auth.error.message });
  const resolved = await resolveMembership(req.user.id, req.tokenTenantId, req.user);
  if (!resolved.error) applyTenantContext(req, resolved);
  return next();
};

// Platform administrators only (see utils/platform.js). Authenticates like
// protectUser and grants no access to any tenant's data by itself.
export const protectPlatform = async (req, res, next) => {
  const auth = await authenticate(req);
  if (auth.error) return res.status(auth.error.status).json({ message: auth.error.message });
  if (!isPlatformAdmin(req.user)) return res.status(403).json({ message: 'Not authorized' });
  return next();
};

// Gate a route on a permission held by the caller's role in the workspace they
// are acting in. Must come after protect.
export const requirePermission = (permission) => (req, res, next) => {
  if (req.membership && roleHas(req.membership.role, permission)) return next();
  return res.status(403).json({ message: 'Not authorized to do this' });
};

// Any staff member of the workspace (back-office access). Kept under its old
// name so existing route definitions read the same.
export const admin = requirePermission('admin.access');
