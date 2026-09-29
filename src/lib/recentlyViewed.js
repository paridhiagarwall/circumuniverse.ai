// Per-browser browsing history (issue #104: "no browsing-history feature
// exists"). Stores only product ids, most-recently-viewed first — the actual
// product data (price, stock, image) is read fresh from wherever it's
// displayed, so a recently-viewed row never shows stale info or a since-
// deleted product.
const STORAGE_KEY = 'sne_recently_viewed';
const MAX_ITEMS = 8;

// localStorage can throw (private windows, blocked storage, quota) — this
// feature is a nice-to-have, so every call degrades to a no-op/empty list
// rather than breaking the page that calls it.
const read = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(raw) ? raw.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
};

const write = (ids) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore — browsing history just won't persist this time
  }
};

// Call once a product page has confirmed the product really exists (after a
// successful fetch, not on every render/param change) — moves it to the
// front, dedupes, and caps at MAX_ITEMS.
export const recordProductView = (productId) => {
  if (!productId) return;
  const next = [productId, ...read().filter((id) => id !== productId)].slice(0, MAX_ITEMS);
  write(next);
};

export const getRecentlyViewedIds = () => read();
