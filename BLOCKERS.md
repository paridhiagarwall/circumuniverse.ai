# Release gates still open

This build is restricted to development/test. Public credentials, live payments, advertising spend and deployment are prohibited without approval.

- No customer interviews, observed willingness to pay or commercial validation. Pilot geography and prices are hypotheses.
- Manual verification toggles eligibility. No KYB evidence upload, identity verification, recovery, MFA, granular team invitations, database RLS or formal compliance signoff. Seed users share one random local secret. Cross-tenant mutation tests cover selected workflows only.
- Billing outcomes are controlled simulations. No independent provider confirmation, renewals, refunds, dunning, proration or webhook processing. Campaign spend is manual. No provider, impression proof, conversion attribution or real ROAS.
- Backend advisories remain at moderate severity. No exhaustive security review, secret scan result, coverage gate, WCAG audit, resilience validation, Docker execution, restore drill or CI result. Last-writer-wins storefront updates and unpaginated private arrays are known limitations.
- Production requires separate storage and secrets, restricted privileges, monitoring, regulatory review, penetration testing under an approved scope, an operational rollback plan and explicit authorization. No live credentials are needed to continue locally.
