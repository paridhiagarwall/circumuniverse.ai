import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';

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
        attributes: ['id', 'name', 'phone', 'phoneCountry', 'email', 'role', 'companyName', 'gstNumber', 'address', 'notificationPrefs', 'isVerified', 'tokenVersion']
      });

      if (!req.user) {
        return res.status(401).json({ message: 'Not authorized, user not found' });
      }

      // Tokens embed the tokenVersion active at issue time; a password change/reset
      // bumps the stored version, which immediately invalidates every older token.
      if ((decoded.tokenVersion ?? 0) !== req.user.tokenVersion) {
        return res.status(401).json({ message: 'Session expired. Please log in again.' });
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
