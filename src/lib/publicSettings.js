import { apiFetch } from './api';

// Public business settings (freight, lead time, cancellation window...) change
// rarely; one request per page load is plenty. The cached promise is shared by
// every component that asks.
let cached = null;
export const loadPublicSettings = () => {
  if (!cached) {
    cached = apiFetch('/settings/public').catch(() => {
      cached = null;
      return null;
    });
  }
  return cached;
};
