// Shared helpers of the independent QA journeys.
// A `todo` step holds an open defect of docs/qa/QA_DEFECT_REGISTER.md. It never fails the suite.
import { expect } from "@playwright/test";
import { engine, launch } from "./browser.mjs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { actor, admin, one } from "../backend/growth/client-fixture.js";
import { fixtureToken } from "../backend/growth/fixture-mail.js";
export const url = process.env.GROWTH_URL, password = process.env.DEMO_PASSWORD, browser = await launch(), errors = [];
export const tag = () => randomBytes(3).toString("hex");
let passed = 0, open_ = 0;
const pages = [];
export async function visitor(hash = "#/discover", path = "/app/" + hash) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage();
  pages.push(context);
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url + path);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  return page;
}
export async function signedIn(member, hash = "#/dashboard") {
  const page = await visitor("#/discover");
  await enter(page, member);
  await page.goto(url + "/app/" + hash);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  return page;
}
export async function enter(page, member) {
  const token = randomBytes(32).toString("hex");
  await one("insert into sessions(digest,member) values($1,$2)", createHash("sha256").update(token).digest("hex"), member.id);
  await page.context().addCookies([{ name: "cu", value: token, url }]);
}
export const button = (scope, name) => scope.getByRole("button", { name, exact: true });
export const nav = async (page, name) => {
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name: new RegExp("^" + name + "( \\(\\d+\\))?$") }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
};
export const status = (page) => page.locator("main > [role=status]"), alert = (page) => page.locator("main > [role=alert]");
export const fill = async (scope, values) => { for (const [name, value] of Object.entries(values)) await scope.locator(`[name="${name}"]`).fill(String(value)); };
export const formOf = (scope, name) => scope.locator("form").filter({ has: (scope.page?.() ?? scope).getByRole("button", { name, exact: true }) }).first();
export const count = async (sql, ...args) => (await one("select count(*)::int n from " + sql, ...args)).n;
export const listing = async (org, title, category = "Physical") => (await one("insert into listings(org,title,category,details,price,minimum) values($1,$2,$3,'Synthetic',100,1) returning id", org, title, category)).id;
export const signIn = async (page, email) => {
  await fill(page, { email, password });
  await button(page.locator("main form"), "Sign in").click();
};
async function clean() { while (pages.length) await pages.pop().close(); }
export async function step(name, work) {
  const start = Date.now();
  try {
    await work();
    passed++;
    console.log("PASS", name, ((Date.now() - start) / 1000).toFixed(1) + " s");
  } catch (e) {
    console.error("FAIL", name, e.message);
    process.exitCode = 1;
  } finally {
    await clean();
  }
}
// The wanted behaviour of an open defect. Turn it into a step with the fix.
export async function todo(name, work) {
  try {
    await work();
    console.log("FIXED", name, "- change todo to step");
  } catch (e) {
    open_++;
    // The reason shows that the step still fails on the defect and not on something else.
    // eslint-disable-next-line no-control-regex
    console.log("TODO", name, "|", e.message.replace(/\u001b\[\d+m/g, "").split("\n").filter(Boolean).slice(0, 5).join(" ").slice(0, 220));
  } finally {
    await clean();
  }
}
export const request = async () => {
  const seller = await actor("supplier"), buyer = await actor("buyer"), title = "Cartons " + tag();
  const { id } = await buyer.api("rfq", { title, qty: 5 }), quote = (await seller.api("quote", { request: id, total: 100, terms: "On delivery", days: 5 })).id;
  return { seller, buyer, id, quote, title };
};
export const order = async () => {
  const r = await request();
  return { ...r, order: (await r.buyer.api("accept", { id: r.quote, revision: 1 })).id };
};
export async function finish(name) {
  await step("no script errors", async () => expect(errors).toEqual([]));
  console.log(`${name} in ${engine}: ${passed} passed, ${open_} open defects`);
}
export async function stop() {
  await browser.close();
  await admin.end();
}
export { actor, engine, expect, one };
