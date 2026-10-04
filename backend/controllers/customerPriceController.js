import { User } from '../models/index.js';
import { tenantDb, memberFilter } from '../utils/tenantScope.js';
import { recordAdminAction } from '../utils/auditLog.js';
import { Op } from 'sequelize';

const validPrice = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 100000000 && Math.round(v * 100) === Math.round(v * 100);

// @route GET /api/admin/customer-prices?userId=   (price.write)
export const listCustomerPrices = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const where = {};
    if (req.query.userId) where.userId = String(req.query.userId);
    if (req.query.productId) where.productId = String(req.query.productId);
    const rows = await db.CustomerPrice.findAll({ where, order: [['updatedAt', 'DESC']], limit: 500 });
    res.json({ prices: rows });
  } catch (error) {
    console.error('Error listing customer prices:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route PUT /api/admin/customer-prices/:userId/:productId   body: { unitPrice }  (null removes)
export const setCustomerPrice = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const { userId, productId } = req.params;
    const { unitPrice } = req.body || {};

    const customer = await User.findOne({ where: { [Op.and]: [memberFilter(req.tenantId, ['customer']), { id: userId }] }, attributes: ['id', 'name', 'email'] });
    if (!customer) return res.status(404).json({ message: 'Customer not found' });
    const product = await db.Product.findByPk(productId);
    if (!product || product.deletedAt) return res.status(404).json({ message: 'Product not found' });

    if (unitPrice === null) {
      await db.CustomerPrice.destroy({ where: { userId, productId } });
    } else {
      if (!validPrice(unitPrice)) return res.status(400).json({ message: 'unitPrice must be a positive number (or null to remove the agreed price)' });
      await db.CustomerPrice.upsert({ userId, productId, unitPrice: Math.round(unitPrice * 100) / 100, updatedBy: req.user.id, updatedAt: new Date() });
    }
    await recordAdminAction({
      tenantId: req.tenantId, adminId: req.user.id, action: 'set_customer_price', targetType: 'Product', targetId: product.id,
      details: { customer: customer.email, nameEn: product.nameEn, unitPrice: unitPrice === null ? null : Math.round(unitPrice * 100) / 100 },
    });
    res.json({ userId, productId, unitPrice: unitPrice === null ? null : Math.round(unitPrice * 100) / 100 });
  } catch (error) {
    console.error('Error setting customer price:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route GET /api/prices/mine — the caller's own agreed prices, so a screen can show them
export const myPrices = async (req, res) => {
  try {
    const rows = await tenantDb(req.tenantId).CustomerPrice.findAll({ where: { userId: req.user.id } });
    res.json(Object.fromEntries(rows.map((r) => [r.productId, r.unitPrice])));
  } catch (error) {
    console.error('Error loading own prices:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
