# AI readiness

No AI feature is active. No API key, model download or paid service was added. This page records where AI could help later and what it must never decide.

## What the product uses now

|Need|Current method|Why it is enough|
|---|---|---|
|Supplier matching|Fixed rules on category, words, quantity, city and rating|Each result shows its reasons. The same input gives the same output|
|Search|PostgreSQL text match and filters|About 42 ms at 10,000 listings on this computer|
|Health and segments|Rules with visible thresholds|Staff can explain each score|
|Listing quality|Required fields and database checks|Errors name the field|

## Possible uses, in order of value

|Use|Input|Person who confirms|Start when|
|---|---|---|---|
|Suggest a category and specification names|Title and description of the seller's own listing|Supplier, before saving|100 real listings exist to measure the suggestions|
|Improve a product description|The seller's own text|Supplier, before saving|Suppliers ask for it in interviews|
|Summarize a long inquiry thread|One thread that the reader can already open|Reader|Threads are long enough to need it|
|Summarize quotations|Terms text only. Amounts always come from the database|Buyer|Buyers compare more than three quotations|

`pgvector` is not needed yet. Text search has not failed on real queries, because there are none.

## Rules for a first feature

- One adapter with one method: input text in, suggestion text out. The feature works without it.
- A feature flag, off by default. The flags in the admin console support this.
- Send only the text that the feature needs. Never send contact data, prices of other companies or files.
- A suggestion changes nothing until a person saves it. The normal checks run again on save.
- Record the feature, model name, duration and outcome. Do not record the text.
- Set a daily limit for each organization before the first call.

AI must never decide payment status, amounts, plan rights, permissions, advertising spend or sanctions. Those stay in SQL rules with tests.

## Models

A local model through Ollama costs nothing in fees and is fine for an experiment on a developer computer. Check the license of each model before use, because some forbid commercial use. A Vercel function cannot host such a model: it has no lasting process and too little memory. A hosted model costs money per call, so it needs owner approval.
