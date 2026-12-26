# TECH STACK

Keep the existing React and Vite build, Express 5, Helmet, bcryptjs, node-postgres and PostgreSQL. Direct parameterized queries simplify review of tenant predicates and locking. Explicit SQL migration replaces implicit ORM synchronization in this service. Vitest remains with the legacy app. Growth uses Node test and Playwright Chromium.

The isolated runtime allows a new product and data model while preserving old functionality. Costs include two sets of lifecycle scripts and duplicated authentication. Add schema-derived client types, domain modules and incremental migrations before growing the router. Do not point either runtime at the other's database.
