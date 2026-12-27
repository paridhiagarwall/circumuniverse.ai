# Bounded private feeds

Private state arrays retain their existing names. Invitations, own listings, leads,
requests, quotes, orders, campaigns, payments, organizations and audit events now
return at most 25 rows, fetching one extra row to determine continuation.
Public discovery retains its existing pagination and response fields.

Each authorized feed adds `feeds[name] = {more,next,partial:true,limit:25}`.
Pass `next` as `<name>Cursor` in the next state request. IDs descend except quotes,
which retain ascending price order with ID as a stable tie breaker. Cursors are
validated opaque base64url JSON values, not authorization credentials; existing
organization/role predicates apply on every page. Invalid cursors restart the feed.
Optional `quotesRequest` restricts quotes to a request within the existing scope.
`requests[].has_quote` prevents a paginated quote array from offering a duplicate
supplier submission.

The UI provides First/Next controls for each applicable feed. Request cards can
select their own quote feed. Listing choices in campaign creation follow the
current own-listings page. Counts, qualified counts, order values and membership
listing usage explicitly describe the current page; they are not account totals.
Campaign attribution counters retain their existing server-provided meaning.
Pagination is live, not a snapshot: concurrent edits can move rows between pages.

## Local verification

- `node --test backend/growth/feed-check.js`: 2/2 passed. Mocked row adapter checks
  bounds, lookahead, continuation parameters, quote tie ordering, request filtering,
  malformed cursors, terminal pages and role-gated arrays without database writes.
- Targeted oxlint: no errors; five existing React refresh/effect warnings remain.
- Existing API tests were not edited. Full database/API/browser integration is
  delegated to the integration owner; mocked checks do not establish SQL execution
  or cross-organization isolation against PostgreSQL.

Integration smoke: create more than 25 entries per relevant feed in isolated
synthetic storage, traverse First/Next, check equal-price quote boundaries and
request-specific acceptance, then repeat under owner, sales, buyer, ads and admin
accounts. Confirm unrelated private rows stay inaccessible with copied cursors.

Integrated checks passed with PostgreSQL: 60 new RFQs were traversed without duplicate IDs, copied cursors stayed within the second buyer's organization, invalid oversized cursors restarted safely, and the trading/browser flow remained functional. The final PR runs retain the hosted evidence.
