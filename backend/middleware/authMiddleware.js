import jwt from 'jsonwebtoken';
import { User, Session } from '../models/index.js';
import { resolveMembership, applyTenantContext } from './tenantContext.js';
import { roleHas } from '../utils/permissions.js';

// Only update lastActiveAt when it's gone stale by this much — avoids a
// write on every single request from an active session.
const SESSION_ACTIVITY_THROTTLE_MS = 5 * 60 * 1000;

export const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      req.user = await User.findByPk(decoded.id, {
        attributes: ['id', 'name', 'phone', 'phoneCountry', 'email', 'role', 'companyName', 'businessType', 'gstNumber', 'address', 'notificationPrefs', 'isVerified', 'tokenVersion']
      });

      if (!req.user) {
        return res.status(401).json({ message: 'Not authorized, user not found' });
      }

      // Tokens embed the tokenVersion active at issue time; a password change/reset
      // bumps the stored version, which immediately invalidates every older token.
      if ((decoded.tokenVersion ?? 0) !== req.user.tokenVersion) {
        return res.status(401).json({ message: 'Session expired. Please log in again.' });
      }

      // A token issued before per-session tracking shipped has no sessionId —
      // treat that as backward compatible rather than force-logging out every
      // existing session at once. Only tokens that do carry one (every login
      // going forward) get the single-device revoke check.
      if (decoded.sessionId) {
        const session = await Session.findByPk(decoded.sessionId);
        if (!session || session.revokedAt) {
          return res.status(401).json({ message: 'Session expired. Please log in again.' });
        }
        req.sessionId = decoded.sessionId;

        const staleMs = Date.now() - new Date(session.lastActiveAt).getTime();
        if (staleMs > SESSION_ACTIVITY_THROTTLE_MS) {
          session.lastActiveAt = new Date();
          await session.save();
        }
      }

      // Which workspace this request acts in comes from the user's memberships
      // in the database. Fails closed: no active membership, no access.
      const resolved = await resolveMembership(req.user.id, decoded.tenantId);
      if (resolved.error) {
        return res.status(resolved.error.status).json({ message: resolved.error.message });
      }
      applyTenantContext(req, resolved);

      next();
    } catch (error) {
      console.error(error);
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }

  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }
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
