import jwt from 'jsonwebtoken';
import { User, Session } from '../models/index.js';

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

      // The user and the session are independent lookups, so they run together:
      // with the database in another datacentre each round trip costs real time
      // and this runs on every authenticated request. The checks below happen in
      // the same order as before.
      const [user, session] = await Promise.all([
        User.findByPk(decoded.id, {
          attributes: ['id', 'name', 'phone', 'phoneCountry', 'email', 'role', 'companyName', 'businessType', 'gstNumber', 'address', 'notificationPrefs', 'isVerified', 'tokenVersion']
        }),
        decoded.sessionId ? Session.findByPk(decoded.sessionId) : null,
      ]);
      req.user = user;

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

export const admin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ message: 'Not authorized as an admin' });
  }
};
