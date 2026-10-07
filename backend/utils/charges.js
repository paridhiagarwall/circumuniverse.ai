import { Order, OrderCharge } from '../models/index.js';
import { getSetting } from './settings.js';

const round2 = (n) => Math.round(n * 100) / 100;

// What this customer pays on top of / off the item subtotal, per the owner's
// settings (both default off). Pure function so the order, the checkout
// preview and the tests all use one rule.
export const computeCharges = ({ subtotal, freight, loyalty, deliveredCount }) => {
  let freightAmount = 0;
  if (freight.enabled && subtotal > 0) {
    const free = freight.freeAboveSubtotal !== null && subtotal >= freight.freeAboveSubtotal;
    freightAmount = free ? 0 : round2(freight.flatAmount || 0);
  }
  const discountPercent = loyalty.enabled && deliveredCount >= loyalty.afterDeliveredOrders ? loyalty.discountPercent : 0;
  return { freight: freightAmount, discountPercent };
};

export const loadChargeSettings = async (tenantId) => ({
  freight: await getSetting('freight', tenantId),
  loyalty: await getSetting('loyalty', tenantId)
});

// Delivered orders is what "repeat customer" means: a cancelled or unpaid
// order never earns a discount.
export const countDeliveredOrders = (userId, tenantId) => Order.count({ where: { userId, status: 'Delivered', ...(tenantId ? { tenantId } : {}) } });

// Totals for an order from its items and its frozen charges. Orders that
// predate this feature have no OrderCharge row, which is exactly 0 / 0.
export const applyCharges = (subtotal, charges, hasGst) => {
  const discount = round2((subtotal * (charges.discountPercent || 0)) / 100);
  const taxable = subtotal - discount + (charges.freight || 0);
  const gstAmount = hasGst ? taxable * 0.18 : 0;
  return { discount, freight: charges.freight || 0, taxable, gstAmount, total: taxable + gstAmount };
};

// Callers that recompute an order's total must have its charges loaded. Fail
// loudly instead of silently pricing at 0: a missed load would otherwise drop
// the freight/discount from what the customer is asked to pay.
export const chargesOf = (order) => {
  if (order.charges === undefined) throw new Error(`OrderCharge not loaded for order ${order.id}`);
  return order.charges ? { freight: order.charges.freight, discountPercent: order.charges.discountPercent } : { freight: 0, discountPercent: 0 };
};

export const ensureCharges = async (order, transaction) => {
  if (order.charges === undefined) {
    order.charges = await OrderCharge.findByPk(order.id, { transaction });
  }
  return order;
};
