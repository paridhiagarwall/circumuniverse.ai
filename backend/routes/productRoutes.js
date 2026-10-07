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
import { getProductTiers } from '../controllers/priceTierController.js';
import { bulkImportProducts } from '../controllers/productImportController.js';
import { getProductReviews, upsertReview, deleteMyReview } from '../controllers/reviewController.js';
import { protect, requirePermission } from '../middleware/authMiddleware.js';
import { publicTenant } from '../middleware/tenantContext.js';
import { createLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

// Catalogue reads are public so a first-time visitor can browse before
// registering (issue #106). Everything customer- or admin-specific stays
// behind protect; a per-IP limit stands in for the auth wall against scraping.
const publicReadLimiter = createLimiter(300);

router.route('/')
  .get(publicReadLimiter, publicTenant, getProducts)
  .post(protect, requirePermission('product.write'), createProduct);

// Must come before /:id — otherwise Express would match "popular"/"popular-list" as an :id param.
router.post('/bulk', protect, requirePermission('catalogue.import'), createLimiter(20), bulkImportProducts);
router.get('/popular', publicReadLimiter, publicTenant, getPopularProduct);
router.get('/popular-list', publicReadLimiter, publicTenant, getPopularProducts);

router.get('/:id/price-tiers', publicReadLimiter, publicTenant, getProductTiers);

const reviewMutateLimiter = createLimiter(30);
router.route('/:id/reviews')
  .get(protect, getProductReviews)
  .put(protect, reviewMutateLimiter, upsertReview)
  .delete(protect, reviewMutateLimiter, deleteMyReview);

router.route('/:id')
  .get(publicReadLimiter, publicTenant, getProductById)
  .put(protect, requirePermission('product.write'), updateProduct)
  .delete(protect, requirePermission('product.write'), deleteProduct);

export default router;
