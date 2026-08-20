import express from 'express';
import {
  addOrderItems,
  getOrders,
  getOrderById,
  updateOrder,
  deleteOrder,
  getAnalytics
} from '../controllers/orderController.js';
import { protect, admin } from '../middleware/authMiddleware.js';

const router = express.Router();

router.route('/')
  .post(protect, addOrderItems)
  .get(protect, getOrders);

router.get('/analytics/summary', protect, getAnalytics);

router.route('/:id')
  .get(protect, getOrderById)
  .put(protect, admin, updateOrder)
  .delete(protect, admin, deleteOrder);

export default router;
