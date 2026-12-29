// Browser check of suspension, hidden products, authenticator reset, export and closure. Run through growth/stack.sh.
import { expect } from "@playwright/test";
import { launch } from "./browser.mjs";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { actor, admin as database, one, randomUUID } from "../backend/growth/client-fixture.js";
const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const url = process.env.GROWTH_URL, errors = [], browser = await launch();
const says = (p, text) => expect(p.getByText(text, { exact: false }).first()).toBeVisible();
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const box = (p, text) => p.locator("section, article").filter({ hasText: text }).last();
async function open(who, page) {
  const token = randomBytes(32).toString("hex"), context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await one("insert into sessions(digest,member) values($1,$2)", createHash("sha256").update(token).digest("hex"), who.id);
  await context.addCookies([{ name: "cu", value: token, url }]);
  const p = await context.newPage();
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.goto(`${url}/app/#/${page}`);
  await expect(p.getByRole("heading", { level: 1 })).toBeVisible();
  return p;
}
async function fits(p, name) {
  await p.evaluate(() => document.querySelectorAll("main details").forEach((d) => { d.open = true; }));
  for (const width of [320, 1440])
    for (const theme of ["light", "dark"]) {
      await p.setViewportSize({ width, height: 900 });
      await p.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      expect(await p.evaluate(() => document.documentElement.scrollWidth), `${name} at ${width}`).toBeLessThanOrEqual(width);
      await p.evaluate(axe);
      const issues = await p.evaluate(async () => (await window.axe.run(document.querySelector("main"), { resultTypes: ["violations"] })).violations.map((v) => v.id + ": " + v.nodes.slice(0, 3).map((n) => n.target.join(" ") + " " + (n.any[0]?.message ?? "")).join(" | ")));
      expect(issues, `${name} at ${width}, ${theme}`).toEqual([]);
      if (process.env.GROWTH_SCREEN_DIR) await p.screenshot({ path: `${process.env.GROWTH_SCREEN_DIR}account-${name}-${width}-${theme}.png`, fullPage: true });
    }
  await p.evaluate(() => { document.documentElement.dataset.theme = "light"; });
}
try {
  const platform = (await one("insert into organizations(name,city,kind,status) values($1,'Pune','platform','verified') returning id", "Platform " + randomUUID())).id;
  const chief = await actor("platform", "admin", platform), security = await actor("platform", "security", platform), marketplace = await actor("platform", "marketplace", platform);
  const owner = await actor("supplier"), title = "Carton " + randomUUID().slice(0, 6);
  await one("update organizations set plan='Pro',ends=now()+interval '9 days' where id=$1", owner.org);
  const sales = await actor("supplier", "sales", owner.org), { name } = await one("select name from organizations where id=$1", owner.org);
  await one("insert into invitations(org,email,digest,expires,accepted) values($1,$2,$3,now(),$4)", owner.org, sales.email, randomUUID(), sales.id);
  await one("insert into mfa_factors(member,secret) values($1,$2)", sales.id, randomBytes(48));
  const { id } = await owner.api("list", { title, category: "Physical", details: "Demo", price: 10, minimum: 1 });

  // Hide with a reason, ask for a review, show again.
  const c = await open(chief, "accounts");
  await c.getByLabel("Business name").fill(name);
  await button(c, "Search").click();
  await button(c, "Open " + name).click();
  await c.getByText("Hide " + title, { exact: true }).click();
  await c.getByLabel("Reason for the supplier").fill("The photo shows another brand");
  await button(c, "Hide listing").click();
  await says(c, "Listing hidden");
  const s = await open(owner, "help");
  await says(box(s, title), "The photo shows another brand");
  await s.getByLabel(`Why should buyers see ${title} again?`).fill("The photo is replaced");
  await button(s, "Ask for a review").click();
  await says(s, "Review requested");
  await says(s, "You asked for a review");
  const m = await open(marketplace, "support-desk");
  await says(box(m, title), "The photo is replaced");
  await fits(m, "hidden");
  await button(m, `Show ${title} again`).click();
  await says(m, "Product shown again");
  expect((await one("select visible from listings where id=$1", id)).visible).toBe(true);

  // Lost authenticator of a colleague.
  await s.getByLabel("Colleague").selectOption(String(sales.id));
  await box(s, "First try a recovery code").getByLabel("What happened?").fill("The phone is lost");
  await button(s, "Ask for a reset").click();
  await says(s, "Request sent");
  const ticket = (await one("select id from tickets where org=$1 order by id desc limit 1", owner.org)).id;
  await fits(c, "business");
  const reset = c.locator("li").filter({ hasText: sales.email }).last();
  await reset.getByLabel("Ticket number").fill(String(ticket));
  await reset.getByLabel("Who asked, when").fill("The owner asked today");
  await button(reset, "Ask for a reset").click();
  await says(c, "Approval requested");
  const a = await open(security, "approvals");
  await says(a, "Identity check: The signed-in owner asked");
  await button(box(a, sales.email), "Approve").click();
  await says(a, "Request approved");

  // Suspend, read the reason, download.
  await c.getByLabel("Reason for the owner").fill("Two reports of fake stock");
  await button(c, "Suspend business now").click();
  await says(c, "Business suspended");
  await s.reload();
  await says(s, "Two reports of fake stock");
  const [file] = await Promise.all([s.waitForEvent("download"), button(s, "Download data").click()]);
  const data = JSON.parse(await readFile(await file.path(), "utf8"));
  expect(data.organization.suspension_reason).toBe("Two reports of fake stock");
  expect(data.listings.map((l) => l.title)).toEqual([title]);
  await fits(s, "help");

  // Close the business.
  await says(s, "What we keep, and why");
  await s.getByLabel("Why do you want to close it?").fill("We stop trading");
  await s.getByLabel("I downloaded my data").check();
  await button(s, "Ask to close the account").click();
  await says(s, "Your reference is closure");
  await a.reload();
  await says(a, "We stop trading");
  await fits(a, "approvals");
  await box(a, name).getByLabel("What did you check?").fill("No open order");
  await button(box(a, name), "Ask to close").click();
  await says(a, "Approval requested");
  await says(a, "Close business waits for a second person");
  const d = await open(chief, "approvals");
  await button(box(d, "No open order"), "Approve").click();
  await says(d, "Request approved");
  await s.reload();
  await expect(button(s, "Sign in").first()).toBeVisible();
  expect(errors.filter((e) => !/401/.test(e))).toEqual([]);
  console.log("Account journey passed: hidden product, authenticator reset, suspension, export and closure");
} finally {
  await browser.close();
  await database.end();
}
