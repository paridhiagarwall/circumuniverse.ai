# Account security UX

Implemented in `growth/main.jsx`; isolated browser journey in `growth/mfa-journey.mjs`.

Account security is available to every signed-in member, including pending organizations without confirmation or business approval. Status comes from POST `/v1/mfa_status` with `{}`. Required roles cannot disable MFA; optional disable controls require owner, buyer or sales membership and `required: false`. Backend authorization remains authoritative.

Setup requests the current password and optional existing authenticator/recovery proof. The returned secret and URI are displayed as text, never links, and kept only in React memory. Setup warns of the ten-minute expiry. Enabling requires the current password and a code from the new authenticator. Dedicated inline handlers avoid generic form resets and marketplace refreshes that would discard the returned recovery codes after session revocation. Successful enrollment invalidates outstanding marketplace loads, retains codes on screen, and asks the member to save them securely. Explicit Done clears account state and opens sign-in. Navigation and sign-out clear setup material and codes; late security responses cannot restore them. Reload also discards them.

Login accepts an optional recovery code as an alternative to an authenticator code. Optional disable accepts current password plus authenticator or recovery proof, then opens sign-in after session revocation. Failed submissions preserve setup material for correction. A connection failure advises checking enrollment status because a successful response may have been lost; codes cannot be reconstructed by the client.

## Verification

- Growth production build passed, output directed to `/tmp/growth-mfa-build` to avoid changing project build artifacts. Existing lucide module-directive warnings remain.
- Targeted lint completed without errors; existing component/export and initial-load effect warnings remain.
- Browser journey syntax check passed.
- End-to-end execution remains unverified: no service responded at default `http://127.0.0.1:4317` during this task and `GROWTH_URL` was unset. No seeded administrators were changed.

Run against an isolated synthetic service with the updated MFA backend and `code` / `decodeSecret` exports from `backend/growth/totp.js`:

```sh
GROWTH_URL=http://127.0.0.1:4317 DEMO_PASSWORD='<synthetic password, at least 12 characters>' node growth/mfa-journey.mjs
```

The journey uses random unique addresses in independent browser contexts, no email confirmation or manual approval. It checks enrollment, recovery-code visibility after revoked-session status returns 401, absence of secrets/codes in localStorage, explicit dismissal, recovery login, reuse rejection, another unused recovery login, optional disable, password-only login afterward, and independent second-account setup/navigation clearing. It never prints secrets or saves screenshots/traces containing recovery material. It requires at least three issued recovery codes.

Still requires live integration verification and manual checks for required-role controls, expired pending setup, incorrect current password/new OTP, lost responses, keyboard/screen-reader use and mobile layout. This record does not establish production readiness.

Integrated Chromium execution passed with two unique accounts. The enrollment code display survived session revocation; recovery-code login succeeded once and reuse was rejected; disable and independent setup/navigation clearing passed. A stale-page refresh after acknowledging codes was corrected before the passing run.
