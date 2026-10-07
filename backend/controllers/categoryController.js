import { Subcategory } from '../models/index.js';
import { tenantDb } from '../utils/tenantScope.js';
import { uniqueSlug } from '../utils/slug.js';
import { hasDevanagari, HINDI_NAME_MESSAGE } from '../utils/devanagari.js';
import { recordAdminAction } from '../utils/auditLog.js';

// @desc    Fetch all categories with subcategories
// @route   GET /api/categories
// @access  Private (any authenticated user)
export const getCategories = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const categories = await db.Category.findAll({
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
    const db = tenantDb(req.tenantId);
    const category = await db.Category.findByPk(req.params.id, {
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

// @desc    Create a category
// @route   POST /api/categories
// @access  Private/Admin
export const createCategory = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const { nameEn, nameHi, icon } = req.body;

    if (!nameEn || !nameHi) {
      return res.status(400).json({ message: 'Missing required fields' });
    }
    if (!hasDevanagari(nameHi)) {
      return res.status(400).json({ message: HINDI_NAME_MESSAGE });
    }

    const category = await db.Category.create({ slug: await uniqueSlug(db.Category, nameEn), nameEn, nameHi, icon: icon || null });
    res.status(201).json(category);
  } catch (error) {
    console.error('Error creating category:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update a category
// @route   PUT /api/categories/:id
// @access  Private/Admin
export const updateCategory = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const { nameEn, nameHi, icon } = req.body;
    if (nameHi && !hasDevanagari(nameHi)) {
      return res.status(400).json({ message: HINDI_NAME_MESSAGE });
    }
    const category = await db.Category.findByPk(req.params.id);

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    await category.update({
      nameEn: nameEn || category.nameEn,
      nameHi: nameHi || category.nameHi,
      icon: icon !== undefined ? icon : category.icon,
      slug: nameEn ? await uniqueSlug(db.Category, nameEn, category.id) : category.slug
    });
    res.json(category);
  } catch (error) {
    console.error('Error updating category:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Delete a category
// @route   DELETE /api/categories/:id
// @access  Private/Admin
export const deleteCategory = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const category = await db.Category.findByPk(req.params.id);

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    const subcategoryCount = await db.Subcategory.count({ where: { categoryId: category.id } });
    if (subcategoryCount > 0) {
      return res.status(400).json({ message: 'Cannot delete a category that still has subcategories. Delete or reassign them first.' });
    }

    // Recorded before destroy() — the row (and its name) won't exist to look
    // up afterward (issue #171: no audit trail on a destructive admin action).
    await recordAdminAction({
      tenantId: req.tenantId,
      adminId: req.user.id, action: 'delete_category', targetType: 'Category', targetId: category.id,
      details: { nameEn: category.nameEn, nameHi: category.nameHi, slug: category.slug }
    });
    await category.destroy();
    res.json({ message: 'Category removed' });
  } catch (error) {
    console.error('Error deleting category:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Create a subcategory under a category
// @route   POST /api/categories/:categoryId/subcategories
// @access  Private/Admin
export const createSubcategory = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const { categoryId } = req.params;
    const { nameEn, nameHi } = req.body;

    if (!nameEn || !nameHi) {
      return res.status(400).json({ message: 'Missing required fields' });
    }
    if (!hasDevanagari(nameHi)) {
      return res.status(400).json({ message: HINDI_NAME_MESSAGE });
    }

    const category = await db.Category.findByPk(categoryId);
    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    const subcategory = await db.Subcategory.create({ slug: await uniqueSlug(db.Subcategory, nameEn), nameEn, nameHi, categoryId });
    res.status(201).json(subcategory);
  } catch (error) {
    console.error('Error creating subcategory:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update a subcategory
// @route   PUT /api/subcategories/:id
// @access  Private/Admin
export const updateSubcategory = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const { nameEn, nameHi } = req.body;
    if (nameHi && !hasDevanagari(nameHi)) {
      return res.status(400).json({ message: HINDI_NAME_MESSAGE });
    }
    const subcategory = await db.Subcategory.findByPk(req.params.id);

    if (!subcategory) {
      return res.status(404).json({ message: 'Subcategory not found' });
    }

    await subcategory.update({
      nameEn: nameEn || subcategory.nameEn,
      nameHi: nameHi || subcategory.nameHi,
      slug: nameEn ? await uniqueSlug(db.Subcategory, nameEn, subcategory.id) : subcategory.slug
    });
    res.json(subcategory);
  } catch (error) {
    console.error('Error updating subcategory:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Delete a subcategory
// @route   DELETE /api/subcategories/:id
// @access  Private/Admin
export const deleteSubcategory = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const subcategory = await db.Subcategory.findByPk(req.params.id);

    if (!subcategory) {
      return res.status(404).json({ message: 'Subcategory not found' });
    }

    const productCount = await db.Product.count({ where: { subcategoryId: subcategory.id, deletedAt: null } });
    if (productCount > 0) {
      return res.status(400).json({ message: 'Cannot delete a subcategory that still has products. Reassign or delete them first.' });
    }

    await recordAdminAction({
      tenantId: req.tenantId,
      adminId: req.user.id, action: 'delete_subcategory', targetType: 'Subcategory', targetId: subcategory.id,
      details: { nameEn: subcategory.nameEn, nameHi: subcategory.nameHi, slug: subcategory.slug, categoryId: subcategory.categoryId }
    });
    await subcategory.destroy();
    res.json({ message: 'Subcategory removed' });
  } catch (error) {
    console.error('Error deleting subcategory:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
