import express from 'express';
import { chat, getStatus, submitFeedback, addFeedbackComment, sendTranscript } from '../controllers/circumlyController.js';
import { protect } from '../middleware/authMiddleware.js';
import { createLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

// Every chat turn is a paid/metered model call — cap it per IP.
const chatLimiter = createLimiter(60);
const feedbackLimiter = createLimiter(30);
// Each call sends an email — keep it well below abuse territory.
const transcriptLimiter = createLimiter(10);

router.get('/status', protect, getStatus);
router.post('/chat', protect, chatLimiter, chat);
router.post('/feedback', protect, feedbackLimiter, submitFeedback);
router.patch('/feedback/:id', protect, feedbackLimiter, addFeedbackComment);
router.post('/transcript', protect, transcriptLimiter, sendTranscript);

export default router;
