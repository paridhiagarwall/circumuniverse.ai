import { Category, Subcategory } from '../models/index.js';

// @desc    Fetch all categories with subcategories
// @route   GET /api/categories
// @access  Private (any authenticated user)
export const getCategories = async (req, res) => {
  try {
    const categories = await Category.findAll({
      include: [{ model: Subcategory, as: 'subcategories' }],
      order: [['createdAt', 'ASC']]
    });
    res.json(categories);
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Fetch single category
// @route   GET /api/categories/:id
// @access  Private (any authenticated user)
export const getCategoryById = async (req, res) => {
  try {
    const category = await Category.findByPk(req.params.id, {
      include: [{ model: Subcategory, as: 'subcategories' }]
    });

    if (category) {
      res.json(category);
    } else {
      res.status(404).json({ message: 'Category not found' });
    }
  } catch (error) {
    console.error('Error fetching category:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
