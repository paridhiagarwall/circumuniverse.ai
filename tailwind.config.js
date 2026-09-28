/** @type {import('tailwindcss').Config} */

// Colours are space-separated RGB channels in CSS variables (src/styles/themes.css),
// so every theme works with Tailwind's opacity modifiers, e.g. bg-primary/90.
const c = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const ramp = (name) => Object.fromEntries(
  [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((shade) => [shade, c(`${name}-${shade}`)])
);

export default {
  darkMode: ["class"],
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        border: c('border'),
        input: c('input'),
        ring: c('ring'),
        background: c('background'),
        foreground: c('foreground'),
        primary: {
          DEFAULT: c('primary'),
          foreground: c('primary-foreground'),
          hover: c('primary-hover'),
          glow: c('primary-glow'),
          tint: c('primary-tint'),
          'tint-strong': c('primary-tint-strong'),
          soft: c('primary-soft'),
          ink: c('primary-ink'),
        },
        secondary: {
          DEFAULT: c('secondary'),
          foreground: c('secondary-foreground'),
        },
        destructive: {
          DEFAULT: c('destructive'),
          foreground: c('destructive-foreground'),
        },
        muted: {
          DEFAULT: c('muted'),
          foreground: c('muted-foreground'),
        },
        accent: {
          DEFAULT: c('accent'),
          foreground: c('accent-foreground'),
        },
        popover: {
          DEFAULT: c('popover'),
          foreground: c('popover-foreground'),
        },
        card: {
          DEFAULT: c('card'),
          foreground: c('card-foreground'),
        },
        // Call-to-action colour: primary in Classic, amber/graphite in the
        // other themes (see src/lib/themes.js).
        cta: {
          DEFAULT: c('cta'),
          foreground: c('cta-foreground'),
          hover: c('cta-hover'),
        },
        // The grey ramps are theme-driven too, so warm and cool palettes both
        // get matching neutrals (values live in src/styles/themes.css).
        slate: ramp('slate'),
        gray: ramp('gray'),
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      boxShadow: {
        'card': '0 4px 16px rgba(15, 23, 42, 0.06)',
        'card-hover': '0 8px 24px rgba(15, 23, 42, 0.10)',
      }
    },
  },
  plugins: [require("tailwindcss-animate")],
}
