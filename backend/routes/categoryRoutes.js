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
import { protect, requirePermission } from '../middleware/authMiddleware.js';
import { publicTenant } from '../middleware/tenantContext.js';
import { createLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

// Public read so guests can browse the catalogue (issue #106).
const publicReadLimiter = createLimiter(300);

router.route('/')
  .get(publicReadLimiter, publicTenant, getCategories)
  .post(protect, requirePermission('category.write'), createCategory);

router.post('/:categoryId/subcategories', protect, requirePermission('category.write'), createSubcategory);
router.route('/subcategories/:id')
  .put(protect, requirePermission('category.write'), updateSubcategory)
  .delete(protect, requirePermission('category.write'), deleteSubcategory);

router.route('/:id')
  .get(publicReadLimiter, publicTenant, getCategoryById)
  .put(protect, requirePermission('category.write'), updateCategory)
  .delete(protect, requirePermission('category.write'), deleteCategory);

export default router;
