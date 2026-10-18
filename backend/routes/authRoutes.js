import express from 'express';
import rateLimit from 'express-rate-limit';
import { registerUser, loginUser, verifyLoginOtp, verifyEmail, forgotPassword, resetPassword, getMe, resendCode, resendVerification, updateProfile, changePassword, listSessions, revokeSession, logoutUser } from '../controllers/authController.js';
import { protect, protectUser } from '../middleware/authMiddleware.js';

const router = express.Router();

// 200/15min is a real abuse-prevention limit for production. Outside
// production it was tripping on its own test suite: a full Playwright run
// alone does 150+ registrations (each spec registers a fresh user), so a
// couple of runs back-to-back — completely legitimate local/CI traffic, not
// abuse — would exceed 200 within the window and start failing tests with a
// 429 that has nothing to do with the thing actually being tested.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'production' ? 200 : 5000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many attempts. Please try again later.' }
});

router.post('/register', authLimiter, registerUser);
router.post('/login', authLimiter, loginUser);
router.post('/login/verify-2fa', authLimiter, verifyLoginOtp);
router.post('/verify', protectUser, verifyEmail);
router.post('/resend-code', authLimiter, resendCode);
router.post('/resend-verification', protectUser, authLimiter, resendVerification);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);
router.get('/me', protectUser, getMe);
router.put('/profile', protectUser, updateProfile);
router.put('/change-password', protectUser, changePassword);
router.get('/sessions', protectUser, listSessions);
router.delete('/sessions/:id', protectUser, revokeSession);
router.post('/logout', protectUser, logoutUser);

export default router;
