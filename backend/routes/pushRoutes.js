import express from 'express';
import { getPushPublicKey, subscribe, unsubscribe } from '../controllers/pushController.js';
import { protect } from '../middleware/authMiddleware.js';
import { createLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();
const limiter = createLimiter(60);

router.get('/public-key', protect, getPushPublicKey);
router.post('/subscribe', protect, limiter, subscribe);
router.delete('/subscribe', protect, limiter, unsubscribe);

export default router;
