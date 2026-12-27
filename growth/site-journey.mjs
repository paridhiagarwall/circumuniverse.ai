// Public website checks. Set GROWTH_BROWSERS=chromium,firefox,webkit for every engine.
import * as engines from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pages } from "./site/content.js";
const { expect } = engines;
const url = process.env.GROWTH_URL || "http://127.0.0.1:4317";
const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

async function visit(context, path, problems) {
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(path + " " + e.message));
  page.on("console", (m) => m.type() === "error" && problems.push(path + " " + m.text()));
  await page.goto(url + path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  return page;
}
async function run(name) {
  const args = name === "chromium" ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [];
  const browser = await engines[name].launch({ args });
  const problems = [], links = new Set();
  try {
    // Every page, both themes, three widths: accessible, no sideways scroll, nothing blocked.
    await Promise.all(["light", "dark"].map(async (colorScheme) => {
      const context = await browser.newContext({ colorScheme, reducedMotion: "reduce", bypassCSP: true });
      for (const { path } of pages) {
        const page = await visit(context, path, problems);
        await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
        for (const width of [320, 768, 1230, 1440]) {
          await page.setViewportSize({ width, height: 800 });
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
          if (width !== 320 && width !== 1440) continue;
          await page.evaluate(axe);
          const found = await page.evaluate(() =>
            window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] })
              .then((r) => r.violations.map((v) => v.id + " " + v.nodes.map((n) => n.target).join(" | "))));
          expect(found, `${path} ${colorScheme} ${width}`).toEqual([]);
        }
        for (const href of await page.locator("a[href]").evaluateAll((all) => all.map((a) => a.getAttribute("href")))) links.add(new URL(href, url + path).href);
        await page.close();
      }
      await context.close();
    }));
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    // Test machines may lack a graphics processor. Allow software rendering here only.
    await context.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, options) {
        return real.call(this, kind, { ...options, failIfMajorPerformanceCaveat: false });
      };
    });
    const page = await visit(context, "/", problems);
    for (const link of links) {
      expect(new URL(link).origin, link).toBe(url);
      const res = await context.request.get(link);
      expect(res.ok(), link).toBe(true);
      const { hash } = new URL(link);
      if (hash && !hash.startsWith("#/")) expect(await res.text(), link).toContain(`id="${hash.slice(1)}"`);
    }
    // The scene loads, native scroll reaches the demo, and motion can be paused.
    await expect(page.locator(".stage.ready")).toHaveCount(1, { timeout: 15000 });
    await page.getByRole("button", { name: "Pause motion" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-motion", "still");
    await page.reload();
    await expect(page.getByRole("button", { name: "Play motion" })).toBeVisible();
    await page.getByRole("button", { name: "Dark theme" }).click();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    // Freight changes the cheapest supplier.
    const first = page.locator(".quotes li").first();
    await expect(first).toContainText("Supplier B");
    await page.getByRole("slider").fill("5000");
    await expect(first).toContainText("Supplier A");
    await page.getByRole("button", { name: "Accept sample quotation from Supplier A" }).click();
    await expect(page.locator(".demo-result")).toContainText("Nothing was sent");
    await page.getByLabel("What you sell").fill("Moulded tray");
    await expect(page.getByRole("heading", { name: "Moulded tray" })).toBeVisible();
    await page.getByRole("button", { name: "Move to contacted" }).click();
    await expect(page.getByText("You reply in the same conversation.")).toBeVisible();
    await page.goto(url + "/solutions/");
    await page.getByRole("radio", { name: "Procurement teams" }).check();
    await expect(page.getByRole("heading", { name: "Compare totals, then keep the record." })).toBeVisible();
    await page.goto(url + "/advertising/");
    await page.getByLabel("What one inquiry costs you (₹)").fill("0");
    await expect(page.getByText("No orders yet")).toBeVisible();
    await page.goto(url + "/#/register");
    await page.waitForURL(url + "/app/#/register");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await context.close();
    // Phone menu by keyboard. WebGL is unavailable here, so the still picture must remain.
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await phone.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        return kind.startsWith("webgl") ? null : real.call(this, kind, ...rest);
      };
    });
    const small = await visit(phone, "/", []);
    const menu = small.getByRole("button", { name: "Menu", exact: true });
    await menu.focus();
    await small.keyboard.press("Enter");
    await expect(small.getByRole("navigation", { name: "Menu" }).getByRole("link", { name: "Pricing" })).toBeVisible();
    await small.keyboard.press("Escape");
    await expect(small.locator("#menu")).toBeHidden();
    await expect(menu).toBeFocused();
    await small.waitForTimeout(1500);
    await expect(small.locator(".stage-still")).toBeVisible();
    await expect(small.locator(".stage.ready")).toHaveCount(0);
    // The 3D code loads on a phone only after the visitor starts to scroll.
    const reader = await phone.newPage();
    const loaded = [];
    reader.on("request", (request) => /\/scene-/.test(request.url()) && loaded.push(request.url()));
    await reader.goto(small.url());
    await reader.waitForTimeout(1200);
    expect(loaded).toEqual([]);
    await reader.evaluate(() => scrollBy(0, 400));
    await expect.poll(() => loaded.length).toBe(1);
    await phone.close();
    expect(problems).toEqual([]);
    console.log(name, "website checks passed,", links.size, "links");
  } finally {
    await browser.close();
  }
}
await Promise.all((process.env.GROWTH_BROWSERS || "chromium").split(",").map(run));
