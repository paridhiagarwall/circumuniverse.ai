import express from 'express';
import { chat, getStatus } from '../controllers/circumlyController.js';
import { protect } from '../middleware/authMiddleware.js';
import { createLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

// Every chat turn is a paid/metered model call — cap it per IP.
const chatLimiter = createLimiter(60);

router.get('/status', protect, getStatus);
router.post('/chat', protect, chatLimiter, chat);

export default router;
