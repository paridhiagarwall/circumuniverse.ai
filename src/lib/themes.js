// Colour themes. This file is the single source of truth: the theme picker
// (Account Settings) reads it directly, and `npm run themes` runs
// scripts/generate-themes.mjs, which turns it into src/styles/themes.css.
// Edit a hex here, regenerate, commit both files.
//
// Every primary is contrast-checked: white text on `primary` and `primary` text
// on white/`background` both clear WCAG AA (4.5:1). Status colours (success,
// warning, danger) are deliberately NOT themed, so "paid" is always green and
// "failed" is always red whichever palette is active.

export const DEFAULT_THEME = 'sage';
export const THEME_STORAGE_KEY = 'sne_theme';


// Builds a palette from the handful of values a designer actually chooses. The
// tints, soft border colour and backdrop wash are mixed from the primary, so a
// new theme needs about a dozen values instead of seventeen.
const mix = (a, b, amount) => {
  const parse = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [parse(a), parse(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * amount).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
};
const palette = ({ id, label, description, group, neutral, background, foreground, primary, hover, glow, secondary, cta, ctaForeground, ctaHover }) => ({
  id,
  label,
  description,
  group,
  neutral,
  colors: {
    background, foreground,
    primary, hover,
    glow: glow ?? hover,
    tint: mix(primary, '#FFFFFF', 0.9),
    tintStrong: mix(primary, '#FFFFFF', 0.8),
    soft: mix(primary, '#FFFFFF', 0.62),
    ink: hover,
    wash: mix(background, primary, 0.07),
    secondary,
    cta, ctaForeground, ctaHover,
  },
});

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
  // ── More palettes, inspired by current B2B/SaaS palette guidance. Where a
  // reference primary was too light for white text, the shade is deepened so it
  // still passes WCAG AA (the generator refuses to build a palette that doesn't).
  palette({
    id: 'midnight', label: 'Midnight Indigo', description: 'Deep indigo with amber. Focused and technical.', neutral: 'slate',
    background: '#F5F6FD', foreground: '#14152B', primary: '#4338CA', hover: '#3730A3', secondary: '#1E1B4B',
    cta: '#F59E0B', ctaForeground: '#1E1B4B', ctaHover: '#D98706',
  }),
  palette({
    id: 'amethyst', label: 'Amethyst', description: 'Royal purple with orange. Bold but polished.', neutral: 'slate',
    background: '#F8F6FC', foreground: '#1B1330', primary: '#6D28D9', hover: '#5B21B6', secondary: '#2E1065',
    cta: '#F97316', ctaForeground: '#2B1200', ctaHover: '#E5650A',
  }),
  palette({
    id: 'burgundy', label: 'Burgundy & Cream', description: 'Burgundy on warm cream. Editorial and premium.', neutral: 'stone',
    background: '#FDFBF7', foreground: '#1B1A17', primary: '#7A1F2B', hover: '#5E1621', secondary: '#1B263B',
    cta: '#1B263B', ctaForeground: '#FFFFFF', ctaHover: '#111A2B',
  }),
  palette({
    id: 'sage', label: 'Sage Studio', description: 'Soft sage with charcoal on beige. Calm and understated.', neutral: 'stone',
    background: '#F5F1EA', foreground: '#1F2421', primary: '#4A6B57', hover: '#38533F', secondary: '#292524',
    cta: '#292524', ctaForeground: '#FFFFFF', ctaHover: '#1C1917',
  }),
  palette({
    id: 'ocean', label: 'Ocean Cyan', description: 'Crisp cyan with a warm orange. Clear and modern.', neutral: 'slate',
    background: '#F2F9FB', foreground: '#0F2027', primary: '#0E7490', hover: '#155E75', secondary: '#0C3B4D',
    cta: '#F28C28', ctaForeground: '#2A1500', ctaHover: '#DB7A18',
  }),
  palette({
    id: 'terracotta', label: 'Terracotta', description: 'Terracotta and charcoal. Warm and earthy.', neutral: 'stone',
    background: '#FBF7F3', foreground: '#211A16', primary: '#C2410C', hover: '#9A3412', secondary: '#292524',
    cta: '#292524', ctaForeground: '#FFFFFF', ctaHover: '#1C1917',
  }),
  palette({
    id: 'emerald', label: 'Emerald & Navy', description: 'Fresh emerald with deep navy. Financial and trusted.', neutral: 'slate',
    background: '#F3FAF6', foreground: '#0F1F19', primary: '#047857', hover: '#065F46', secondary: '#0B2545',
    cta: '#0B2545', ctaForeground: '#FFFFFF', ctaHover: '#071A33',
  }),
  palette({
    id: 'ink', label: 'Ink & Electric', description: 'Near-black with electric blue. Minimal and sharp.', neutral: 'gray',
    background: '#F6F7F9', foreground: '#0B0F19', primary: '#111827', hover: '#030712', secondary: '#111827',
    cta: '#2563EB', ctaForeground: '#FFFFFF', ctaHover: '#1D4ED8',
  }),
  palette({
    id: 'espresso', label: 'Espresso & Gold', description: 'Deep espresso brown with gold. Rich and confident.', neutral: 'stone',
    background: '#FAF6F1', foreground: '#221A15', primary: '#5C3D2E', hover: '#43291D', secondary: '#3A2A20',
    cta: '#D4A017', ctaForeground: '#2B1F00', ctaHover: '#B8890F',
  }),
  palette({
    id: 'berry', label: 'Berry & Teal', description: 'Berry pink with a deep teal accent. Friendly and distinctive.', neutral: 'stone',
    background: '#FDF7F9', foreground: '#24121A', primary: '#BE185D', hover: '#9D174D', secondary: '#4A0D26',
    cta: '#0F766E', ctaForeground: '#FFFFFF', ctaHover: '#115E59',
  }),
  palette({
    id: 'copper', label: 'Slate & Copper', description: 'Cool slate with a copper accent. Refined and steady.', neutral: 'slate',
    background: '#F6F7F9', foreground: '#0F172A', primary: '#334155', hover: '#1E293B', secondary: '#1E293B',
    cta: '#B45309', ctaForeground: '#FFFFFF', ctaHover: '#92400E',
  }),
  palette({
    id: 'olive', label: 'Olive & Brass', description: 'Workwear olive with brass. Rugged and practical.', neutral: 'stone',
    background: '#F7F6EF', foreground: '#1C1E12', primary: '#4B5320', hover: '#363C17', secondary: '#2A2D17',
    cta: '#C9A227', ctaForeground: '#262100', ctaHover: '#B08D1C',
  }),
  palette({
    id: 'denim', label: 'Denim & Sand', description: 'Denim blue on sand with terracotta. Warm and grounded.', neutral: 'stone',
    background: '#F7F3EC', foreground: '#1A2129', primary: '#2F5D8A', hover: '#234668', secondary: '#1C2733',
    cta: '#C2410C', ctaForeground: '#FFFFFF', ctaHover: '#9A3412',
  }),
  // ── Vivid palettes, inspired by multi-hue pastel-and-saturated palette boards:
  // the hero and sign-in panel blend two hues (primary → glow), backgrounds carry
  // a tint of the palette, and the accent is a bright colour. Pale source colours
  // become backgrounds, tints and accents; primary and glow are deepened so white
  // text on them still passes WCAG AA.
  palette({
    id: 'coral', label: 'Coral Reef', group: 'Vivid', description: 'Deep teal to ocean blue with a coral accent. Lively and fresh.', neutral: 'slate',
    background: '#F3FBFA', foreground: '#0B2A2C', primary: '#075F63', hover: '#054A4D', glow: '#226089', secondary: '#063B3E',
    cta: '#FF5959', ctaForeground: '#2B0808', ctaHover: '#F04545',
  }),
  palette({
    id: 'lagoon', label: 'Lagoon Cream', group: 'Vivid', description: 'Petrol blue to emerald on warm cream with a mint accent. Calm and inviting.', neutral: 'stone',
    background: '#FAF5E9', foreground: '#0E2A33', primary: '#114B5F', hover: '#0C3A4A', glow: '#16805F', secondary: '#0C3A4A',
    cta: '#88D398', ctaForeground: '#0E2A1B', ctaHover: '#74C285',
  }),
  palette({
    id: 'lilac', label: 'Lilac Sky', group: 'Vivid', description: 'Orchid purple to periwinkle with an aqua accent. Dreamy and modern.', neutral: 'slate',
    background: '#F8F4FC', foreground: '#221533', primary: '#7B3FA0', hover: '#5F2E85', glow: '#4F5BB5', secondary: '#2E1A4A',
    cta: '#ACE7EF', ctaForeground: '#0F2A33', ctaHover: '#8DD8E3',
  }),
  palette({
    id: 'peach', label: 'Peach Sage', group: 'Vivid', description: 'Sage green to teal with a soft peach accent. Warm and natural.', neutral: 'stone',
    background: '#FDF6EF', foreground: '#1F2A22', primary: '#4E6E46', hover: '#3B5535', glow: '#3F7F6E', secondary: '#2B3A2A',
    cta: '#F8CFAF', ctaForeground: '#3A1D0A', ctaHover: '#F0BC92',
  }),
  palette({
    id: 'plum', label: 'Plum Blossom', group: 'Vivid', description: 'Plum to rose with a coral accent. Elegant and warm.', neutral: 'stone',
    background: '#FCF6F7', foreground: '#2A1428', primary: '#61305D', hover: '#4A2247', glow: '#A6485C', secondary: '#3A1D38',
    cta: '#F68679', ctaForeground: '#3A0F0B', ctaHover: '#EE7466',
  }),
  palette({
    id: 'sunset', label: 'Sunset Market', group: 'Vivid', description: 'Navy to crimson with a golden accent. Bold and energetic.', neutral: 'stone',
    background: '#FFF9EE', foreground: '#1B2433', primary: '#2C4059', hover: '#1F3045', glow: '#B8434A', secondary: '#1F3045',
    cta: '#FFD461', ctaForeground: '#2C2200', ctaHover: '#F2C24B',
  }),
  palette({
    id: 'violet', label: 'Royal Violet', group: 'Vivid', description: 'Deep plum to periwinkle with a salmon accent. Rich and playful.', neutral: 'slate',
    background: '#F8F4FB', foreground: '#22102B', primary: '#6B3779', hover: '#552B61', glow: '#6C5FA7', secondary: '#2E1638',
    cta: '#FA8573', ctaForeground: '#3B0E08', ctaHover: '#F27260',
  }),
  palette({
    id: 'lime', label: 'Indigo Lime', group: 'Vivid', description: 'Deep indigo to green with a lime accent. Electric and fresh.', neutral: 'slate',
    background: '#F3F8F5', foreground: '#0F1230', primary: '#0E117A', hover: '#0A0D5E', glow: '#1D7F58', secondary: '#0A0D5E',
    cta: '#DCF516', ctaForeground: '#1A2000', ctaHover: '#C8E010',
  }),
  palette({
    id: 'peony', label: 'Blush Peony', group: 'Vivid', description: 'Deep mulberry to raspberry with a pink accent. Romantic and confident.', neutral: 'stone',
    background: '#FFF7F7', foreground: '#2B1020', primary: '#833861', hover: '#692C4E', glow: '#C0455F', secondary: '#4A1D38',
    cta: '#FF8997', ctaForeground: '#3B0A14', ctaHover: '#F57686',
  }),
  palette({
    id: 'azure', label: 'Azure Sky', group: 'Vivid', description: 'Bright blue to deep cyan with a cyan accent. Clear and optimistic.', neutral: 'slate',
    background: '#F4F9FE', foreground: '#0E1E33', primary: '#345FAE', hover: '#284B8C', glow: '#0B7285', secondary: '#1B2F52',
    cta: '#01D1FF', ctaForeground: '#002733', ctaHover: '#00B9E3',
  }),
  palette({
    id: 'meadow', label: 'Golden Meadow', group: 'Vivid', description: 'Teal to deep blue on soft yellow with a butter accent. Sunny and calm.', neutral: 'stone',
    background: '#FFFCEB', foreground: '#12292B', primary: '#23797B', hover: '#1B6062', glow: '#226089', secondary: '#154547',
    cta: '#FDF4A9', ctaForeground: '#2A2600', ctaHover: '#F5E97F',
  }),
  palette({
    id: 'cherry', label: 'Cherry Noir', group: 'Vivid', description: 'Near-black plum to wine with a cherry accent. Dramatic and refined.', neutral: 'stone',
    background: '#FEF6EE', foreground: '#231620', primary: '#34222E', hover: '#241720', glow: '#7A2E48', secondary: '#241720',
    cta: '#C62E36', ctaForeground: '#FFFFFF', ctaHover: '#A9242B',
  }),
  {
    id: 'classic',
    label: 'Classic Blue',
    description: 'The original CircumUniverse blue.',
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
