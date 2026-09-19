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

const router = express.Router();

router.route('/')
  .get(protect, getCategories)
  .post(protect, admin, createCategory);

router.post('/:categoryId/subcategories', protect, admin, createSubcategory);
router.route('/subcategories/:id')
  .put(protect, admin, updateSubcategory)
  .delete(protect, admin, deleteSubcategory);

router.route('/:id')
  .get(protect, getCategoryById)
  .put(protect, admin, updateCategory)
  .delete(protect, admin, deleteCategory);

export default router;
