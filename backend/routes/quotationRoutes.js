import express from 'express';
import {
  createQuotation,
  sendQuotation,
  listQuotations,
  acceptQuotation,
  rejectQuotation
} from '../controllers/quotationController.js';
import { protect, requirePermission } from '../middleware/authMiddleware.js';
import { createLimiter } from '../middleware/rateLimiter.js';

// mergeParams: true so :orderId/:orderItemId from the parent mount (orderRoutes.js)
// are visible on req.params here.
const router = express.Router({ mergeParams: true });

// 50/15min — admin-only, but one admin can be actively pricing many
// customers' requirements in a session.
const quotationCreateLimiter = createLimiter(50);

router.route('/')
  .post(protect, requirePermission('quotation.write'), quotationCreateLimiter, createQuotation)   // admin only — creates or revises
  .get(protect, listQuotations);           // admin (any order) or the order's owner

router.post('/:quotationId/send', protect, requirePermission('quotation.write'), quotationCreateLimiter, sendQuotation); // admin only — publishes a draft
router.post('/:quotationId/accept', protect, acceptQuotation); // order owner only
router.post('/:quotationId/reject', protect, rejectQuotation); // order owner only

export default router;
