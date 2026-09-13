import Razorpay from 'razorpay';

// Test-mode only in this app — RAZORPAY_KEY_ID/RAZORPAY_KEY_SECRET are always
// the `rzp_test_...` keys from a Razorpay dashboard's Test Mode, never live
// keys. Going live for real would mean swapping these env vars in production
// and completing Razorpay's KYC, neither of which this integration does.
//
// Constructed lazily, not at import time: the SDK throws immediately if
// key_id is missing, and this module is imported by orderController.js —
// which nearly everything in the app depends on — so a top-level `new
// Razorpay()` would crash the entire server on startup whenever the keys
// aren't set yet (e.g. before a developer has added their own test keys),
// not just the payment routes that actually need them.
let client = null;

const getRazorpayClient = () => {
  if (!client) {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      throw new Error('RAZORPAY_KEY_ID/RAZORPAY_KEY_SECRET are not set — add test-mode keys from dashboard.razorpay.com to backend/.env');
    }
    client = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET
    });
  }
  return client;
};

export default getRazorpayClient;
