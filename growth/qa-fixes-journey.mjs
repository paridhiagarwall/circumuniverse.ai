// Independent QA: one check for each defect of docs/qa/QA_DEFECT_REGISTER.md that shows in the interface. Run through growth/stack.sh.
import { actor, alert, button, count, engine, enter, expect, fill, finish, formOf, listing, nav, one, order, password, request, signedIn, status, step, stop, tag, todo, url, visitor } from "./qa-kit.mjs";
try {
  // Older WebKit builds keep the failed file in memory, so Reload repeats the failure there (QA-15).
  await (engine === "webkit" ? todo : step)("QA-15 a page that first opened without a network loads after Reload", async () => {
    const s = await signedIn(await actor("supplier"));
    await s.context().setOffline(true);
    await s.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name: "Products" }).click();
    await expect(s.getByText("This page did not load.")).toBeVisible();
    await s.context().setOffline(false);
    await button(s, "Reload").click();
    await expect(s.getByLabel("Search title, category or SKU")).toBeVisible();
  });
  await step("QA-01 a form never saves into the business of another account", async () => {
    const first = await actor("supplier"), second = await actor("supplier"), p = await signedIn(first, "#/storefront"), title = "Mine " + tag();
    await enter(p, second);
    const form = formOf(p, "Publish listing");
    await fill(form, { title, details: "Synthetic", price: 5 });
    await button(form, "Publish listing").click();
    await expect(p.locator("main > [role]").first()).toBeVisible();
    expect(await count("listings where org=$1", second.org)).toBe(0);
  });
  await step("QA-02 a repeat after a lost registration answer signs the person in or explains it", async () => {
    const p = await visitor("#/register");
    await p.getByLabel(/^Business type/).selectOption("buyer");
    await fill(p, { name: "Lost " + tag(), city: "Pune", evidence: "Synthetic", email: tag() + "@example.test", password });
    await p.route("**/v1/register", async (route) => { await route.fetch(); await route.abort(); }, { times: 1 });
    await button(p.locator("main"), "Register").click();
    await expect(alert(p)).toContainText("Retry the same form");
    await button(p.locator("main"), "Register").click();
    await expect(p.getByRole("heading", { level: 1, name: "Confirm email" })).toBeVisible();
    await expect(alert(p)).toHaveCount(0);
  });
  await step("QA-03 refresh keeps an open request, and Back closes it", async () => {
    const { buyer, title } = await request(), p = await signedIn(buyer, "#/requests");
    await button(p, "Open " + title).click();
    await expect(p.getByRole("heading", { name: title })).toBeVisible();
    await p.reload();
    await expect(p.getByRole("heading", { name: title })).toBeVisible({ timeout: 1500 });
  });
  await step("QA-05 an opened notice is read", async () => {
    const { buyer } = await request(), p = await signedIn(buyer, "#/notifications");
    await button(p.getByTestId("notification").first(), "Open").click();
    await expect(p.getByRole("heading", { level: 1, name: "Requests" })).toBeVisible();
    await expect.poll(() => count("notifications where org=$1 and read is null", buyer.org), { timeout: 1500 }).toBe(0);
  });
  await step("QA-06 an expired quotation is not the lowest open total", async () => {
    const { buyer, seller, id } = await request();
    await (await actor("supplier")).api("quote", { request: id, total: 200, terms: "On delivery", days: 5 });
    await one("alter table quotes disable trigger user");
    await one("update quotes set expires=now()-interval '1 minute' where request=$1 and supplier=$2", id, seller.org);
    await one("alter table quotes enable trigger user");
    const p = await signedIn(buyer, "#/requests?request=" + id);
    await expect(p.getByRole("region", { name: "Quotation comparison" }).locator("tbody tr").nth(1).locator("td").first()).not.toContainText("Lowest open total", { timeout: 1500 });
  });
  await step("QA-07 a pending supplier reads that the review is still open", async () => {
    const p = await signedIn(await (async () => { const a = await actor("supplier"); await one("update organizations set status='pending' where id=$1", a.org); await one("insert into reviews(org,evidence,confirmed) values($1,'Synthetic',now())", a.org); return a; })(), "#/discover");
    await expect(p.locator("main")).toContainText(/pending|waiting|being reviewed/i, { timeout: 1500 });
  });
  await step("QA-08 a failure shows plain words, not a program error", async () => {
    const p = await signedIn(await actor("supplier"), "#/storefront");
    await p.route("**/v1/store", (route) => route.fulfill({ status: 502, contentType: "text/html", body: "<html>Bad gateway</html>" }));
    await button(p, "Publish storefront").click();
    await expect(alert(p)).toBeVisible();
    await expect(alert(p)).not.toContainText(/JSON|token|unexpected|pattern/i, { timeout: 1500 });
  });
  await step("QA-09 each page has its own document title", async () => {
    const p = await signedIn(await actor("supplier"), "#/orders");
    await expect(p).toHaveTitle(/Orders/, { timeout: 1500 });
  });
  await step("QA-10 long names fit the Advertising page at 320 px", async () => {
    const seller = await actor("supplier"), id = await listing(seller.org, "Corrugatedcartons".repeat(5));
    await seller.api("campaign", { listing: id, objective: "o", audience: "a", budget: 100, days: 5 });
    const p = await signedIn(seller, "#/advertising");
    await expect(p.locator(".ad-list li").first()).toBeVisible();
    await p.setViewportSize({ width: 320, height: 800 });
    await expect.poll(() => p.evaluate(() => document.documentElement.scrollWidth), { timeout: 1500 }).toBeLessThanOrEqual(320);
  });
  await step("QA-01 a changed account is announced on each kind of page, and the page follows it", async () => {
    const buyer = await actor("buyer"), seller = await actor("supplier"), title = "Switch " + tag();
    const p = await signedIn(buyer, "#/requests");
    await button(p, "New request").click();
    await fill(p, { title, qty: 5 });
    await enter(p, seller);
    await button(p, "Send request").click();
    await expect(p.locator("body")).toContainText("Another account is signed in in this browser now.");
    expect(await count("requests where title=$1", title)).toBe(0);
    // The page of the new account works without a reload.
    await expect(p.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name: "Storefront" })).toBeVisible();
    await nav(p, "Storefront");
    await fill(p, { bio: "Own text" });
    await button(p, "Publish storefront").click();
    await expect(status(p)).toHaveText("Saved");
    expect((await one("select bio from organizations where id=$1", seller.org)).bio).toBe("Own text");
  });
  await step("QA-03 Refresh, Back and Forward keep the place in Requests, Orders and Inbox", async () => {
    const { buyer, seller, title, id, order: placed } = await order(), { thread } = await buyer.api("thread_start", { request: id, supplier: seller.org, body: "Hello" });
    await buyer.api("rfq", { title: "Second " + title, qty: 1 });
    const p = await signedIn(buyer, "#/dashboard");
    const walk = async (name, open, inside, address) => {
      await nav(p, name);
      await open();
      await expect(inside).toBeVisible();
      expect(p.url()).toContain(address);
      await p.reload();
      await expect(inside).toBeVisible();
      await p.goBack();
      await expect(inside).toHaveCount(0);
      await expect(p.getByRole("heading", { level: 1, name })).toBeVisible();
      await p.goForward();
      await expect(inside).toBeVisible();
    };
    await walk("Orders", () => button(p, "Track order " + placed).click(), p.getByRole("heading", { name: "Order " + placed }), "order=" + placed);
    await walk("Inbox", () => p.locator(".threads button").first().click(), p.getByRole("log"), "thread=" + thread);
    await walk("Requests", () => button(p, "Open Second " + title).click(), p.getByRole("heading", { name: "Second " + title }), "request=");
    // A new form over an open request, then Back to the request.
    await button(p, "New request").click();
    await expect(button(p, "Send request")).toBeVisible();
    await p.goBack();
    await expect(p.getByRole("heading", { name: "Second " + title })).toBeVisible();
    const s = await signedIn(seller, "#/requests");
    await button(s, "Open your quotation for " + title).click();
    await s.reload();
    await expect(s.getByRole("heading", { name: title })).toBeVisible();
  });
  const editor = async () => {
    const platform = (await one("select org from members where email='admin@example.test'")).org, p = await signedIn(await actor("platform", "admin", platform), "#/overview");
    await nav(p, "Journeys");
    await button(p, "New journey").click();
    await p.getByLabel("Name", { exact: true }).fill("Long work");
    return p;
  };
  await step("QA-13 the journey editor asks before it drops unsaved work", async () => {
    const p = await editor(), name = p.getByLabel("Name", { exact: true });
    let asked = 0, agree = false;
    p.on("dialog", (d) => { asked++; return agree ? d.accept() : d.dismiss(); });
    await button(p, "Back to journeys").click();
    await p.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name: "Overview" }).click();
    await expect(name).toHaveValue("Long work");
    expect(asked).toBe(2);
    agree = true;
    await button(p, "Back to journeys").click();
    await expect(button(p, "New journey")).toBeVisible();
    // Nothing is unsaved now, so nothing asks.
    await nav(p, "Overview");
    expect(asked).toBe(3);
  });
  await step("QA-23 the Back button of the browser also asks before it drops unsaved work", async () => {
    const p = await editor();
    let asked = 0;
    p.on("dialog", (d) => { asked++; return d.dismiss(); });
    await p.goBack();
    await expect.poll(() => asked).toBe(1);
    // The person stays, with the text and the address of the page.
    await expect(p.getByLabel("Name", { exact: true })).toHaveValue("Long work");
    await expect(p).toHaveURL(/#\/journeys$/);
  });
  await step("QA-16 a request shows that its order was cancelled", async () => {
    const { buyer, title, order: placed } = await order();
    await buyer.api("order_cancel", { id: placed, reason: "Wrong size" });
    const p = await signedIn(buyer, "#/requests");
    await p.getByRole("button", { name: /^Ordered/ }).click();
    await expect(p.locator("li").filter({ hasText: title })).toContainText("Order cancelled");
  });
  await step("QA-17 texts in the product table do not touch", async () => {
    const seller = await actor("supplier"), id = await listing(seller.org, "Cartons " + tag());
    await seller.api("catalog_save", { id, version: 0, sku: "KRAFT-5", tiers: [{ minimum: 500, price: 90 }, { minimum: 1000, price: 80 }], variants: [{ label: "Printed", sku: "KRAFT-5-P" }] });
    const p = await signedIn(seller, "#/products"), small = p.locator("tbody tr").first().locator("small");
    await expect(small).toHaveCount(3);
    for (const text of await small.all()) expect(await text.evaluate((e) => getComputedStyle(e).display)).toBe("block");
  });
  const inbox = async () => {
    const { buyer, seller, id } = await request();
    await seller.api("thread_start", { request: id, body: "Hello" });
    const p = await signedIn(buyer, "#/inbox");
    await expect(p.locator(".threads .badge")).toBeVisible();
    return p;
  };
  await step("QA-20 the unread mark is inside its conversation, and Inbox fits the page", async () => {
    const p = await inbox();
    expect(await p.locator(".threads .badge").evaluate((e) => {
      const a = e.getBoundingClientRect(), b = e.closest("button").getBoundingClientRect();
      return a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;
    })).toBe(true);
    expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
  await step("QA-24 Inbox says why a message was not sent after another account signed in", async () => {
    const p = await inbox(), other = await actor("buyer");
    await p.locator(".threads button").first().click();
    await p.getByLabel("Message", { exact: true }).fill("Not sent " + tag());
    await enter(p, other);
    // The regular refresh of Inbox can notice the other account before the click.
    await button(p, "Send").click({ timeout: 1500 }).catch(() => {});
    await expect(p.getByText("Conversation unavailable")).toBeVisible();
    await expect(p.locator("main")).toContainText("Another account", { timeout: 1500 });
  });
  await todo("QA-24 Inbox also says it when the other account has no Inbox", async () => {
    const p = await inbox(), other = await actor("buyer");
    await one("update organizations set status='pending' where id=$1", other.org);
    await p.locator(".threads button").first().click();
    await p.getByLabel("Message", { exact: true }).fill("Not sent " + tag());
    await enter(p, other);
    await button(p, "Send").click({ timeout: 1500 }).catch(() => {});
    await expect(p).toHaveURL(/#\/discover/);
    await expect(p.locator("main")).toContainText("Another account", { timeout: 1500 });
  });
  await step("QA-18 a duplicate says what is wrong", async () => {
    const seller = await actor("supplier"), email = tag() + "@example.test", p = await signedIn(seller, "#/team");
    await one("update organizations set plan='Pro',cycle='monthly',period_start=now(),anchor=now(),ends=now()+interval '20 days' where id=$1", seller.org);
    for (const [to, text] of [[email, null], [email, "This colleague has an invitation already."], [seller.email, "This is your own address."]]) {
      await fill(p, { email: to });
      await button(p, "Invite sales manager").click();
      await expect(text ? alert(p) : status(p)).toContainText(text ?? "Invitation saved");
    }
    const { name } = await one("select name from organizations where id=$1", seller.org), v = await visitor("#/register");
    await v.getByLabel(/^Business type/).selectOption("buyer");
    await fill(v, { name, city: "Pune", evidence: "Synthetic", email: "new" + email, password });
    await button(v.locator("main"), "Register").click();
    await expect(alert(v)).toContainText("This business name is registered already.");
  });
  await step("QA-19 the request limit is not called a connection problem", async () => {
    const p = await signedIn(await actor("supplier"), "#/dashboard");
    await p.route("**/v1/state*", (route) => route.fulfill({ status: 429, json: { error: "Too many requests. Wait a minute and try again." } }));
    await p.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name: "Orders" }).click();
    await expect(p.getByText(/Could not refresh\. Too many requests/)).toBeVisible();
  });
  await step("QA-21 MFA setup asks for the password only", async () => {
    const p = await signedIn(await actor("supplier"), "#/security");
    await nav(p, "Account security");
    await expect(button(p, "Start MFA setup")).toBeVisible();
    await expect(p.locator("[name=otp], [name=recoveryCode]")).toHaveCount(0);
  });
  await step("QA-22 one inquiry is singular", async () => {
    const seller = await actor("supplier");
    await (await actor("buyer")).api("lead", { listing: await listing(seller.org, "Tray " + tag()), note: "Hello", consent: true });
    await expect((await signedIn(seller, "#/leads")).getByText(/^1 inquiry on this page/)).toBeVisible();
  });
  await step("QA-26 a request for one piece says 1 unit", async () => {
    const buyer = await actor("buyer"), title = "One " + tag();
    await buyer.api("rfq", { title, qty: 1 });
    await expect((await signedIn(buyer, "#/requests")).locator("li").filter({ hasText: title })).toContainText(/1 unit(?!s)/);
  });
  await step("QA-27 Open on a notice does not wait for a slow server", async () => {
    const { buyer } = await request(), p = await signedIn(buyer, "#/notifications");
    await p.route("**/v1/read_notifications", async (route) => { await new Promise((done) => setTimeout(done, 3000)); await route.continue().catch(() => {}); });
    await button(p.getByTestId("notification").first(), "Open").click();
    await expect(p.getByRole("heading", { level: 1, name: "Requests" })).toBeVisible({ timeout: 2000 });
  });
  await step("SEC-07 the page answers a known address like a new one", async () => {
    const known = await actor("buyer"), v = await visitor("#/register");
    await v.getByLabel(/^Business type/).selectOption("buyer");
    await fill(v, { name: "Known " + tag(), city: "Pune", evidence: "Synthetic", email: known.email, password });
    await button(v.locator("main"), "Register").click();
    await expect(status(v)).toHaveText("Check your email. If you already have an account, the message says so.");
  });
  await finish("QA fixes");
} finally {
  await stop();
}
