import { apiFetch } from './api';
import { getStore } from './storefront';

// Public business settings (freight, lead time, cancellation window...) change
// rarely; one request per page load is plenty. The cached promise is shared by
// every component that asks, and is kept per store so a storefront never shows
// another business's settings.
let cached = null;
let cachedFor = null;
export const loadPublicSettings = () => {
  const key = getStore()?.slug || '';
  if (!cached || cachedFor !== key) {
    cachedFor = key;
    const request = apiFetch('/settings/public').catch(() => {
      if (cached === request) cached = null;
      return null;
    });
    cached = request;
  }
  return cached;
};
