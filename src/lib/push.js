import { apiFetch } from './api';

// Web push (issue #108). All of this is a no-op unless the browser supports it,
// the service worker is registered (production only) and the server has VAPID
// keys configured.
const urlBase64ToUint8Array = (base64) => {
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};

const browserSupportsPush = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// null when push is unavailable here; otherwise { registration, subscription }.
export const getPushState = async () => {
  if (!browserSupportsPush()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return null;
  const { publicKey } = await apiFetch('/push/public-key');
  if (!publicKey) return null;
  return { registration, publicKey, subscription: await registration.pushManager.getSubscription() };
};

export const enablePush = async ({ registration, publicKey }) => {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications are blocked in your browser settings.');
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });
  await apiFetch('/push/subscribe', { method: 'POST', body: JSON.stringify(subscription.toJSON()) });
  return subscription;
};

export const disablePush = async (subscription) => {
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  await apiFetch('/push/subscribe', { method: 'DELETE', body: JSON.stringify({ endpoint }) });
};
