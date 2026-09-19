import express from 'express';
import {
  getCart,
  addToCart,
  updateCartItem,
  removeCartItem
} from '../controllers/cartController.js';
import { protect } from '../middleware/authMiddleware.js';
import { createLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

// 100/15min — cart mutations happen far more often than order creation
// (every add/qty-change/remove), but still bounded well below abuse volume.
const cartMutateLimiter = createLimiter(100);

router.route('/')
  .get(protect, getCart)
  .post(protect, cartMutateLimiter, addToCart);

router.route('/:id')
  .put(protect, cartMutateLimiter, updateCartItem)
  .delete(protect, cartMutateLimiter, removeCartItem);

export default router;
