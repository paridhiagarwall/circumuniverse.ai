import express from 'express';
import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  getPopularProduct,
  getPopularProducts
} from '../controllers/productController.js';
import { bulkImportProducts } from '../controllers/productImportController.js';
import { getProductReviews, upsertReview, deleteMyReview } from '../controllers/reviewController.js';
import { protect, admin } from '../middleware/authMiddleware.js';
import { createLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

router.route('/')
  .get(protect, getProducts)
  .post(protect, admin, createProduct);

// Must come before /:id — otherwise Express would match "popular"/"popular-list" as an :id param.
router.post('/bulk', protect, admin, createLimiter(20), bulkImportProducts);
router.get('/popular', protect, getPopularProduct);
router.get('/popular-list', protect, getPopularProducts);

const reviewMutateLimiter = createLimiter(30);
router.route('/:id/reviews')
  .get(protect, getProductReviews)
  .put(protect, reviewMutateLimiter, upsertReview)
  .delete(protect, reviewMutateLimiter, deleteMyReview);

router.route('/:id')
  .get(protect, getProductById)
  .put(protect, admin, updateProduct)
  .delete(protect, admin, deleteProduct);

export default router;
