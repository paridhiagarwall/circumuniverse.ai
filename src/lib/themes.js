// Colour themes. This file is the single source of truth: the theme picker
// (Account Settings) reads it directly, and `npm run themes` runs
// scripts/generate-themes.mjs, which turns it into src/styles/themes.css.
// Edit a hex here, regenerate, commit both files.
//
// Every primary is contrast-checked: white text on `primary` and `primary` text
// on white/`background` both clear WCAG AA (4.5:1). Status colours (success,
// warning, danger) are deliberately NOT themed, so "paid" is always green and
// "failed" is always red whichever palette is active.

export const DEFAULT_THEME = 'steel';
export const THEME_STORAGE_KEY = 'sne_theme';

// `neutral` names the grey ramp (see NEUTRAL_RAMPS in the generator) that
// backs every slate-*/gray-* utility under that theme — cool greys for the blue
// and teal palettes, warm or graphite greys for the others.
export const THEMES = [
  {
    id: 'steel',
    label: 'Steel Navy',
    description: 'Deep navy with amber highlights. Industrial and serious.',
    neutral: 'slate',
    colors: {
      background: '#F4F6F8', foreground: '#16202B',
      primary: '#1F3A5F', hover: '#142840', tint: '#EAF0F7', tintStrong: '#D5E0EE', soft: '#B9CBE0', ink: '#142840',
      wash: '#E6EDF6',
      secondary: '#1B2430',
      cta: '#E8A317', ctaForeground: '#1B2430', ctaHover: '#D19212',
    },
  },
  {
    id: 'forest',
    label: 'Forest Green',
    description: 'Rich green on warm off-white. Trustworthy and grounded.',
    neutral: 'stone',
    colors: {
      background: '#F5F7F4', foreground: '#14201A',
      primary: '#1F6B4A', hover: '#14503A', tint: '#E8F3EE', tintStrong: '#D1E7DB', soft: '#A9D1BD', ink: '#14503A',
      wash: '#E4F0E9',
      secondary: '#1F2A24',
      cta: '#C58A12', ctaForeground: '#1F2A24', ctaHover: '#AE7810',
    },
  },
  {
    id: 'signal',
    label: 'Signal Red',
    description: 'Deep red with graphite. Automotive and high energy.',
    neutral: 'neutral',
    colors: {
      background: '#F6F5F4', foreground: '#16181B',
      primary: '#B42318', hover: '#8A1B12', tint: '#FDEDEA', tintStrong: '#FAD7D2', soft: '#F1B3AB', ink: '#7A1710',
      wash: '#F9E6E2',
      secondary: '#22252A',
      cta: '#22252A', ctaForeground: '#FFFFFF', ctaHover: '#0F1113',
    },
  },
  {
    id: 'teal',
    label: 'Deep Teal',
    description: 'Calm teal on cool off-white. Modern and clean.',
    neutral: 'slate',
    colors: {
      background: '#F3F7F7', foreground: '#10201F',
      primary: '#0F6E76', hover: '#0A5057', tint: '#E6F3F4', tintStrong: '#CDE7E9', soft: '#9FCDD1', ink: '#0A4A50',
      wash: '#E1F0F1',
      secondary: '#17262B',
      cta: '#E8A317', ctaForeground: '#17262B', ctaHover: '#D19212',
    },
  },
  {
    id: 'classic',
    label: 'Classic Blue',
    description: 'The original SNE Platform blue.',
    neutral: 'classic',
    colors: {
      background: '#F6F8FB', foreground: '#111111',
      primary: '#0B5ED7', hover: '#083B8A', tint: '#EFF6FF', tintStrong: '#DBEAFE', soft: '#BFDBFE', ink: '#1E40AF',
      wash: '#EAF1FD',
      secondary: '#1F2937',
      cta: '#0B5ED7', ctaForeground: '#FFFFFF', ctaHover: '#083B8A',
    },
  },
];

export const isTheme = (id) => THEMES.some((t) => t.id === id);

// Storage can throw (private windows, blocked storage); the theme then just
// falls back to the default for that visit.
export const getStoredTheme = () => {
  try {
    const id = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(id) ? id : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
};

// The browser chrome (mobile address bar) follows the active primary colour.
const syncMetaThemeColor = (id) => {
  const theme = THEMES.find((t) => t.id === id);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (theme && meta) meta.setAttribute('content', theme.colors.primary);
};

export const applyTheme = (id, { persist = true } = {}) => {
  const next = isTheme(id) ? id : DEFAULT_THEME;
  document.documentElement.dataset.theme = next;
  syncMetaThemeColor(next);
  if (persist) {
    try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch { /* ignore */ }
  }
  return next;
};

// Third-party widgets (Razorpay's checkout) take a literal hex, not a CSS
// variable, so read the active primary back out of the stylesheet.
export const getPrimaryHex = () => {
  const channels = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim().split(/\s+/).map(Number);
  if (channels.length !== 3 || channels.some(Number.isNaN)) return '#0B5ED7';
  return `#${channels.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
};
