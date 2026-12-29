# Website copy

Copy lives in `growth/site/content.js`, `Home.jsx` and `Pages.jsx`. Edit it there.

**Headline.** Buyers ask. Suppliers quote. Orders move.
The suggested "Infinite business opportunities" was not used, because the pilot cannot support it.

**Actions.** Start your business. Explore the marketplace.

**Claims rule.** Each statement must match working behavior. Update the page in the same change as the feature.

|Claim|Evidence|
|---|---|
|Reviewed businesses|Admin approval and suspension|
|Separate records|Row policies, `isolation.sql`|
|Authenticator codes, sessions end on change|`mfa.js`, `mfa-journey.mjs`|
|Data download|`export` action|
|Sponsored listings need approval|Campaign transitions in `flow.js`|

Never add customer names, totals, ratings or partner logos without a real source and permission.
