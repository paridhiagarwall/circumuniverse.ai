# Landing page requirements

**Goal.** A visitor understands the product in one screen, tries one part of it, and registers or opens the marketplace.

**Readers.** Supplier owners (first), business buyers (second).

|Requirement|Where|
|---|---|
|Prerendered pages at clean addresses|`/`, `/solutions/`, `/advertising/`, `/pricing/`, `/faq/`, `/about/`, `/legal/`|
|Workspace unchanged, moved to `/app/`|`growth/app/index.html`. Old `/#/...` links redirect.|
|Story from scattered to ordered|`growth/site/Home.jsx`, five panels|
|Quotation, listing and pipeline demos|`Home.jsx`. Sample data is labeled.|
|Prices and limits from one source|`backend/growth/plans.js`|
|Calculator labeled as an estimate|`growth/site/calc.js`, tested with zero input|
|Theme, motion pause, WebGL fallback|`theme.js`, `motion.js`, `Stage.jsx`|

**Changed from the brief.** Ten scenes became five scroll panels plus sections, because one idea per screen reads faster. Advertising, pipeline and plans are interactive sections, not 3D scenes. Trials, annual billing, contact and testimonials are absent because they do not exist.
