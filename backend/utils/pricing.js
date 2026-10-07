import { effectiveUnitPrice, loadTiers } from './priceTiers.js';
import { CustomerPrice, CustomerProfile, CustomerGroup } from '../models/index.js';

// The one place a unit price is decided. The server's answer is what is charged;
// nothing a client sends is ever used.
//
// Precedence (documented behaviour, covered by tests):
//   1. A price agreed with THIS customer for this product replaces the normal
//      price.
//   2. Otherwise the customer's group discount (a percentage) is taken off the
//      normal price.
//   3. Quantity breaks still apply on top, but only when they give a LOWER price
//      than the one from step 1 or 2 (a break never makes a contract or group
//      customer pay more).
//   4. Otherwise the product's normal price, reduced by a break when the quantity
//      reaches one.
// Promotional and per-contract pricing are not implemented.
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export const unitPriceFor = ({ basePrice, tiers, qty, customerPrice = null, groupDiscountPercent = 0 }) => {
  const tierPrice = effectiveUnitPrice(basePrice, tiers, qty);
  const hasTier = tierPrice !== basePrice;
  const hasAgreed = customerPrice !== null && customerPrice !== undefined;
  const percent = Number.isFinite(groupDiscountPercent) ? Math.min(Math.max(groupDiscountPercent, 0), 50) : 0;
  const hasGroup = !hasAgreed && percent > 0;
  if (hasAgreed || hasGroup) {
    const start = round2(hasAgreed ? customerPrice : basePrice * (1 - percent / 100));
    const useTier = hasTier && tierPrice < start;
    return { unitPrice: round2(useTier ? tierPrice : start), source: useTier ? 'tier' : (hasAgreed ? 'customer' : 'group') };
  }
  return { unitPrice: round2(hasTier ? tierPrice : basePrice), source: hasTier ? 'tier' : 'base' };
};

// The percentage off for this customer's group in this workspace (0 when none).
export const loadGroupDiscount = async (tenantId, userId) => {
  if (!userId) return 0;
  const profile = await CustomerProfile.findOne({ where: { tenantId, userId }, attributes: ['groupId'] });
  if (!profile?.groupId) return 0;
  const group = await CustomerGroup.findOne({ where: { tenantId, id: profile.groupId }, attributes: ['discountPercent'] });
  return group?.discountPercent || 0;
};

// productId -> price agreed with this customer, for the given products.
export const loadCustomerPrices = async (tenantId, userId, productIds) => {
  const ids = [...new Set(productIds.filter(Boolean))];
  if (!ids.length || !userId) return {};
  const rows = await CustomerPrice.findAll({ where: { tenantId, userId, productId: ids } });
  return Object.fromEntries(rows.map((r) => [r.productId, r.unitPrice]));
};

export { loadTiers };
