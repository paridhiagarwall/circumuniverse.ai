// GST state codes (the 2-digit code that also prefixes every GSTIN), keyed by
// the ISO 3166-2:IN suffix the checkout's state picker stores.
export const GST_STATE_CODES = {
  JK: '01', HP: '02', PB: '03', CH: '04', UT: '05', HR: '06', DL: '07', RJ: '08', UP: '09', BR: '10',
  SK: '11', AR: '12', NL: '13', MN: '14', MZ: '15', TR: '16', ML: '17', AS: '18', WB: '19', JH: '20',
  OR: '21', OD: '21', CT: '22', CG: '22', MP: '23', GJ: '24', DD: '25', DN: '26', MH: '27', KA: '29',
  GA: '30', LD: '31', KL: '32', TN: '33', PY: '34', AN: '35', TG: '36', AP: '37', LA: '38'
};

// Place of supply: the buyer's GSTIN prefix when they gave one (that is what
// the law keys on for registered buyers), otherwise their delivery state.
// null = cannot be determined or not in India.
export const buyerStateCode = (order) => {
  if (order.gstNumber && /^\d{2}/.test(order.gstNumber)) return order.gstNumber.slice(0, 2);
  const addr = order.shippingAddress || {};
  if ((addr.country || 'IN').toUpperCase() !== 'IN') return null;
  return GST_STATE_CODES[String(addr.stateCode || '').toUpperCase()] || null;
};

const round2 = (n) => Math.round(n * 100) / 100;

// Same state as the seller: CGST + SGST (half each). Anything else, including
// an unknown or foreign place of supply, is IGST (the conservative default).
export const splitTax = ({ sellerState, buyerState, taxAmount }) => {
  if (!taxAmount) return { cgst: 0, sgst: 0, igst: 0, supply: 'none' };
  if (sellerState && buyerState && sellerState === buyerState) {
    const cgst = round2(taxAmount / 2);
    return { cgst, sgst: round2(taxAmount - cgst), igst: 0, supply: 'intra' };
  }
  return { cgst: 0, sgst: 0, igst: round2(taxAmount), supply: 'inter' };
};

// Indian financial year (April-March) in IST, e.g. "2026-27".
export const financialYear = (date = new Date()) => {
  const ist = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  const year = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? year : year - 1;
  return `${start}-${String(start + 1).slice(2)}`;
};
