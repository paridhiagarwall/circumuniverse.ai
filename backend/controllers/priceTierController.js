import { sequelize } from '../models/index.js';
import { tenantDb } from '../utils/tenantScope.js';
import { loadTiers } from '../utils/priceTiers.js';
import { recordAdminAction } from '../utils/auditLog.js';

const MAX_TIERS = 10;

// @desc    Price breaks for one product, so any visitor can see them
// @route   GET /api/products/:id/price-tiers
export const getProductTiers = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    // Only this workspace's products: another tenant's product id gets no tiers.
    const product = await db.Product.findByPk(req.params.id, { attributes: ['id'] });
    if (!product) return res.status(404).json({ message: 'Product not found' });
    const tiers = (await loadTiers([product.id]))[product.id] || [];
    res.json({ tiers });
  } catch (error) {
    console.error('Error fetching price tiers:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    productId -> tiers for every product that has any
// @route   GET /api/admin/price-tiers
export const getAllTiers = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const rows = await db.ProductPriceTier.findAll({ order: [['minQty', 'ASC']] });
    const map = {};
    for (const r of rows) (map[r.productId] ||= []).push({ minQty: r.minQty, unitPrice: r.unitPrice });
    res.json(map);
  } catch (error) {
    console.error('Error fetching price tiers:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// Returns { tiers } or { error }. Breaks must start at 2+, be cheaper than the
// normal price, and get strictly cheaper as the quantity grows, so the price a
// customer pays can never go up by buying more.
const validateTiers = (input, basePrice) => {
  if (!Array.isArray(input)) return { error: 'tiers must be an array' };
  if (input.length > MAX_TIERS) return { error: `At most ${MAX_TIERS} price breaks per product` };
  const tiers = input.map((t) => ({ minQty: Number(t?.minQty), unitPrice: Number(t?.unitPrice) }));
  for (const t of tiers) {
    if (!Number.isInteger(t.minQty) || t.minQty < 2 || t.minQty > 100000) return { error: 'Each break needs a whole-number quantity of 2 or more' };
    if (!Number.isFinite(t.unitPrice) || t.unitPrice <= 0) return { error: 'Each break needs a price above 0' };
    if (t.unitPrice >= basePrice) return { error: `A break price must be lower than the normal price (${basePrice})` };
  }
  tiers.sort((a, b) => a.minQty - b.minQty);
  for (let i = 1; i < tiers.length; i += 1) {
    if (tiers[i].minQty === tiers[i - 1].minQty) return { error: 'Two breaks have the same quantity' };
    if (tiers[i].unitPrice >= tiers[i - 1].unitPrice) return { error: 'Prices must get lower as the quantity gets higher' };
  }
  return { tiers };
};

// @desc    Replace a product's price breaks (an empty list removes them)
// @route   PUT /api/admin/price-tiers/:productId   body: { tiers: [{ minQty, unitPrice }] }
export const setProductTiers = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const product = await db.Product.findByPk(req.params.productId);
    if (!product || product.deletedAt) return res.status(404).json({ message: 'Product not found' });
    const { tiers, error } = validateTiers(req.body?.tiers, product.price);
    if (error) return res.status(400).json({ message: error });

    await sequelize.transaction(async (transaction) => {
      await db.ProductPriceTier.destroy({ where: { productId: product.id }, transaction });
      if (tiers.length) await db.ProductPriceTier.bulkCreate(tiers.map((t) => ({ productId: product.id, ...t })), { transaction });
    });
    await recordAdminAction({
      tenantId: req.tenantId,
      adminId: req.user.id, action: 'set_price_breaks', targetType: 'Product', targetId: product.id,
      details: { nameEn: product.nameEn, tiers }
    });
    res.json({ productId: product.id, tiers });
  } catch (error) {
    console.error('Error saving price tiers:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
