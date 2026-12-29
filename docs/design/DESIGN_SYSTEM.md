# Design system

This page covers the workspace at `/app/`. The website uses the same colour names with louder values. See [the brand system](BRAND_SYSTEM.md).

The workspace is quiet. Two ideas from the carton carry the look: the open page sits in the sidebar like a divider that joins the content, and a small carton fills up as a deal moves on. Everything else stays plain.

## Files

|File|Content|
|---|---|
|`growth/style.css`|Tokens, element defaults, shared classes, shell, marketplace|
|`growth/workspace/crm/crm.css`|Board, deal panel, tasks. Loads with those pages|
|`growth/workspace/ui.jsx`|`useCommand`, `Loaded`, `Field`, `money`, `day`|
|`growth/workspace/StageMark.jsx`|Deal stage as a carton and its name|
|`growth/workspace/shell/`|Sidebar, top bar, quick find, `Dialog`, `Popover`, theme choice|

## Colour

|Token|Light|Dark|Use|
|---|---|---|---|
|`--bg`|#f5f9f8|#0b232b|Page|
|`--side`|#dfe9e7|#061920|Sidebar|
|`--surface`|#ffffff|#11303a|Section, field, dialog|
|`--sunk`|#eaf1ef|#0d2932|Board column, hover|
|`--ink`|#0b2a32|#e9f2f0|Text|
|`--soft`|#47626a|#a7c0c1|Secondary text|
|`--line`|#cddad8|#27474f|Divider. Decoration only|
|`--edge`|#748d90|#698b92|Border of a field or button|
|`--brand`, `--on-brand`|#00685e, #ffffff|#6fd6c7, #06222a|Main action, link|
|`--tint`|#d5e9e5|#184a4f|Selected row, success message|
|`--kraft`, `--kraft-ink`, `--kraft-tint`|#c08e57, #7a4715, #f3e6d5|#cf9d62, #ecc592, #3b3223|Cartons, chart bars, notes, next step|
|`--signal`|#f5b81c|#f5b81c|Focus ring, unread count, high priority|
|`--bad`, `--bad-tint`|#97290f, #fce8e0|#ffb7a3, #4a261d|Error, late|

Use a token, never a hex value, so both themes work. Text uses `--ink`, `--soft`, `--brand`, `--kraft-ink` or `--bad`. Colour never carries meaning alone: a late task also says "Late".

## Type

Anybody at 88% width for page titles, totals and the name. Hanken Grotesk for all other text. Body 15 px, line height 1.55. `h1` 28 px, `h2` 18 px, `h3` 16 px, `small` 13 px. Numbers in tables have equal width. Write labels in sentence case.

## Space and shape

Sections have 20 px padding (16 px on phones) and a 14 px gap. Radius: 7 px for controls, 10 px for sections, 12 px for dialogs. Only things that float have a shadow. The content is at most 1180 px wide. Pipeline uses the full width.

## Elements

Feature pages use plain elements and get the look without classes. Defaults use `:where()`, so one class overrides them.

|Element|Look|
|---|---|
|`section`|A bordered surface. Inside another section it has no fill|
|`button`|Outlined|
|`button.primary`, a direct button of `form.fields`|Filled. Use one per group|
|`button.plain`, `button.link`|Text only|
|`form.fields` with `label`|Fields in a row that wrap. `.whole` takes a full row|
|`label.consent`|Checkbox with a sentence|
|`table`|Lines between rows. Wrap a wide table in `<div className="scroll" role="region" aria-label="…" tabIndex={0}>`|
|`dl.stats`|Figures in a strip|
|`section.empty`|Heading, one sentence, one action|
|`[role=status]`, `[role=alert]`|Success and error. Directly in `main` they stay in view|

## Components

- **Shell.** Sidebar of 236 px, or 64 px when collapsed (`cu-sidebar`). Below 1024 px it is a drawer. `shell/navigation.js` sorts pages into groups. A new page needs a line in `registry.js`; its icon in `Sidebar.jsx` is optional.
- **Quick find.** Ctrl+K or Command+K. Finds pages, starts a marketplace search, and finds deals and contacts for sellers.
- **Dialog.** A native `dialog`. The browser keeps focus inside and returns it. Mark the first field with `data-first`. `className="panel"` makes a side panel.
- **Popover.** A button and a panel. Escape closes it and returns focus.
- **StageMark.** Dashed carton: new. Outline: contacted. One side filled: qualified. Two sides: quoted. All sides: negotiation. Teal with a check: won. Crossed: lost.
- **Bars.** Deals by stage is a table with one bar colour. The number is always beside the bar.

## Rules

- A page name appears once as a button, in the sidebar. Give other buttons a different name.
- Show loading, empty and error states. Never show a number that nothing measured.
- Drag always has a button that does the same.
- The focus ring is marigold with an ink line, so it is visible on every surface.
- With reduced motion, nothing animates.
- `growth/accessibility.mjs` runs axe-core on every page of three roles, in both themes, at 320 and 1440 px. It also checks for sideways scroll at 768 and 1920 px.
