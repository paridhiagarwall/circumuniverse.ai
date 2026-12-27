# Website regression report

|Check|Result|
|---|---|
|Unit checks, including calculator and page data|Pass|
|Lint|Pass, existing warnings|
|Database policies, including website totals|Pass|
|API flow, workspace accessibility, business journey, MFA journey|Pass|
|Restore, authentication upgrade and provider drills|Pass|
|Website journey in Chromium, Firefox and WebKit|Pass|
|Legacy root build|Pass|
|Container job, legacy backend tests|Not run|

The full native suite ran before the last changes to the 3D scene and website test. After those changes, the website journey and lint were run again.

Firefox and WebKit ran with Playwright 1.66.1, because the browsers for the pinned 1.63.0 are not installed. CI runs Chromium only.

**Defect found.** Safari's engine loaded no scripts or styles from the local HTTP server. The security header told it to upgrade every request to HTTPS. This also affected the workspace before this phase. The upgrade rule is now sent only with TLS.

**Changed address.** The workspace moved from `/` to `/app/`. Old hash links redirect.
