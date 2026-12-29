# Vercel test report

A preview with synthetic data runs at `https://circumuniverse-growth-preview.vercel.app` since 29 December 2026. Only members of the Vercel team can open it. The account is on the Hobby plan, which does not allow commercial use.

|Check on Vercel|Result|
|---|---|
|Visitor without a Vercel sign-in|Sent to the Vercel sign-in page|
|`/`, `/pricing/`, `/app/`|200, with the security headers and `noindex`|
|`/health`|200|
|Marketplace and product search|200 with data from Supabase, 101 to 309 ms from one browser|
|`/jobs/run` without the secret|404|
|`/webhooks/razorpay`|503. Payments are off in the preview|
|`/v1/login` with empty fields|400|
|Secrets in the build output|None of the stored values were found. The function folder contains source maps, which are not served as pages|

**Not run on Vercel:** sign-in and cookies, an inquiry between two businesses, the job with its secret, a foreign origin, a signed webhook, cold start and upload limits. Sign-up cannot finish, because no email account is connected.

Two faults appeared during the work:

- The API stopped at start, because Vercel turned the modules into CommonJS. `growth/package.json` now declares the module type. The local drill did not find this, because it does not run Vercel's build.
- The first deployment got the production target, although the command asked for a preview. Its API did not start, and it was behind the same sign-in. It was removed on 29 December 2026 with the owner's approval.

The table below is the earlier local drill. `growth/hosted-drill.sh` runs the function entry as two processes with production settings on this computer. It does not run Vercel's build, router, network or limits.

|Check|Local result|Proof|Still needed on Vercel|
|---|---|---|---|
|Build and output folder|Passed|`verify.sh`, step `build`|Build on Vercel|
|API through the function entry|Passed|`hosted-scenario.js`|Repeat|
|Direct address, refresh and deep links|Passed on the local server|`site-journey.mjs`, `journey.mjs`|Check the rewrites in `growth/vercel.json`|
|Secure cookies|Passed for the hosted settings|`runtime-check.js`, `hosted-scenario.js`|Check in a browser over HTTPS|
|Unknown host or foreign origin|Refused|`hosted-scenario.js`|Repeat|
|Security headers|Passed on the local server. The test compares the pages and the API with `vercel.json`|`security-scenario.js`|Read them on the real address|
|Raw webhook body|Passed on the local server|`provider-http.js`|Send one test event|
|Job address|Refused without the secret, safe when calls overlap|`hosted-scenario.js`|Call it from the scheduler|
|Shared rate limits|Passed over two processes|`hosted-scenario.js`|Repeat|
|Same request sent twice|One record|`hosted-scenario.js`|Repeat|
|Cold start, time limit, upload limit|Not measured|None|Measure. Vercel refuses request bodies above 4.5 MB. Growth's largest upload is far below that|
