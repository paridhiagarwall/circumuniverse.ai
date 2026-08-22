import express from 'express';
import { getCategories, getCategoryById } from '../controllers/categoryController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', protect, getCategories);
router.get('/:id', protect, getCategoryById);

export default router;
