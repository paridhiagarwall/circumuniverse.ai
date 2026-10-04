import { WishlistItem, Product } from '../models/index.js';
import { tenantDb } from '../utils/tenantScope.js';

// @desc    The user's saved products (soft-deleted products are hidden)
// @route   GET /api/wishlist
export const getWishlist = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const items = await db.WishlistItem.findAll({
      where: { userId: req.user.id },
      include: [{ model: Product, as: 'product', required: true }],
      order: [['createdAt', 'DESC']]
    });
    res.json(items.filter((i) => !i.product.deletedAt));
  } catch (error) {
    console.error('Error fetching wishlist:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Save a product (idempotent)
// @route   POST /api/wishlist
export const addToWishlist = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const { productId } = req.body;
    const product = productId ? await db.Product.findByPk(productId) : null;
    if (!product || product.deletedAt) {
      return res.status(404).json({ message: 'Product not found' });
    }
    const [item] = await WishlistItem.findOrCreate({
      where: { userId: req.user.id, productId },
      defaults: { userId: req.user.id, productId }
    });
    res.status(201).json(item);
  } catch (error) {
    console.error('Error adding to wishlist:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Remove a saved product (idempotent)
// @route   DELETE /api/wishlist/:productId
export const removeFromWishlist = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    await db.WishlistItem.destroy({ where: { userId: req.user.id, productId: req.params.productId } });
    res.json({ message: 'Removed' });
  } catch (error) {
    console.error('Error removing from wishlist:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
