import { effectiveUnitPrice, loadTiers } from './priceTiers.js';
import { CustomerPrice } from '../models/index.js';

// The one place a unit price is decided. The server's answer is what is charged;
// nothing a client sends is ever used.
//
// Precedence (documented behaviour, covered by tests):
//   1. A price agreed with THIS customer for this product replaces the normal
//      price.
//   2. Quantity breaks still apply on top, but only when they give a LOWER price
//      than the one from step 1 (a break never makes a contract customer pay more).
//   3. Otherwise the product's normal price, reduced by a break when the quantity
//      reaches one.
// Customer-group, promotional and per-contract pricing are not implemented.
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export const unitPriceFor = ({ basePrice, tiers, qty, customerPrice = null }) => {
  const start = customerPrice !== null && customerPrice !== undefined ? customerPrice : basePrice;
  const tierPrice = effectiveUnitPrice(basePrice, tiers, qty);
  const hasTier = tierPrice !== basePrice;
  if (customerPrice !== null && customerPrice !== undefined) {
    const useTier = hasTier && tierPrice < customerPrice;
    return { unitPrice: round2(useTier ? tierPrice : customerPrice), source: useTier ? 'tier' : 'customer' };
  }
  return { unitPrice: round2(hasTier ? tierPrice : start), source: hasTier ? 'tier' : 'base' };
};

// productId -> price agreed with this customer, for the given products.
export const loadCustomerPrices = async (tenantId, userId, productIds) => {
  const ids = [...new Set(productIds.filter(Boolean))];
  if (!ids.length || !userId) return {};
  const rows = await CustomerPrice.findAll({ where: { tenantId, userId, productId: ids } });
  return Object.fromEntries(rows.map((r) => [r.productId, r.unitPrice]));
};

export { loadTiers };
