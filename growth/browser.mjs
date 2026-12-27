// The browser for the journey tests. Set BROWSER=firefox or BROWSER=webkit for another engine.
// BROWSER_PATH names an installed build when Playwright's own build is missing. Nothing is downloaded.
import * as engines from "@playwright/test";
export const engine = process.env.BROWSER || "chromium";
if (!["chromium", "firefox", "webkit"].includes(engine)) throw Error("BROWSER is chromium, firefox or webkit");
export const launch = () => engines[engine].launch(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {});
