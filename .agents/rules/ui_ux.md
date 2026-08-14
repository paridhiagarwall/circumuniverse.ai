---
description: Enforces the Gen-Z Aura UI/UX aesthetic rules for the SNE platform.
trigger: always_on
---

# UI/UX Aesthetic Rules: Gen-Z Aura (SNE Platform)

Whenever you are asked to style or design UI components for this project, you MUST adhere strictly to the following Gen-Z aesthetic rules:

## 1. Color Palette (Simple & Solid)
- **Strictly No Gradients**: NEVER use gradients anywhere in the UI.
- **Maximum 4-5 Colors**: Use a highly constrained color palette.
  1. Base Background: `#f8f9fa` (Off-white/Light Gray)
  2. Surface: `#ffffff` (Pure White)
  3. Primary/Text: `#000000` (Pitch Black)
  4. Accent: `#4f46e5` (Solid Electric Indigo)
  5. Borders/Muted: `#e5e7eb` (Neutral Gray)

## 2. Typography & Spacing
- **Font Weights**: Headers should be extremely bold (`font-weight: 800` or `900`).
- **Tracking**: Use tight letter-spacing for headers (`letter-spacing: -0.04em`).
- **Whitespace**: "Whitespace is luxury." Use very large padding and margins to let content breathe. Avoid cramped layouts.

## 3. Shapes & Geometry
- **Buttons**: All primary and secondary action buttons MUST be fully pill-shaped (`border-radius: 9999px` or `var(--radius-full)`).
- **Cards**: All cards and containers MUST use smooth squircles/high border radiuses (`border-radius: 20px` or `var(--radius-md)`). Do not use sharp corners unless explicitly requested.

## 4. Shadows & Depth
- **Simple Solid Shadows or None**: Use flat design elements where possible. If shadows are needed, use a very simple, soft, neutral gray drop shadow (`box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05)`).
- **No Glow Effects**: Do not use colored hover glows.

## 5. Micro-Interactions
- Elements should feel "alive".
- Add smooth `transform: scale(1.02)` lift animations on hover for buttons and cards.
- Keep transitions snappy but smooth (`transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)`).

Follow these rules unconditionally when modifying `.css` or `.jsx` styling.
