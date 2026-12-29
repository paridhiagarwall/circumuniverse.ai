# Conversion strategy

The page has one main action (register) and one lower-commitment action (open the marketplace). Both appear at the top and the end.

**Events.** `landing_page_viewed`, `hero_cta_clicked`, `marketplace_cta_clicked`, `product_demo_started`, `product_demo_completed`, `solution_selected`, `pricing_viewed`, `pricing_plan_selected`, `roi_calculator_used`, `advertising_cta_clicked`, `signup_started`. The Audit page adds `signup_completed` and `subscription_started` from business records.

**Storage.** One row per day, page and event with a total. No visitor, session, address, device or cookie is stored. See `backend/growth/021.sql`.

**Limits.** Totals count actions, not people. They cannot show a visitor path or a true conversion rate. The endpoint is public and rate limited, so totals can be inflated by automation. The hero registration click is `hero_cta_clicked`, not `signup_started`.
