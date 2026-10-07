import { PushSubscription } from '../models/index.js';
import { getPublicKey } from '../utils/push.js';

const isValidEndpoint = (e) => typeof e === 'string' && e.length < 2048 && /^https:\/\//.test(e);

// @route GET /api/push/public-key   (null publicKey = push is not set up)
export const getPushPublicKey = (req, res) => res.json({ publicKey: getPublicKey() });

// @route POST /api/push/subscribe   body: { endpoint, keys: { p256dh, auth } }
export const subscribe = async (req, res) => {
  try {
    if (!getPublicKey()) return res.status(503).json({ message: 'Push notifications are not enabled.' });
    const { endpoint, keys } = req.body || {};
    if (!isValidEndpoint(endpoint) || !keys?.p256dh || !keys?.auth) {
      return res.status(400).json({ message: 'A valid push subscription is required' });
    }
    // The same browser re-subscribing (or a different account signing in on it)
    // must move the subscription, never duplicate it.
    await PushSubscription.destroy({ where: { endpoint } });
    await PushSubscription.create({ tenantId: req.tenantId, userId: req.user.id, endpoint, p256dh: String(keys.p256dh), auth: String(keys.auth) });
    res.status(201).json({ message: 'Subscribed' });
  } catch (error) {
    console.error('Error saving push subscription:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route DELETE /api/push/subscribe   body: { endpoint }
export const unsubscribe = async (req, res) => {
  try {
    const { endpoint } = req.body || {};
    if (typeof endpoint !== 'string') return res.status(400).json({ message: 'endpoint is required' });
    await PushSubscription.destroy({ where: { endpoint, userId: req.user.id } });
    res.json({ message: 'Unsubscribed' });
  } catch (error) {
    console.error('Error removing push subscription:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
