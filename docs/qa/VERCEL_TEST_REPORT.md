# Vercel test report

**No Growth deployment exists, so there is no preview address.** The account is on the Hobby plan, which does not allow commercial use, and no Growth project was created. `growth/hosted-drill.sh` runs the same function entry as two processes with production settings on this computer. It does not run Vercel's router, network or limits.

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

Before a preview: owner approval, a target database, and the settings in [the environment page](../deployment/ENVIRONMENT_CONFIGURATION.md).
