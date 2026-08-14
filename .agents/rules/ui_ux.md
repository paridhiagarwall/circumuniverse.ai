---
description: Enforces the Gen-Z Aura UI/UX aesthetic rules for the SNE platform.
trigger: always_on
---

# UI/UX Aesthetic Rules: Gen-Z Aura (SNE Platform)

Whenever you are asked to style or design UI components for this project, you MUST adhere strictly to the following Gen-Z aesthetic rules:

## 1. Color Palette (Aura / Dark Mode B2B)
- **Backgrounds**: Use stark, high-contrast backgrounds. Primarily very dark (Zinc-950 `#09090b`) or Stark White (`#ffffff`).
- **Gradients**: Use highly saturated, vibrant "Aura" gradients for primary actions.
  - The primary accent gradient is: `linear-gradient(135deg, #8b5cf6, #ec4899)` (Electric Violet to Hot Pink).
- **Accents**: Use Neon/Acid colors for badges and highlights (e.g., Acid Lime `#bef264`, Hot Pink `#ec4899`, Electric Indigo `#4f46e5`).

## 2. Typography & Spacing
- **Font Weights**: Headers should be extremely bold (`font-weight: 800` or `900`).
- **Tracking**: Use tight letter-spacing for headers (`letter-spacing: -0.04em`).
- **Whitespace**: "Whitespace is luxury." Use very large padding and margins to let content breathe. Avoid cramped layouts.

## 3. Shapes & Geometry
- **Buttons**: All primary and secondary action buttons MUST be fully pill-shaped (`border-radius: 9999px` or `var(--radius-full)`).
- **Cards**: All cards and containers MUST use smooth squircles/high border radiuses (`border-radius: 20px` or `var(--radius-md)`). Do not use sharp corners unless explicitly requested.

## 4. Shadows & Depth
- **No Cheap Drop Shadows**: Avoid harsh, dark, low-spread drop shadows.
- **Glassy Shadows**: Use highly diffused, colorful, or ultra-soft glassy shadows (e.g., `box-shadow: 0 10px 40px rgba(139, 92, 246, 0.15)`).
- **Glow Effects**: Hover states should add a colorful "glow" effect rather than a generic dark shadow.

## 5. Micro-Interactions
- Elements should feel "alive".
- Add smooth `transform: scale(1.02)` lift animations on hover for buttons and cards.
- Keep transitions snappy but smooth (`transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)`).

Follow these rules unconditionally when modifying `.css` or `.jsx` styling.
