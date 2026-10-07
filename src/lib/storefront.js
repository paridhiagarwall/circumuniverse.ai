// The store a visitor is browsing (/t/:slug). Kept in sessionStorage so it lasts
// for the visit and a new tab starts on the main store. The slug only chooses
// which store's public catalogue is shown; the server grants no access for it.
const KEY = 'sne_store';
const PUBLIC_PATHS = ['/products', '/categories', '/settings/public'];

export const getStore = () => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
};

export const setStore = (store) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ slug: store.slug, name: store.name, brand: store.brand || {} }));
  } catch {
    // Blocked storage: the store choice just lasts until the page reloads.
  }
};

export const clearStore = () => {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // nothing stored
  }
  applyBrandColor(null);
};

// Header for public catalogue calls only; every other call ignores the store.
export const storeHeaders = (endpoint) => {
  const store = getStore();
  if (!store?.slug || !PUBLIC_PATHS.some((p) => endpoint.startsWith(p))) return {};
  return { 'X-Tenant-Slug': store.slug };
};

const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = ([r, g, b]) => {
  const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
// White text on the colour must stay readable (WCAG AA, 4.5:1).
export const hasGoodContrast = (hex) => /^#[0-9a-f]{6}$/i.test(hex) && 1.05 / (luminance(parse(hex)) + 0.05) >= 4.5;

const mixWith = (rgb, target, amount) => rgb.map((v, i) => Math.round(v + (target[i] - v) * amount)).join(' ');
const VARS = ['--primary', '--primary-hover', '--primary-glow', '--primary-tint', '--primary-tint-strong', '--primary-soft', '--primary-ink'];

// Applies the store's colour over the active theme, or removes it (null).
// A colour that would make white text hard to read is ignored.
export const applyBrandColor = (hex) => {
  const root = document.documentElement.style;
  if (!hex || !hasGoodContrast(hex)) {
    VARS.forEach((v) => root.removeProperty(v));
    return;
  }
  const rgb = parse(hex);
  const dark = mixWith(rgb, [0, 0, 0], 0.25);
  root.setProperty('--primary', rgb.join(' '));
  root.setProperty('--primary-hover', dark);
  root.setProperty('--primary-glow', dark);
  root.setProperty('--primary-ink', dark);
  root.setProperty('--primary-tint', mixWith(rgb, [255, 255, 255], 0.9));
  root.setProperty('--primary-tint-strong', mixWith(rgb, [255, 255, 255], 0.8));
  root.setProperty('--primary-soft', mixWith(rgb, [255, 255, 255], 0.62));
};
