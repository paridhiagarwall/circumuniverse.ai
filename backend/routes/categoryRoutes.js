import express from 'express';
import {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
  createSubcategory,
  updateSubcategory,
  deleteSubcategory
} from '../controllers/categoryController.js';
import { protect, admin } from '../middleware/authMiddleware.js';
import { publicTenant } from '../middleware/tenantContext.js';
import { createLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

// Public read so guests can browse the catalogue (issue #106).
const publicReadLimiter = createLimiter(300);

router.route('/')
  .get(publicReadLimiter, publicTenant, getCategories)
  .post(protect, admin, createCategory);

router.post('/:categoryId/subcategories', protect, admin, createSubcategory);
router.route('/subcategories/:id')
  .put(protect, admin, updateSubcategory)
  .delete(protect, admin, deleteSubcategory);

router.route('/:id')
  .get(publicReadLimiter, publicTenant, getCategoryById)
  .put(protect, admin, updateCategory)
  .delete(protect, admin, deleteCategory);

export default router;
