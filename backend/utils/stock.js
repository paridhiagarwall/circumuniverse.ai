import { Op } from 'sequelize';
import { Product, ProductStock, StockMovement, sequelize } from '../models/index.js';

export class StockError extends Error {
  constructor(message) { super(message); this.name = 'StockError'; }
}

// Takes stock for an order inside its transaction. Each product's decrement is
// ONE atomic statement guarded by `quantity >= n`, so concurrent orders for the
// last units can never oversell. Untracked products (no ProductStock row) are
// skipped; custom items have no product. A tracked product that reaches 0 is
// flagged out of stock so every existing screen already hides it.
export const reserveStock = async (items, orderId, transaction, reason = 'order') => {
  const wanted = new Map();
  for (const item of items) {
    if (item.productId) wanted.set(item.productId, (wanted.get(item.productId) || 0) + item.qty);
  }
  for (const [productId, qty] of wanted) {
    // eslint-disable-next-line no-await-in-loop
    const [rows] = await sequelize.query(
      'UPDATE "ProductStock" SET "quantity" = "quantity" - :qty WHERE "productId" = :productId AND "quantity" >= :qty RETURNING "quantity", "tenantId"',
      { replacements: { qty, productId }, transaction }
    );
    if (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      const stock = await ProductStock.findByPk(productId, { transaction });
      if (!stock) continue; // untracked
      // eslint-disable-next-line no-await-in-loop
      const product = await Product.findByPk(productId, { attributes: ['nameEn'], transaction });
      throw new StockError(stock.quantity > 0
        ? `Only ${stock.quantity} left of ${product?.nameEn || 'this product'}. Please reduce the quantity.`
        : `Product is out of stock: ${product?.nameEn || 'this product'}`);
    }
    // eslint-disable-next-line no-await-in-loop
    // The movement belongs to the same workspace as the stock row it changed.
    await StockMovement.create({ tenantId: rows[0].tenantId, productId, orderId, delta: -qty, reason }, { transaction });
    if (rows[0].quantity === 0) {
      // eslint-disable-next-line no-await-in-loop
      await Product.update({ inStock: false }, { where: { id: productId }, transaction });
    }
  }
};

// Gives stock back to a tracked product inside a transaction (an order line
// was reduced or removed before payment). Untracked products are skipped.
export const releaseStock = async (productId, qty, orderId, transaction, reason = 'edit') => {
  const [rows] = await sequelize.query(
    'UPDATE "ProductStock" SET "quantity" = "quantity" + :qty WHERE "productId" = :productId RETURNING "quantity", "tenantId"',
    { replacements: { qty, productId }, transaction }
  );
  if (rows.length === 0) return;
  await StockMovement.create({ tenantId: rows[0].tenantId, productId, orderId, delta: qty, reason }, { transaction });
  if (rows[0].quantity > 0) await Product.update({ inStock: true }, { where: { id: productId }, transaction });
};

// Gives a cancelled order's stock back, once. The ledger decides how much is
// still held by the order (what it took, net of anything an edit already gave
// back) and whether it was already returned, so re-cancelling (or cancelling,
// reopening and cancelling again) can never restock twice.
export const restoreStockForOrder = async (orderId) => {
  const moves = await StockMovement.findAll({ where: { orderId, reason: { [Op.in]: ['order', 'edit'] } } });
  const heldByProduct = new Map();
  for (const m of moves) heldByProduct.set(m.productId, (heldByProduct.get(m.productId) || 0) - m.delta);
  for (const [productId, held] of heldByProduct) {
    if (held <= 0) continue;
    // eslint-disable-next-line no-await-in-loop
    const already = await StockMovement.count({ where: { orderId, productId, reason: 'cancel' } });
    if (already > 0) continue;
    // eslint-disable-next-line no-await-in-loop
    await sequelize.transaction((transaction) => releaseStock(productId, held, orderId, transaction, 'cancel'));
  }
};

// Admin sets (or, with quantity null, stops tracking) a product's stock.
export const setStock = async (productId, { quantity, lowStockThreshold }, tenantId) => {
  return sequelize.transaction(async (transaction) => {
    const existing = await ProductStock.findByPk(productId, { transaction });
    if (quantity === null) {
      if (existing) await existing.destroy({ transaction });
      return null;
    }
    const before = existing ? existing.quantity : 0;
    await ProductStock.upsert({ tenantId, productId, quantity, lowStockThreshold }, { transaction });
    if (quantity !== before) {
      await StockMovement.create({ tenantId, productId, delta: quantity - before, reason: 'adjust' }, { transaction });
    }
    // For a tracked product the count is the truth for availability.
    await Product.update({ inStock: quantity > 0 }, { where: { id: productId }, transaction });
    return { productId, quantity, lowStockThreshold };
  });
};

export const lowStockProducts = async (tenantId) => {
  const rows = await ProductStock.findAll({ where: { tenantId } });
  const flagged = rows.filter((r) => r.quantity === 0 || (r.lowStockThreshold !== null && r.quantity <= r.lowStockThreshold));
  if (flagged.length === 0) return [];
  const products = await Product.findAll({
    where: { id: { [Op.in]: flagged.map((r) => r.productId) }, deletedAt: null, tenantId },
    attributes: ['id', 'nameEn', 'sku']
  });
  const byId = Object.fromEntries(products.map((p) => [p.id, p]));
  return flagged
    .filter((r) => byId[r.productId])
    .map((r) => ({ productId: r.productId, nameEn: byId[r.productId].nameEn, sku: byId[r.productId].sku, quantity: r.quantity, lowStockThreshold: r.lowStockThreshold }))
    .sort((a, b) => a.quantity - b.quantity);
};
