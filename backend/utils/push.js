import webpush from 'web-push';
import { PushSubscription } from '../models/index.js';

// Web push is inert until the owner generates VAPID keys and sets
// VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (and optionally VAPID_SUBJECT) on the
// server: `npx web-push generate-vapid-keys`.
export const pushEnabled = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
export const getPublicKey = () => (pushEnabled() ? process.env.VAPID_PUBLIC_KEY : null);

let configured = false;
const configure = () => {
  if (configured) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:support@sne.in', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  configured = true;
};

// Fire-and-forget in effect: a failed push must never fail the order or
// payment action that caused it. A subscription the push service reports as
// gone (404/410) is deleted so it is not retried forever.
export const pushToUser = async (userId, { title, body, url }) => {
  if (!pushEnabled()) return;
  try {
    configure();
    const subs = await PushSubscription.findAll({ where: { userId } });
    const payload = JSON.stringify({ title, body, url });
    await Promise.all(subs.map(async (sub) => {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload);
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) {
          await sub.destroy().catch(() => {});
        } else {
          console.error(`Push to ${sub.endpoint.slice(0, 40)}... failed:`, err.message);
        }
      }
    }));
  } catch (err) {
    console.error('Push notification failed:', err.message);
  }
};
