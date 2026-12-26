# BRD

## Decision requested

Fund a bounded sandbox for Indian industrial SMEs. A factory might receive one box price excluding freight and a second including delivery. The buyer cannot rank these safely and the seller cannot tell whether silence means rejection. [Research](../research/MARKET_RESEARCH.md) proposes Pune as a recruitment test. Private demand and conversion remain unknown.

Buyers specify and compare, suppliers verify and respond, sales reps record fit, finance controls capacity, ad staff prepare simulations and independent reviewers handle disputes. Product owns scope and pilot outcomes. Security can halt release. Operations owns manual queues.

## Requirements and acceptance

- BR-001 · Enable the buyer to find local stockists. Return only live listings from verified active stores. → PR-001, TC-001-1 through 7 (MVP).
- BR-002 · Enable the organization owner to register and select a workspace. Derive scope from active membership and revoke on logout. → PR-002, TC-002-1 through 7 (MVP).
- BR-003 · Enable the supplier owner to submit company evidence. Reject duplicate IDs and non-PDF or mismatched content before review. → PR-003, TC-003-1 through 7 (MVP).
- BR-004 · Enable the verified supplier to publish my company profile. Require verification and globally unique normalized slug. → PR-004, TC-004-1 through 7 (MVP).
- BR-005 · Enable the store owner to publish a bearing SKU. Require positive integer MOQ, nonnegative INR price and available shared quota. → PR-005, TC-005-1 through 7 (MVP).
- BR-006 · Enable the software vendor to offer a demo. Require live SaaS listing and deduplicate requests per buyer and listing per day. → PR-006, TC-006-1 through 7 (MVP).
- BR-007 · Enable the procurement buyer to send a specification. Route only to listing owner and block self-inquiry. → PR-007, TC-007-1 through 7 (MVP).
- BR-008 · Enable the supplier rep to qualify an inquiry. Merge normalized contacts within organization while preserving distinct needs. → PR-008, TC-008-1 through 7 (MVP).
- BR-009 · Enable the buyer to compare supplier offers. Only author accepts one current unexpired INR quote atomically, suppliers see own bids only. → PR-009, TC-009-1 through 7 (MVP).
- BR-010 · Enable the buyer to issue a purchase order. One order per accepted quote, no settlement. → PR-010, TC-010-1 through 7 (V1).
- BR-011 · Enable the billing owner to change listing capacity. Only trusted confirmation changes capacity, ignore duplicate or older callbacks. → PR-011, TC-011-1 through 7 (MVP).
- BR-012 · Enable the campaign manager to prepare a proposal. No self-approval or external spend, changes invalidate approval. → PR-012, TC-012-1 through 7 (MVP).
- BR-013 · Enable the campaign owner to review simulated performance. Label simulated data and reject clicks above impressions or spend above cap. → PR-013, TC-013-1 through 7 (MVP).
- BR-014 · Enable the member to see updates in my inbox. Only recipient sees notice and target permissions are rechecked. → PR-014, TC-014-1 through 7 (V1).
- BR-015 · Enable the business owner to measure qualified demand. Deduplicate by source and exclude test activity in live view. → PR-015, TC-015-1 through 7 (MVP).
- BR-016 · Enable the supplier rep to review suggested replies. No autonomous sends or private cross-company context. → PR-016, TC-016-1 through 7 (V2).
- BR-017 · Enable the platform reviewer to moderate suppliers. Require privileged role and reason, subscription view read-only. → PR-017, TC-017-1 through 7 (MVP).
- BR-018 · Enable the security reviewer to detect forbidden access. Check membership and object rights on every read and write, conceal foreign existence. → PR-018, TC-018-1 through 7 (MVP).
- BR-019 · Enable the integration owner to retry delivery safely. Allowlisted targets only, back off on 429 and stop on revoked grant. → PR-019, TC-019-1 through 7 (V1).

Each row inherits the [seven checks](ACCEPTANCE_CRITERIA.md) and [trace matrix](REQUIREMENTS_TRACEABILITY_MATRIX.csv). MVP excludes deferred rows and all external spend, collection and fulfillment. Use the [journey gates](MVP_SCOPE.md) for business sign-off.

## Economics and constraints

Free buyers and supplier plans at INR 0/1,499/3,999 monthly. [Scenario model](../strategy/UNIT_ECONOMICS.md) estimates base MRR of INR 299,850 at 150 paid firms. Illustrative build envelope of 20 person-weeks × INR 40,000 = INR 800,000, separate from operations. Base operating surplus is negative after replacement acquisition. Do not approve expansion on MRR alone.

Without the pilot, missed quote outcomes remain unmeasured. Sparse inventory, fake profiles and disclosure risk justify coverage checks, manual verification and isolation tests. Require disposable infrastructure, reviewer availability and consented fixtures. Before live use, counsel and finance review applicable privacy, retention, tax invoices, ad disclosures, payment and cancellation terms. Require [field gates](../research/CUSTOMER_DISCOVERY_PLAN.md) before commercial rollout.
