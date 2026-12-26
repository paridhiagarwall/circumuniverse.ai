# API ARCHITECTURE

See [OpenAPI](../api/openapi.json) and [usage](../api/README.md). JSON, fixed workspace header on writes, HTTP-only cookie. One read model plus action-specific POST routes. Discovery supports q, category, store and zero-based page. Server sorts sponsor eligibility first and then newest. Quotes sort by total independently.

Unknown methods and malformed fields fail validation. Missing identity gives 401 on commands, policy denial 403, conflicting transitions 409, oversized bodies 413 and throttling 429. No automatic retries of non-idempotent commands. Add cursor-based private feeds, request IDs and stable typed error codes before partner integration.
