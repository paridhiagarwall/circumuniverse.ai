# DATABASE DESIGN

[001.sql](../../backend/growth/001.sql) is the bootstrap for a new database. Use future numbered migrations to upgrade persisted installations. Reapplying CREATE IF NOT EXISTS cannot repair drift. The catalog view ranks visible listings by oldest ID per organization and caps exposure at 2, 20 or 100. Upgrades restore eligible listings. Suppression hides a listing without losing orders.

Prices, campaign budgets and totals are whole INR integers. Per-unit precision below one rupee is unsupported. Times are timestamptz. The buyer compares delivered totals for the same request quantity. FK pairs enforce campaign listing ownership and quote/request consistency. Unique order request prevents double acceptance. Request and campaign writes lock affected rows. Revisions guard billing. Simultaneous storefront saves remain last-writer-wins.

Scoped indexes cover buyer requests, seller quotes, lead listing, campaign org and audit history. No personal data retention jobs yet. Use synthetic data only.
