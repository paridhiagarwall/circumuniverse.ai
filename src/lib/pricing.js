// Quantity price breaks (issue #107). Mirrors the server's rule in
// backend/utils/priceTiers.js: the highest break the quantity reaches wins,
// else the normal price. The server always recomputes the charged price at
// order time; this only makes the cart and checkout show the same number.
export const effectiveUnitPrice = (basePrice, tiers, qty) => {
  let price = basePrice;
  let bestMin = 0;
  for (const t of tiers || []) {
    if (qty >= t.minQty && t.minQty > bestMin) { bestMin = t.minQty; price = t.unitPrice; }
  }
  return price;
};

// A cart line's current unit price (custom items have no price and no tiers).
export const cartLineUnitPrice = (item) =>
  item.price ? effectiveUnitPrice(item.price, item.priceTiers, item.qty) : item.price;
