import express from 'express';
import { getAuditLog, searchCustomers, getCustomerDetail, getDashboardSummary, getOutOfStock, getQuotationAging, searchUsers, updateUserRole } from '../controllers/adminController.js';
import { getUnansweredThreads } from '../controllers/orderMessageController.js';
import { listCustomerPrices, setCustomerPrice } from '../controllers/customerPriceController.js';
import { getAdminSettings, updateSetting } from '../controllers/settingsController.js';
import { getHsnMap, setHsn } from '../controllers/hsnController.js';
import { getStockMap, updateStock, getLowStock } from '../controllers/stockController.js';
import { getAllTiers, setProductTiers } from '../controllers/priceTierController.js';
import { protect, requirePermission } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/audit-log', protect, requirePermission('audit.read'), getAuditLog);
router.get('/customers', protect, requirePermission('customer.read'), searchCustomers);
router.get('/customers/:id', protect, requirePermission('customer.read'), getCustomerDetail);
router.get('/users', protect, requirePermission('user.manage'), searchUsers);
router.put('/users/:id/role', protect, requirePermission('user.manage'), updateUserRole);
router.get('/dashboard-summary', protect, requirePermission('dashboard.read'), getDashboardSummary);
router.get('/customer-prices', protect, requirePermission('price.write'), listCustomerPrices);
router.put('/customer-prices/:userId/:productId', protect, requirePermission('price.write'), setCustomerPrice);
router.get('/price-tiers', protect, requirePermission('stock.read'), getAllTiers);
router.put('/price-tiers/:productId', protect, requirePermission('price.write'), setProductTiers);
router.get('/stock', protect, requirePermission('stock.read'), getStockMap);
router.put('/stock/:productId', protect, requirePermission('stock.write'), updateStock);
router.get('/low-stock', protect, requirePermission('stock.read'), getLowStock);
router.get('/hsn', protect, requirePermission('stock.read'), getHsnMap);
router.put('/hsn/:productId', protect, requirePermission('hsn.write'), setHsn);
router.get('/settings', protect, requirePermission('settings.read'), getAdminSettings);
router.put('/settings/:key', protect, requirePermission('settings.write'), updateSetting);
router.get('/support/unanswered', protect, requirePermission('support.reply'), getUnansweredThreads);
router.get('/quotations/aging', protect, requirePermission('quotation.write'), getQuotationAging);
router.get('/out-of-stock', protect, requirePermission('stock.read'), getOutOfStock);

export default router;
