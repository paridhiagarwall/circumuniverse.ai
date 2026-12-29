# Master product requirements

## Goal

Help factories compare offers from verified suppliers, and help suppliers turn demand into orders. The first test market is corrugated packaging in Pune. [Market evidence](../strategy/PRODUCT_STRATEGY.md) supports a pilot. It does not prove that suppliers will pay. No customer interview has taken place.

## Status words

**Verified** means an automated test passes on a private local copy. It does not mean a person used it, or that it works on hosted services. **Partial** names what is missing. The live list with evidence is [the requirement matrix](../audit/REQUIREMENTS_TRACEABILITY_MATRIX.csv).

## Modules

|Module|What it does|Status|Main proof|Detail|
|---|---|---|---|---|
|A Marketplace|Search, filters, supplier pages, sponsored label|Verified|`flow.js`, `catalog-scenario.js`|[A](prds/A_PUBLIC_MARKETPLACE.md)|
|B Accounts and companies|Registration, sessions, MFA, row rules for each company|Verified|`isolation.sql`, `auth-db-check.sql`, `mfa-journey.mjs`|[B](prds/B_AUTHENTICATION_AND_MULTI-TENANCY.md)|
|C Business verification|Evidence, review, reasons, resubmission|Verified|`journey.mjs`, `flow.js`|[C](prds/C_BUSINESS_VERIFICATION.md)|
|D Storefront|Public supplier page|Verified|`journey.mjs`|[D](prds/D_SUPPLIER_STOREFRONT.md)|
|E Catalog|SKU, attributes, price tiers, variants, import, archive|Verified|`catalog-scenario.js`|[E](prds/E_PHYSICAL_CATALOG.md)|
|F Software listings|Billing unit, demo requests|Verified|`journey.mjs`, `catalog-scenario.js`|[F](prds/F_SOFTWARE_AND_SAAS.md)|
|G Buyer portal|Inquiries, saved suppliers and products, comparison|Verified|`catalog-journey.mjs`|[G](prds/G_BUYER_PORTAL.md)|
|H CRM|Contacts, deals, tasks, import and export|Verified|`crm-scenario.js`|[H](prds/H_LEAD_MANAGEMENT.md)|
|I and J Procurement|Requests, quotations, revisions, orders|Verified|`flow.js`, `procurement-scenario.js`, `procurement-journey.mjs`|[I](prds/I_RFQ_AND_QUOTES.md), [J](prds/J_ORDERS.md)|
|K Subscriptions|Trial, monthly and annual terms, proration, grace, seats, grants|Verified in the simulator and with offline provider fixtures|`subscriptions-scenario.js`, `provider-drill.sh`|[K](prds/K_SUBSCRIPTIONS.md)|
|L and M Advertising|Requests, proposals, creatives, money records, results|Verified as manual work. No outside account is connected|`advertising-scenario.js`|[L](prds/L_MANAGED_ADVERTISING.md)|
|N Communications|Notifications and messages|Verified|`inbox-scenario.js`, `procurement-journey.mjs`|[N](prds/N_COMMUNICATIONS.md)|
|O Analytics|Company dashboard and staff analytics|Verified|`engage-scenario.js`|[Metrics](../analytics/METRIC_DEFINITIONS.md)|
|P AI assistance|Not built|Deferred|None|[AI readiness](../architecture/AI_READINESS.md)|
|Q Super Admin|Staff, approvals, support, flags|Verified|`console-scenario.js`|[PRD](SUPER_ADMIN_PRD.md)|
|R Trust and security|Row rules, audit, limits|Verified. Another agent reviewed it. No person has|`isolation.sql`, `security-scenario.js`|[Security](../architecture/SECURITY_ARCHITECTURE.md)|
|S Integrations|Mail worker, payment worker, job endpoint|Verified offline|`provider-drill.sh`, `hosted-drill.sh`|[Payments](../integrations/RAZORPAY_SHARED_ACCOUNT_STRATEGY.md)|
|T Engagement|Events, segments, journeys, onboarding|Verified|`engage-scenario.js`|[PRD](ENGAGEMENT_PLATFORM_PRD.md)|

The older module files in `prds/` hold the first targets. Where they differ from this table, this table and the tests are right.

## Rules for every module

- A buyer controls its requests. A supplier controls its offers. Nobody else can read them.
- The server checks the person, the company, the record and the allowed step. SQL checks them again.
- A change to money, plan, access or advertising spend needs an explicit confirmation and leaves an audit record.
- Paid placement is labeled and never changes a quotation ranking.
- The platform does not hold or move money between a buyer and a supplier.
- Each screen works at 320 px, with a keyboard, in light and dark.

## Not in this release

Live payments, outside advertising accounts, email or WhatsApp campaigns, settlement between companies, tax invoices, more countries, native mobile apps.
