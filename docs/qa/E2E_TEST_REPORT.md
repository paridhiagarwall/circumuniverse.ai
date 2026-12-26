See [executed results](RESULTS.md) for current outcomes. This checklist records the earlier review.

# End-to-end coverage review

Static mapping of [the API flow](../../backend/growth/flow.js) to [manual UAT](UAT_REPORT.md). No browser outcome is inferred.

| Journey | Existing API assertions or successful calls expected by test | Additional evidence needed |
|---|---|---|
| J1 | Registration, pending store denial, verification, publication, inquiry by known ID and qualification | Search to storefront navigation, correct buyer contact, persisted qualified state |
| J2 | Buyer registration, invalid qty, two quotes, supplier isolation, repeated same-quote acceptance and one order | Buyer comparison, winning amount and terms, competing quotes race, expiry |
| J3 | Physical listing only | Entire software supplier and demo path |
| J4 | Free limit, failed Pro, paid Pro, stale revision, third listing, Scale and cancellation | Intermediate amounts, expiry, each cap and UI reconciliation |
| J5 | Negative budget, skipped step, foreign approval denial, complete lifecycle and qualified count | Sponsorship, spend, cancellation, attribution window and report display |
| J6 | Verify, moderate, absence from returned listings and some denial event | Targeted search after hiding, payment oversight and specific audit entries |
| J7 | Foreign lead absent, forbidden writes and logout | Correlated denial, unchanged records and clean session switch |

For browser execution use Playwright with separate contexts in Chromium, Firefox and WebKit. Capture screenshots at handoffs, trace failures and retain sanitized network status and reproduction steps. Record engine version, viewport, fixture and case ID. Check desktop 1440×900, tablet 768×1024 and phone 360×800, including rotation and refresh. Verify every primary route and return path, empty states, validation, slow responses and recovery.

Review keyboard-only completion, visible focus and focus restoration, accessible names, announced errors and status, contrast, 200% zoom, 320 CSS pixel reflow and screen-reader reading order. Pay particular attention to quote comparisons and campaign actions on narrow screens. Pair automated scans with manual WCAG 2.2 AA review.
