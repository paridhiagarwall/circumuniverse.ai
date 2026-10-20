import { tenantDb } from '../utils/tenantScope.js';
import { setStock, lowStockProducts } from '../utils/stock.js';
import { recordAdminAction } from '../utils/auditLog.js';

const toCount = (v) => (Number.isInteger(v) && v >= 0 && v <= 1000000 ? v : undefined);

// @desc    productId -> { quantity, lowStockThreshold } for every tracked product
// @route   GET /api/admin/stock
export const getStockMap = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const rows = await db.ProductStock.findAll();
    res.json(Object.fromEntries(rows.map((r) => [r.productId, { quantity: r.quantity, lowStockThreshold: r.lowStockThreshold }])));
  } catch (error) {
    console.error('Error fetching stock:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Set a product's stock, or stop tracking it with quantity: null (#156)
// @route   PUT /api/admin/stock/:productId   body: { quantity, lowStockThreshold? }
export const updateStock = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const product = await db.Product.findByPk(req.params.productId);
    if (!product || product.deletedAt) return res.status(404).json({ message: 'Product not found' });
    if (product.type === 'service') return res.status(400).json({ message: 'Services do not track stock' });

    const { quantity: rawQuantity, lowStockThreshold: rawThreshold } = req.body || {};
    const quantity = rawQuantity === null || rawQuantity === '' || rawQuantity === undefined ? null : toCount(Number(rawQuantity));
    const lowStockThreshold = rawThreshold === null || rawThreshold === '' || rawThreshold === undefined ? null : toCount(Number(rawThreshold));
    if (quantity === undefined) return res.status(400).json({ message: 'quantity must be a whole number, 0 or more (or blank to stop tracking)' });
    if (lowStockThreshold === undefined) return res.status(400).json({ message: 'lowStockThreshold must be a whole number, 0 or more (or blank)' });

    const result = await setStock(product.id, { quantity, lowStockThreshold }, req.tenantId);
    await recordAdminAction({
      tenantId: req.tenantId,
      adminId: req.user.id, action: 'set_stock', targetType: 'Product', targetId: product.id,
      details: { nameEn: product.nameEn, quantity, lowStockThreshold }
    });
    res.json(result || { productId: product.id, quantity: null, lowStockThreshold: null });
  } catch (error) {
    console.error('Error updating stock:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Tracked products that are out of stock or at/below their threshold (#162)
// @route   GET /api/admin/low-stock
export const getLowStock = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    res.json({ products: await lowStockProducts(req.tenantId) });
  } catch (error) {
    console.error('Error fetching low stock:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
