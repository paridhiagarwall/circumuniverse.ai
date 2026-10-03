import { User } from '../models/index.js';
import { sendEmail } from './sendEmail.js';
import { pushToUser } from './push.js';

// notificationPrefs (User.js) was write-only — AccountSettings and Circumly
// could save it, but zero backend code ever read it to gate anything
// (issues #129, #152). These make orderUpdates and paymentAlerts real,
// reusing the plain-text sendEmail already proven in production for OTP
// mail — no new infrastructure. smsAlerts stays inert: there's no SMS
// channel in this app at all (a separate, larger item — see #153).
//
// Missing an explicit preference means not-yet-set, which defaults to "on"
// everywhere else this field is read (profileFields.js, AccountSettings) —
// matched here with `=== false`, an explicit opt-out, rather than requiring
// an explicit opt-in.
//
// Every send is fire-and-forget in effect: a failed or declined
// notification must never fail the order/payment action itself, the same
// tolerance notifyOtp (authController.js) already has for SMTP being down.
const send = async (user, subject, text) => {
  try {
    await sendEmail({ to: user.email, subject, text });
  } catch (err) {
    console.error(`Order notification email to ${user.email} failed:`, err.message);
  }
};

export const notifyOrderPlaced = async (userId, order) => {
  const user = await User.findByPk(userId);
  if (!user || user.notificationPrefs?.orderUpdates === false) return;
  const itemLines = (order.items || []).map((i) => `  - ${i.nameEn} x${i.qty}`).join('\n');
  await send(
    user,
    'Your SNE Platform order has been placed',
    `Hi ${user.name},\n\nYour order has been placed.\n\n${itemLines}\n\nTotal: Rs. ${order.total.toLocaleString('en-IN')}\n\nWe'll keep you posted as it moves. Track it anytime in My Orders.`
  );
};

export const notifyOrderStatusChanged = async (userId, status, orderId) => {
  const user = await User.findByPk(userId);
  if (!user || user.notificationPrefs?.orderUpdates === false) return;
  await send(
    user,
    `Your SNE Platform order is now ${status}`,
    `Hi ${user.name},\n\nYour order's status has changed to: ${status}.\n\nTrack it anytime in My Orders.`
  );
  // Issue #108: the same order-update preference gates the browser notification.
  await pushToUser(user.id, {
    title: `Order ${status}`,
    body: `Your SNE Platform order is now ${status}.`,
    url: orderId ? `/order/${orderId}` : '/orders'
  });
};

export const notifyPaymentReceived = async (userId, order, { fullyPaid }) => {
  const user = await User.findByPk(userId);
  if (!user || user.notificationPrefs?.paymentAlerts === false) return;
  await send(
    user,
    fullyPaid ? 'Payment received - SNE Platform' : 'Partial payment received - SNE Platform',
    `Hi ${user.name},\n\nWe have received ${fullyPaid ? 'your full payment' : 'your advance payment'} of Rs. ${order.advance.toLocaleString('en-IN')} for your order.\n\nTrack it anytime in My Orders.`
  );
};

export const notifySupportReply = async (userId, orderId) => {
  const user = await User.findByPk(userId);
  if (!user || user.notificationPrefs?.orderUpdates === false) return;
  await send(
    user,
    'SNE Platform support replied about your order',
    `Hi ${user.name},\n\nOur team replied to your question about order ${orderId}.\n\nOpen the order in My Orders to read it and reply.`
  );
  await pushToUser(user.id, { title: 'Support replied', body: 'Our team replied about your order.', url: `/order/${orderId}` });
};
