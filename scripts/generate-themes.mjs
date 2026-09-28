// Generates src/styles/themes.css from src/lib/themes.js.
// Run with `npm run themes` after editing a palette, and commit both files.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { THEMES, DEFAULT_THEME } from '../src/lib/themes.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

// Tailwind's stock grey ramps, as R G B. `classic` keeps slate and gray as two
// distinct ramps exactly as before the theme system, so the original blue theme
// renders pixel-identically; every other theme backs both with one ramp.
const RAMPS = {
  slate: [[248, 250, 252], [241, 245, 249], [226, 232, 240], [203, 213, 225], [148, 163, 184], [100, 116, 139], [71, 85, 105], [51, 65, 85], [30, 41, 59], [15, 23, 42], [2, 6, 23]],
  gray: [[249, 250, 251], [243, 244, 246], [229, 231, 235], [209, 213, 219], [156, 163, 175], [107, 114, 128], [75, 85, 99], [55, 65, 81], [31, 41, 55], [17, 24, 39], [3, 7, 18]],
  stone: [[250, 250, 249], [245, 245, 244], [231, 229, 228], [214, 211, 209], [168, 162, 158], [120, 113, 108], [87, 83, 78], [68, 64, 60], [41, 37, 36], [28, 25, 23], [12, 10, 9]],
  neutral: [[250, 250, 250], [245, 245, 245], [229, 229, 229], [212, 212, 212], [163, 163, 163], [115, 115, 115], [82, 82, 82], [64, 64, 64], [38, 38, 38], [23, 23, 23], [10, 10, 10]],
};

const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const ch = (triplet) => triplet.join(' ');

// Grey 500 is the app's standard secondary text. Stock Tailwind values fall just
// under WCAG AA (4.5:1) on some tinted page backgrounds, so for the non-classic
// themes step shade 500 toward shade 600 until it reaches 4.6:1 on that theme's
// own background. Classic is left exactly as it was.
const lum = ([r, g, b]) => [r, g, b].map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; })
  .reduce((acc, v, i) => acc + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const withReadableGrey500 = (ramp, background) => {
  const i500 = SHADES.indexOf(500);
  const i600 = SHADES.indexOf(600);
  const next = ramp.map((t) => [...t]);
  for (let step = 0; step <= 20 && contrast(next[i500], background) < 4.6; step += 1) {
    next[i500] = ramp[i500].map((v, k) => Math.round(v + ((ramp[i600][k] - v) * step) / 20));
  }
  return next;
};

// A palette that can't be read is a bug, so refuse to generate one. Classic is
// exempt: it is the original blue, kept exactly as it shipped.
const assertReadable = (theme) => {
  const c = theme.colors;
  const white = [255, 255, 255];
  const checks = [
    ['white on primary', white, rgb(c.primary)],
    ['primary on background', rgb(c.primary), rgb(c.background)],
    ['white on hover', white, rgb(c.hover)],
    ['CTA text on CTA', rgb(c.ctaForeground), rgb(c.cta)],
    ['ink on tint', rgb(c.ink), rgb(c.tint)],
    ['foreground on background', rgb(c.foreground), rgb(c.background)],
    ['white on glow (gradient end)', white, rgb(c.glow ?? c.hover)],
  ];
  const failures = checks
    .map(([name, a, b]) => [name, contrast(a, b)])
    .filter(([, ratio]) => ratio < 4.5)
    .map(([name, ratio]) => `${name} ${ratio.toFixed(2)}:1`);
  if (failures.length) throw new Error(`Theme "${theme.id}" fails WCAG AA (4.5:1): ${failures.join(', ')}`);
};

const block = (theme) => {
  if (theme.neutral !== 'classic') assertReadable(theme);
  const c = theme.colors;
  const bg = rgb(c.background);
  const slate = theme.neutral === 'classic' ? RAMPS.slate : withReadableGrey500(RAMPS[theme.neutral], bg);
  const gray = theme.neutral === 'classic' ? RAMPS.gray : withReadableGrey500(RAMPS[theme.neutral], bg);
  const ramp = (name, r) => SHADES.map((s, i) => `  --${name}-${s}: ${ch(r[i])};`).join('\n');
  const idx = (s) => SHADES.indexOf(s);
  return [
    `  --background: ${ch(rgb(c.background))};`,
    `  --foreground: ${ch(rgb(c.foreground))};`,
    '  --card: 255 255 255;',
    '  --card-foreground: ' + ch(rgb(c.foreground)) + ';',
    '  --popover: 255 255 255;',
    '  --popover-foreground: ' + ch(rgb(c.foreground)) + ';',
    `  --primary: ${ch(rgb(c.primary))};`,
    '  --primary-foreground: 255 255 255;',
    `  --primary-hover: ${ch(rgb(c.hover))};`,
    `  --primary-glow: ${ch(rgb(c.glow ?? c.hover))};`,
    `  --primary-tint: ${ch(rgb(c.tint))};`,
    `  --primary-tint-strong: ${ch(rgb(c.tintStrong))};`,
    `  --primary-soft: ${ch(rgb(c.soft))};`,
    `  --primary-ink: ${ch(rgb(c.ink))};`,
    `  --primary-wash: ${ch(rgb(c.wash))};`,
    `  --secondary: ${ch(rgb(c.secondary))};`,
    '  --secondary-foreground: 255 255 255;',
    `  --muted: ${ch(slate[idx(100)])};`,
    `  --muted-foreground: ${ch(slate[idx(500)])};`,
    `  --accent: ${ch(rgb(c.primary))};`,
    '  --accent-foreground: 255 255 255;',
    '  --destructive: 220 38 38;',
    '  --destructive-foreground: 255 255 255;',
    `  --border: ${ch(slate[idx(200)])};`,
    `  --input: ${ch(slate[idx(200)])};`,
    `  --ring: ${ch(rgb(c.primary))};`,
    `  --cta: ${ch(rgb(c.cta))};`,
    `  --cta-foreground: ${ch(rgb(c.ctaForeground))};`,
    `  --cta-hover: ${ch(rgb(c.ctaHover))};`,
    ramp('slate', slate),
    ramp('gray', gray),
  ].join('\n');
};

const out = [
  '/* GENERATED by scripts/generate-themes.mjs from src/lib/themes.js — do not edit by hand.',
  '   Run `npm run themes` after changing a palette. Values are space-separated RGB',
  '   channels so Tailwind can apply opacity modifiers (bg-primary/90). */',
  '',
  // The default theme is also `:root`, which has the same specificity as
  // [data-theme], so it must come FIRST or it would override every theme that
  // appears before it in the list.
  ...[...THEMES].sort((a, b) => (b.id === DEFAULT_THEME) - (a.id === DEFAULT_THEME)).map((theme) => {
    const selector = theme.id === DEFAULT_THEME ? `:root,\n[data-theme='${theme.id}']` : `[data-theme='${theme.id}']`;
    return `/* ${theme.label} */\n${selector} {\n${block(theme)}\n}\n`;
  }),
].join('\n');

fs.writeFileSync(path.join(root, 'src/styles/themes.css'), out);
console.log(`Wrote src/styles/themes.css (${THEMES.length} themes)`);
