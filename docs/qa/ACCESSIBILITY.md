# Growth public accessibility smoke test

From the repository root with project dependencies and Playwright Chromium installed, point the check at an already running local Growth build.

```sh
node growth/accessibility.mjs
# Example for an isolated runner
GROWTH_URL=http://127.0.0.1:5317 node growth/accessibility.mjs
```

The default is http://127.0.0.1:4317. Use a disposable local instance or isolated CI target. No password or seeded account is required. The script starts no server, writes no screenshots and uses fresh anonymous browser contexts. It blocks service workers, cross-origin requests, non-GET requests and Growth API paths other than GET /v1/state. It never activates either auth submit button.

Each case prints PASS or FAIL. Any failure returns a nonzero exit status. A missing Marketplace heading across all cases warrants checking the target and its public state endpoint first.

- **Marketplace** checks the page title, document language, visible main landmark and level-one heading, accessible names on visible native controls and document width at 375 × 812 CSS pixels.
- **Sign in and Register** repeat those checks after keyboard navigation. Tab must reach each labeled field and the submit button in sequence, with an on-screen focus indicator. The check accepts an outline or box shadow. It also checks email and password input types.
- **Offline search retry** types Pune and presses Enter. Playwright disconnects only the first matching search request. The page must announce a nonempty alert and expose a keyboard-accessible Retry or Try again button. Enter must repeat the same query successfully, clear the alert and preserve the search field and results heading. A reload instruction alone fails this gate.

All four cases passed after adding retry with preserved filters.

This is targeted Chromium coverage. It does not establish WCAG conformance or test a fully offline cold start. Manually verify contrast, focus visibility against actual backgrounds, screen reader announcements, zoom and touch navigation on real devices.
