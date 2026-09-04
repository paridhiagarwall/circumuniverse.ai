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
import { protect, admin } from '../middleware/authMiddleware.js';

const router = express.Router();

router.route('/')
  .get(protect, getProducts)
  .post(protect, admin, createProduct);

// Must come before /:id — otherwise Express would match "popular"/"popular-list" as an :id param.
router.get('/popular', protect, getPopularProduct);
router.get('/popular-list', protect, getPopularProducts);

router.route('/:id')
  .get(protect, getProductById)
  .put(protect, admin, updateProduct)
  .delete(protect, admin, deleteProduct);

export default router;
