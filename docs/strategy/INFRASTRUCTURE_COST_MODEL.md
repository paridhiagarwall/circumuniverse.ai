# Infrastructure cost model

Published prices on 27 December 2026, before tax. Exchange rates and usage charges are not included.

|Stage|Hosting|Database|Monthly total|Allowed use|
|---|---|---|---|---|
|Local pilot|This computer|Local PostgreSQL|₹0|Synthetic data|
|Hosted preview|Vercel Hobby|Supabase Free|₹0|Non-commercial test only|
|Smallest commercial setup|Vercel Pro, $20 for one member|Supabase Free|$20|Commercial. No database backup, and the project pauses after about a week without activity|
|Recommended launch|Vercel Pro, $20|Supabase Pro, from $25|From $45|Commercial, with daily backups|

## Free limits that matter

|Service|Limit|Effect on Growth|
|---|---|---|
|Vercel Hobby|Scheduled jobs run once a day|Journeys and mail need Supabase Cron or another caller each minute|
|Vercel functions|300 seconds and a 4.5 MB request body|Images are compressed in the browser to stay under 420 KB|
|Supabase Free|500 MB database, 1 GB files, 5 GB egress|Enough for a pilot. Images in the database would fill it first, so they move to Storage|
|Supabase Free|No backups|Take a manual backup before each change|

## Payment cost

Razorpay publishes 2% for domestic payments, plus 0.9% for card subscriptions, plus 18% GST on the fee. For a ₹1,499 card subscription the fee is about ₹43.47 and the GST about ₹7.82, so about ₹1,448 remains. Confirm the rates in the existing account, because it may have its own terms.

At ₹1,499, three paying suppliers cover the recommended launch setup at an assumed ₹90 for a dollar. Support time and customer acquisition are not in this number. See [unit economics](UNIT_ECONOMICS.md).

## Sources

[Vercel Hobby](https://vercel.com/docs/plans/hobby), [Vercel pricing](https://vercel.com/pricing), [function limits](https://vercel.com/docs/functions/limitations), [cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing), [Supabase pricing](https://supabase.com/pricing), [Supabase pausing](https://supabase.com/docs/guides/platform/free-project-pausing), [Razorpay pricing](https://razorpay.com/pricing/).
