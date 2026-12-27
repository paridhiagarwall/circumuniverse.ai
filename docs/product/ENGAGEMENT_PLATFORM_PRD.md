# Engagement platform

## Problem

A supplier who never publishes a listing gets no value and does not renew. Staff cannot see that in time. Outside engagement tools cost money each month and need customer data to leave the platform. [The build-versus-buy analysis](../strategy/BUILD_VS_BUY_ANALYSIS.md) compares them.

## Users

|Person|Goal|
|---|---|
|Customer success|See which customers need help, and why|
|Growth manager|Guide a group of customers without a developer|
|Supplier or buyer|Get useful guidance, and switch it off|

## Requirements

|ID|Requirement|Status|Proof in `engage-scenario.js`|
|---|---|---|---|
|EN-01|Trusted events come from committed records and count once|Verified locally|Trusted events, plan changes|
|EN-02|Browser events use a fixed list and cannot use a trusted name|Verified locally|Client events|
|EN-03|Segments use checked rules, never SQL text|Verified locally|Operators, groups, injection attempts|
|EN-04|A visual builder draws journeys with triggers, waits, conditions, messages, follow-ups and exits|Verified locally|Validation. Pages checked at 320 and 1440 px|
|EN-05|A published version never changes. Pause holds runs and resume continues them|Verified locally|Pause and versions|
|EN-06|Two workers never send a message twice. Errors retry, then fail without a partial message|Verified locally|Two workers, retry|
|EN-07|Daily cap, quiet hours and the customer's preference apply to each message|Verified locally|Exit rule and caps|
|EN-08|Health score shows its reasons|Verified locally|Facts and health|
|EN-09|Analytics show measured values only|Verified locally|Analytics|
|EN-10|The workspace shows onboarding steps and sends page events|See CU-UI-002 in [the task list](../agent-team/TASK_DEPENDENCIES.md)||

How it works: [architecture](../architecture/ENGAGEMENT_ARCHITECTURE.md), [events](../architecture/EVENT_ENGINE.md), [journeys](../architecture/JOURNEY_ENGINE.md), [dictionary](../analytics/EVENT_DICTIONARY.md).

## Out of scope

Email, WhatsApp, SMS and push. Each needs consent, a sender identity and money. Their channel rows exist and are off. There is no experiment tool, no predictive score and no AI.

## Limits

- All ten templates are drafts. Nothing is sent until someone with `engage.publish` publishes one.
- Facts are calculated live. This is fine up to about 10,000 organizations.
- Nobody has measured whether guidance changes behavior. That needs a pilot with real customers.

## Open decisions for the owner

Which template to publish first, the message cap for each day, and who may publish.
