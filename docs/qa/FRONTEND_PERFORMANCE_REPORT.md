# Website performance

Lighthouse 13.9.1 against the local server, 27 December 2026. Lab results on one Mac, not field data.

|Page|Performance|Accessibility|LCP|CLS|Blocking time|
|---|---|---|---|---|---|
|Home, desktop|100|100|0.3 s|0.001|0 ms|
|Pricing, mobile|97 and 100|100|0.9 s|0.002|180 and 0 ms|
|Advertising, mobile|100|100|0.9 s|0.022|0 ms|
|Home, mobile|96, 100, 100, 100, 100|100|1.1 s|0.001|210, 0, 0, 0 and 0 ms|

The desktop, pricing and advertising rows were measured before the last scene changes.

**Home on mobile.** On a phone, the 3D scene now loads when the visitor starts to scroll or touch. Before that, the still picture shows and no 3D code is downloaded. Phones also draw without shadows and antialiasing. Devices with two processor cores or 2 GB of memory, and visitors who save data, keep the picture. The five runs in the table were made while other tests used the same computer. Earlier runs, with the scene in the first load, had blocking times from 1 to 1298 ms.

Lighthouse does not scroll, so it does not measure the work that starts with the first scroll. That cost remains, and it needs a check on real phones.

**Interaction.** Slowest of 20 events was 72 ms with a 4x slower processor. This is a lab stand-in for INP.

**SEO score is 63** because `noindex` is deliberate until a public address is set.

**Failed runs.** Several Lighthouse runs did not finish. The one inspected log showed Chrome crashing on its own start page, before our page loaded.

**Size, compressed.** Site code 11 kB, React 69 kB, 3D scene about 137 kB (loaded later), two main fonts 96 kB.
