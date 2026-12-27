# Website performance

Lighthouse 13.9.1 against the local server, 27 December 2026. Lab results on one Mac, not field data.

|Page|Performance|Accessibility|LCP|CLS|Blocking time|
|---|---|---|---|---|---|
|Home, desktop|100|100|0.3 s|0.001|0 ms|
|Pricing, mobile|97 and 100|100|0.9 s|0.002|180 and 0 ms|
|Advertising, mobile|100|100|0.9 s|0.022|0 ms|
|Home, mobile|Varies|100|1.1 s|0.001|1, 51, 205 and 1298 ms|

The desktop, pricing and advertising rows were measured before the last scene changes.

**Home on mobile is not settled.** Four final runs gave the blocking times above. The cost is compiling the 3D shaders on a first visit. Before the final changes, scores between 62 and 99 were seen. Simpler materials, background compilation and no 3D without a graphics processor lowered it. Measure on real phones before claiming the 90 target.

**Interaction.** Slowest of 20 events was 72 ms with a 4x slower processor. This is a lab stand-in for INP.

**SEO score is 63** because `noindex` is deliberate until a public address is set.

**Failed runs.** Several Lighthouse runs did not finish. The one inspected log showed Chrome crashing on its own start page, before our page loaded.

**Size, compressed.** Site code 11 kB, React 69 kB, 3D scene about 137 kB (loaded later), two main fonts 96 kB.
