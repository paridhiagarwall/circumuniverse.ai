import express from 'express';
import { getWishlist, addToWishlist, removeFromWishlist } from '../controllers/wishlistController.js';
import { protect } from '../middleware/authMiddleware.js';
import { createLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

const wishlistMutateLimiter = createLimiter(100);

router.route('/')
  .get(protect, getWishlist)
  .post(protect, wishlistMutateLimiter, addToWishlist);
router.delete('/:productId', protect, wishlistMutateLimiter, removeFromWishlist);

export default router;
