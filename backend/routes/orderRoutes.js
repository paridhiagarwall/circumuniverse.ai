import express from 'express';
import {
  addOrderItems,
  getOrders,
  getOrderById,
  updateOrder,
  deleteOrder,
  getAnalytics,
  payOrder,
  createRazorpayOrder,
  verifyRazorpayPayment,
  rescheduleOrder,
  refundOrder
} from '../controllers/orderController.js';
import { protect, admin } from '../middleware/authMiddleware.js';
import quotationRoutes from './quotationRoutes.js';

const router = express.Router();

router.route('/')
  .post(protect, addOrderItems)
  .get(protect, getOrders);

router.get('/analytics/summary', protect, getAnalytics);

router.route('/:id')
  .get(protect, getOrderById)
  .put(protect, admin, updateOrder)
  .delete(protect, admin, deleteOrder);

router.post('/:id/pay', protect, payOrder);
router.post('/:id/razorpay/create', protect, createRazorpayOrder);
router.post('/:id/razorpay/verify', protect, verifyRazorpayPayment);
router.put('/:id/reschedule', protect, rescheduleOrder);
router.post('/:id/refund', protect, admin, refundOrder);

// Quotation lifecycle for a custom item on an order — see quotationRoutes.js
router.use('/:orderId/items/:orderItemId/quotations', quotationRoutes);

export default router;
