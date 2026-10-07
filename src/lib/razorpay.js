// Loads Razorpay's Checkout.js on demand (never bundled — it's a third-party
// script) and wraps its callback-based API in a promise. Test-mode only: the
// keyId passed in always comes from the backend's RAZORPAY_KEY_ID, which this
// app only ever sets to a rzp_test_... key.
import { getPrimaryHex } from './themes';

let loadPromise = null;

const loadCheckoutScript = () => {
  if (window.Razorpay) return Promise.resolve();
  if (loadPromise) return loadPromise;
  loadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Razorpay checkout script'));
    document.body.appendChild(script);
  });
  return loadPromise;
};

// Resolves with { razorpay_order_id, razorpay_payment_id, razorpay_signature }
// on success; rejects if the user dismisses the checkout modal or it errors.
export async function openRazorpayCheckout({ keyId, razorpayOrderId, amount, currency, name, description, prefill }) {
  await loadCheckoutScript();

  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay({
      key: keyId,
      order_id: razorpayOrderId,
      amount,
      currency,
      name: name || 'CircumUniverse',
      description,
      prefill,
      theme: { color: getPrimaryHex() },
      handler: (response) => resolve(response),
      modal: {
        ondismiss: () => reject(new Error('Payment cancelled'))
      }
    });
    rzp.on('payment.failed', (response) => {
      reject(new Error(response.error?.description || 'Payment failed'));
    });
    rzp.open();
  });
}
