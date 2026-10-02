import express from 'express';
import { getAuditLog } from '../controllers/adminController.js';
import { protect, admin } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/audit-log', protect, admin, getAuditLog);

export default router;
