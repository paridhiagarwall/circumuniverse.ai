import { ProductPriceTier } from '../models/index.js';

// The unit price for a quantity: the tier with the highest minQty that the
// quantity reaches, else the normal price. The same rule the frontend mirrors
// (src/lib/pricing.js); the server's result is the one charged.
export const effectiveUnitPrice = (basePrice, tiers, qty) => {
  let price = basePrice;
  let bestMin = 0;
  for (const t of tiers || []) {
    if (qty >= t.minQty && t.minQty > bestMin) { bestMin = t.minQty; price = t.unitPrice; }
  }
  return price;
};

// productId -> [{ minQty, unitPrice }] ascending, for the given products.
export const loadTiers = async (productIds) => {
  const ids = [...new Set(productIds.filter(Boolean))];
  if (ids.length === 0) return {};
  const rows = await ProductPriceTier.findAll({ where: { productId: ids }, order: [['minQty', 'ASC']] });
  const map = {};
  for (const r of rows) (map[r.productId] ||= []).push({ minQty: r.minQty, unitPrice: r.unitPrice });
  return map;
};
