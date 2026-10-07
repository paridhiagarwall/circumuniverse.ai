import express from 'express';
import { protect, requirePermission } from '../middleware/authMiddleware.js';
import { createLimiter } from '../middleware/rateLimiter.js';
import { productDraft } from '../controllers/aiController.js';

const router = express.Router();
router.post('/product-draft', protect, requirePermission('product.write'), createLimiter(30), productDraft);

export default router;
