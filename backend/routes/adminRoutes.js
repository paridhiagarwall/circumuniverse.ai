import express from 'express';
import { getAuditLog, searchCustomers, getCustomerDetail, getDashboardSummary } from '../controllers/adminController.js';
import { protect, admin } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/audit-log', protect, admin, getAuditLog);
router.get('/customers', protect, admin, searchCustomers);
router.get('/customers/:id', protect, admin, getCustomerDetail);
router.get('/dashboard-summary', protect, admin, getDashboardSummary);

export default router;
