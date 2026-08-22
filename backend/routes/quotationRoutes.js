import express from 'express';
import {
  createQuotation,
  listQuotations,
  acceptQuotation,
  rejectQuotation
} from '../controllers/quotationController.js';
import { protect, admin } from '../middleware/authMiddleware.js';

// mergeParams: true so :orderId/:orderItemId from the parent mount (orderRoutes.js)
// are visible on req.params here.
const router = express.Router({ mergeParams: true });

router.route('/')
  .post(protect, admin, createQuotation)   // admin only — creates or revises
  .get(protect, listQuotations);           // admin (any order) or the order's owner

router.post('/:quotationId/accept', protect, acceptQuotation); // order owner only
router.post('/:quotationId/reject', protect, rejectQuotation); // order owner only

export default router;
