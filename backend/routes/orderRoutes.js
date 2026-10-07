import express from 'express';
import {
  addOrderItems,
  getOrders,
  getOrderById,
  updateOrder,
  bulkUpdateOrderStatus,
  getAnalytics,
  payOrder,
  createRazorpayOrder,
  verifyRazorpayPayment,
  rescheduleOrder,
  cancelOwnOrder,
  editOrder,
  getChargesPreview,
  refundOrder
} from '../controllers/orderController.js';
import { getOrderMessages, postOrderMessage } from '../controllers/orderMessageController.js';
import { getOrderInvoice, getOrderInvoicePdf, getOrderCreditNote } from '../controllers/invoiceController.js';
import { protect, requirePermission } from '../middleware/authMiddleware.js';
import { createLimiter } from '../middleware/rateLimiter.js';
import quotationRoutes from './quotationRoutes.js';

const router = express.Router();

// 30/15min in production — a real customer places at most a handful of
// orders in that window; well above legitimate use, well below scraping/abuse.
const orderCreateLimiter = createLimiter(30);

router.route('/')
  .post(protect, orderCreateLimiter, addOrderItems)
  .get(protect, getOrders);

router.get('/analytics/summary', protect, getAnalytics);
router.get('/charges-preview', protect, getChargesPreview);
router.put('/bulk/status', protect, requirePermission('order.update'), bulkUpdateOrderStatus);

router.route('/:id')
  .get(protect, getOrderById)
  .put(protect, requirePermission('order.update'), updateOrder);

router.route('/:id/messages')
  .get(protect, getOrderMessages)
  .post(protect, createLimiter(60), postOrderMessage);

router.get('/:id/invoice', protect, getOrderInvoice);
router.get('/:id/credit-note', protect, getOrderCreditNote);
router.get('/:id/invoice.pdf', protect, getOrderInvoicePdf);

// POST /:id/pay marks an order paid WITHOUT any payment (it predates the Razorpay
// flow and nothing in the app calls it). In production that is a way for any
// customer to mark their own order paid, so it only exists outside production,
// where tests and local demos use it, unless ALLOW_SIMULATED_PAYMENTS=true.
const simulatedPaymentsOnly = (req, res, next) => {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SIMULATED_PAYMENTS !== 'true') {
    return res.status(404).json({ message: 'Not found' });
  }
  return next();
};
router.post('/:id/pay', protect, simulatedPaymentsOnly, payOrder);
router.post('/:id/razorpay/create', protect, createRazorpayOrder);
router.post('/:id/razorpay/verify', protect, verifyRazorpayPayment);
router.put('/:id/reschedule', protect, rescheduleOrder);
router.post('/:id/cancel', protect, cancelOwnOrder);
router.put('/:id/edit', protect, createLimiter(60), editOrder);
router.post('/:id/refund', protect, requirePermission('order.refund'), refundOrder);

// Quotation lifecycle for a custom item on an order — see quotationRoutes.js
router.use('/:orderId/items/:orderItemId/quotations', quotationRoutes);

export default router;
