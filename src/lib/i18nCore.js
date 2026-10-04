import hi from '../locales/hi';

// Pure translation helpers, kept free of React so they can be unit-tested.
// English text is the key: translate('hi', 'Place Order') returns the Hindi
// string when one exists, otherwise the English text itself — a missing
// translation degrades to English instead of showing a raw key.
// Placeholders use {name} and are filled from the vars argument.

export const STORAGE_KEY = 'sne_lang';
export const LANGUAGES = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'hi', label: 'हिन्दी', short: 'हि' },
];
export const DICTIONARIES = { en: {}, hi };

export const interpolate = (text, vars) =>
  vars ? text.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m)) : text;

export const translate = (lang, text, vars) =>
  interpolate(DICTIONARIES[lang]?.[text] ?? text, vars);

// Picks the Hindi variant of a data field (nameHi, detailsHi, unitHi) when the
// language is Hindi and the admin actually filled it in; otherwise English.
// pickField('hi', product, 'name') -> product.nameHi || product.nameEn
export const pickField = (lang, item, field) => {
  if (!item) return '';
  const en = item[`${field}En`];
  if (lang !== 'hi') return en;
  const hi = item[`${field}Hi`];
  return typeof hi === 'string' && hi.trim() ? hi : en;
};

export const getStoredLang = () => {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return DICTIONARIES[v] ? v : 'en';
  } catch {
    return 'en';
  }
};
