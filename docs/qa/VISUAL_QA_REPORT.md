# Website visual QA

Three passes on 27 December 2026, from Playwright screenshots in Chromium.

|Pass|Found|Fixed|
|---|---|---|
|1|Headline covered the globe. Phone stacks were cut off. "Get started" wrapped.|Narrower letters, scene scaled to width, no wrapping|
|2|Navigation overflowed at 320 and 1100 px. Tablet globe was clipped. Large gap under page titles.|New breakpoints, scene position from scale, less padding|
|3|Checked after simpler carton materials|None needed|

Reviewed: home story in light and dark, reduced motion, 320 to 2560 px. Solutions, pricing and advertising were viewed at 1440 px in one theme each. About, questions and privacy pages were checked by the automated tests only, not by eye.

Screens: [desktop](screens/site-desktop-light.jpg), [dark](screens/site-desktop-dark-quotes.jpg), [reduced motion](screens/site-desktop-reduced-motion.jpg), [phone](screens/site-phone-light.jpg), [tablet](screens/site-tablet-dark.jpg), [ultrawide](screens/site-ultrawide.jpg).
