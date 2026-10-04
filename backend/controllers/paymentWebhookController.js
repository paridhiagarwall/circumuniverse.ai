import crypto from 'node:crypto';
import { Tenant, Order, OrderItem, Payment } from '../models/index.js';
import { getPaymentCredentials } from '../utils/settings.js';
import { settleRazorpayPayment } from './orderController.js';

// Razorpay tells us about a payment itself, so an order is marked paid even if
// the customer closed the tab before the browser callback ran. The body is
// authenticated with the business's own webhook secret over the RAW bytes, then
// applied through the same idempotent routine as the browser callback, so
// duplicates, retries and out-of-order delivery (webhook before or after the
// callback) all end in the same state.
//
// Always answers 200 to a correctly signed request, including for events it
// ignores, so the gateway does not retry forever; only a bad signature or an
// unknown business is refused.
const HANDLED = ['payment.captured', 'order.paid', 'payment.failed'];

const sameHmac = (rawBody, secret, signature) => {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(signature || ''), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

// @route POST /api/payments/razorpay/webhook/:tenantSlug   (raw body, no login)
export const razorpayWebhook = async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ where: { slug: req.params.tenantSlug } });
    if (!tenant) return res.status(404).json({ message: 'Unknown workspace' });
    const creds = await getPaymentCredentials(tenant.id);
    if (!creds?.webhookSecret) return res.status(404).json({ message: 'Webhooks are not set up for this workspace' });

    const raw = req.body;
    if (!Buffer.isBuffer(raw) || !sameHmac(raw, creds.webhookSecret, req.headers['x-razorpay-signature'])) {
      return res.status(400).json({ message: 'Invalid signature' });
    }

    let event;
    try { event = JSON.parse(raw.toString('utf8')); } catch { return res.status(400).json({ message: 'Invalid payload' }); }
    if (!HANDLED.includes(event?.event)) return res.json({ received: true, ignored: true });

    const payment = event.payload?.payment?.entity;
    const razorpayOrderId = payment?.order_id || event.payload?.order?.entity?.id;
    const razorpayPaymentId = payment?.id;
    if (!razorpayOrderId || !razorpayPaymentId) return res.json({ received: true, ignored: true });

    // Only an order of THIS business carrying that gateway order id.
    const order = await Order.findOne({ where: { tenantId: tenant.id, razorpayOrderId }, include: [{ model: OrderItem, as: 'items' }] });
    if (!order) return res.json({ received: true, ignored: true });

    if (event.event === 'payment.failed') {
      // A failed attempt changes nothing on the order (the customer can retry); it is only recorded.
      await Payment.findOrCreate({
        where: { tenantId: tenant.id, provider: 'razorpay', providerPaymentId: razorpayPaymentId },
        defaults: { orderId: order.id, providerOrderId: razorpayOrderId, amount: 0, status: 'failed', source: 'webhook', note: String(payment?.error_description || '').slice(0, 300) || null },
      });
      return res.json({ received: true });
    }

    const result = await settleRazorpayPayment({ order, creds, razorpayPaymentId, source: 'webhook' });
    return res.json({ received: true, duplicate: result.duplicate === true });
  } catch (error) {
    console.error('Razorpay webhook error:', error.message);
    // A 5xx makes the gateway retry later, which is right for a transient failure.
    return res.status(500).json({ message: 'Webhook processing failed' });
  }
};
