import express from 'express';
import { getAuditLog, searchCustomers, getCustomerDetail, getDashboardSummary, getOutOfStock, getQuotationAging, searchUsers, updateUserRole } from '../controllers/adminController.js';
import { getUnansweredThreads } from '../controllers/orderMessageController.js';
import { getAdminSettings, updateSetting } from '../controllers/settingsController.js';
import { getHsnMap, setHsn } from '../controllers/hsnController.js';
import { getStockMap, updateStock, getLowStock } from '../controllers/stockController.js';
import { getAllTiers, setProductTiers } from '../controllers/priceTierController.js';
import { protect, admin } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/audit-log', protect, admin, getAuditLog);
router.get('/customers', protect, admin, searchCustomers);
router.get('/customers/:id', protect, admin, getCustomerDetail);
router.get('/users', protect, admin, searchUsers);
router.put('/users/:id/role', protect, admin, updateUserRole);
router.get('/dashboard-summary', protect, admin, getDashboardSummary);
router.get('/price-tiers', protect, admin, getAllTiers);
router.put('/price-tiers/:productId', protect, admin, setProductTiers);
router.get('/stock', protect, admin, getStockMap);
router.put('/stock/:productId', protect, admin, updateStock);
router.get('/low-stock', protect, admin, getLowStock);
router.get('/hsn', protect, admin, getHsnMap);
router.put('/hsn/:productId', protect, admin, setHsn);
router.get('/settings', protect, admin, getAdminSettings);
router.put('/settings/:key', protect, admin, updateSetting);
router.get('/support/unanswered', protect, admin, getUnansweredThreads);
router.get('/quotations/aging', protect, admin, getQuotationAging);
router.get('/out-of-stock', protect, admin, getOutOfStock);

export default router;
