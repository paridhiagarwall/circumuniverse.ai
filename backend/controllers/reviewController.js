import { Review, User, Order, OrderItem, Product } from '../models/index.js';
import { tenantDb } from '../utils/tenantScope.js';

// Only someone whose own order containing this product was Delivered can
// review it — keeps ratings tied to real purchases.
const hasPurchased = async (userId, productId, tenantId) => {
  const order = await tenantDb(tenantId).Order.findOne({
    where: { userId, status: 'Delivered' },
    include: [{ model: OrderItem, as: 'items', where: { productId }, required: true }]
  });
  return !!order;
};

const firstName = (name) => (name || 'Customer').trim().split(/\s+/)[0];

// @desc    Ratings summary, reviews, and whether the caller may review
// @route   GET /api/products/:id/reviews
export const getProductReviews = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const productId = req.params.id;
    const reviews = await db.Review.findAll({
      where: { productId },
      include: [{ model: User, as: 'user', attributes: ['name'] }],
      order: [['createdAt', 'DESC']]
    });
    const count = reviews.length;
    const average = count ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 0;
    const mine = reviews.find((r) => r.userId === req.user.id) || null;

    res.json({
      average,
      count,
      canReview: await hasPurchased(req.user.id, productId, req.tenantId),
      myReview: mine ? { rating: mine.rating, comment: mine.comment } : null,
      reviews: reviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        author: firstName(r.user?.name),
        createdAt: r.createdAt
      }))
    });
  } catch (error) {
    console.error('Error fetching reviews:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Create or update the caller's review of a product
// @route   PUT /api/products/:id/reviews
export const upsertReview = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const productId = req.params.id;
    const rating = Number(req.body.rating);
    const comment = typeof req.body.comment === 'string' ? req.body.comment.trim().slice(0, 1000) : null;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'rating must be a whole number from 1 to 5' });
    }
    const product = await db.Product.findByPk(productId);
    if (!product || product.deletedAt) {
      return res.status(404).json({ message: 'Product not found' });
    }
    if (!(await hasPurchased(req.user.id, productId, req.tenantId))) {
      return res.status(403).json({ message: 'Only customers with a delivered order of this product can review it' });
    }

    const [review, created] = await Review.findOrCreate({
      where: { userId: req.user.id, productId },
      defaults: { userId: req.user.id, productId, rating, comment }
    });
    if (!created) await review.update({ rating, comment, updatedAt: new Date() });

    res.status(created ? 201 : 200).json({ rating: review.rating, comment: review.comment });
  } catch (error) {
    console.error('Error saving review:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Delete the caller's own review
// @route   DELETE /api/products/:id/reviews
export const deleteMyReview = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    await db.Review.destroy({ where: { userId: req.user.id, productId: req.params.id } });
    res.json({ message: 'Removed' });
  } catch (error) {
    console.error('Error deleting review:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
