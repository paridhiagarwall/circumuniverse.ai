import Razorpay from 'razorpay';

// A Razorpay client for ONE business's credentials. Each tenant pays into its
// own Razorpay account, so the client is built from that tenant's keys
// (utils/settings.js getPaymentCredentials); the platform's environment keys are
// only the fallback for the original business (Tenant 1).
//
// Constructed lazily and cached per key: the SDK throws on a missing key id, and
// this module is imported by orderController.js, which nearly everything depends
// on, so nothing here may run at import time.
const clients = new Map();

const getRazorpayClient = (credentials) => {
  const keyId = credentials?.keyId || process.env.RAZORPAY_KEY_ID;
  const keySecret = credentials?.keySecret || process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials are not configured');
  }
  const cacheKey = `${keyId}:${keySecret.length}:${keySecret.slice(-4)}`;
  if (!clients.has(cacheKey)) clients.set(cacheKey, new Razorpay({ key_id: keyId, key_secret: keySecret }));
  return clients.get(cacheKey);
};

export default getRazorpayClient;
