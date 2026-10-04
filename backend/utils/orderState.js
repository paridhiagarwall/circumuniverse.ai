// The order lifecycle in one place. Fulfilment only moves forward; cancelling or
// failing is possible until the goods are on their way (and a shipped order can
// still be marked Failed, for example a refused delivery); Delivered, Cancelled
// and Failed are final. Skipping a step forward is allowed (an order a team
// hands over in person can go straight to Delivered once it is paid), because
// that is how the existing admin tools are used.
export const ORDER_STATUSES = ['Pending', 'Processing', 'Dispatched', 'Delivered', 'Cancelled', 'Failed'];
const FORWARD = ['Pending', 'Processing', 'Dispatched', 'Delivered'];
const FINAL = ['Delivered', 'Cancelled', 'Failed'];

export const isOrderStatus = (s) => ORDER_STATUSES.includes(s);

export const canTransition = (from, to) => {
  if (!isOrderStatus(from) || !isOrderStatus(to)) return false;
  if (from === to) return true;
  if (FINAL.includes(from)) return false;
  if (to === 'Cancelled') return from === 'Pending' || from === 'Processing';
  if (to === 'Failed') return true; // from any non-final state
  return FORWARD.indexOf(to) > FORWARD.indexOf(from);
};

// Payment statuses an admin may set by hand (for example marking an offline
// payment as received). The refund states are owned by the refund flow, which
// also issues the credit note and calls the gateway, so they cannot be set here.
export const ADMIN_SETTABLE_PAYMENT_STATUSES = ['Payment Due', 'Paid', 'Advance Paid', 'Pending Quotation'];
