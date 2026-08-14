---
description: Enforces the Gen-Z Aura UI/UX aesthetic rules for the SNE platform.
trigger: always_on
---

# UI/UX Aesthetic Rules: DailyObjects Minimalist (SNE Platform)

Whenever you are asked to style or design UI components for this project, you MUST adhere strictly to the following aesthetic rules:

## 1. Color Palette (Simple, Solid, Flat)
- **Strictly No Gradients**: NEVER use gradients anywhere in the UI.
- **Maximum 4-5 Colors**:
  1. Base Background: `#f9fafb` (Very Light Gray) or `#ffffff` (Pure White).
  2. Surface: `#ffffff` (Pure White).
  3. Primary/Text: `#000000` (Pitch Black).
  4. Accent: `#000000` (Solid Black) for primary actions, or `#16a34a` (Solid Green) for success/checkout actions.
  5. Borders/Muted: `#e5e7eb` (Neutral Gray).

## 2. Typography & Spacing
- **Font Weights**: Headers should be clean and bold (`font-weight: 700` or `800`), not excessively heavy.
- **Whitespace**: Use ample padding and margins for a clean layout.
- **Tracking**: Standard letter spacing.

## 3. Shapes & Geometry
- **Sharp Corners or Minimal Rounding**: Do NOT use fully rounded pills (`border-radius: 9999px`) or large squircles (`20px`).
- **Border Radius Standards**:
  - Buttons: `2px` or `4px` (`var(--radius-sm)`).
  - Cards/Containers: `4px` or `8px` (`var(--radius-md)`).
  - Images: `0px` or `4px`.

## 4. Shadows & Depth
- **Zero or Ultra-Minimal Shadows**: The design relies on flat borders (`1px solid #e5e7eb`), NOT shadows.
- If a shadow is absolutely necessary for layering (e.g. modals), use an extremely subtle gray shadow (`0 2px 8px rgba(0,0,0,0.05)`).
- **No Hover Glows**: Never use colored hover glows or large bouncy drop shadows.

## 5. Micro-Interactions
- Keep it chic and professional.
- Use subtle background color shifts on hover.
- **No Lifts**: Do NOT use `transform: scale(1.02)` or `translateY` lifts on cards/buttons. Keep elements physically flat on hover.

Follow these rules unconditionally when modifying `.css` or `.jsx` styling.
