# Motion design system

|Token|Value|Use|
|---|---|---|
|`--fast`|160 ms|Press and hover|
|`--mid`|380 ms|Bars, type width, menu|
|`--slow`|900 ms|Hero lines, once|
|`--out`|cubic-bezier(.16, 1, .3, 1)|Things that arrive|
|`--move`|cubic-bezier(.65, 0, .35, 1)|Things that travel|

Rules
- Scroll sets a target. The scene eases toward it. The page itself scrolls natively.
- One load sequence only. Sections do not fade in.
- Motion never hides text. All text is in the served HTML.
- The system reduced-motion setting, or **Pause motion** in the footer, stops the loop and all transitions. The scene then changes in single steps with scroll. The button choice is saved.
- The loop stops when the tab is hidden or an opaque section covers the scene.
