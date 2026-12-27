import test from "node:test";
import assert from "node:assert/strict";
// The row adapter is mocked: no database connections or fixture mutations.
process.env.NODE_ENV = "test";
process.env.PGDATABASE = "growth";
process.env.PGHOST ||= "127.0.0.1";
const { readState } = await import("./state.js");
const owner = { org: 7, role: "owner", kind: "supplier", status: "verified" };
function adapter(calls, count = 26) {
  return async (sql, ...args) => {
    calls.push({ sql, args });
    if (!sql.startsWith("select * from (")) return [];
    return Array.from({ length: count }, (_, i) => ({
      id: 100 - i,
      total: 10,
    }));
  };
}
test("private feeds are bounded with lookahead and stable cursors", async () => {
  const calls = [];
  const state = await readState(adapter(calls), owner, {});
  for (const [name, meta] of Object.entries(state.feeds)) {
    assert.equal(state[name].length, 25);
    assert.equal(meta.more, true);
    assert.equal(meta.partial, true);
    assert.ok(meta.next);
  }
  assert.ok(
    calls
      .filter((c) => c.sql.startsWith("select * from ("))
      .every((c) => c.sql.endsWith("limit 26")),
  );
  const nextCalls = [];
  await readState(adapter(nextCalls), owner, {
    leadsCursor: state.feeds.leads.next,
    quotesCursor: state.feeds.quotes.next,
    quotesRequest: "41",
  });
  const lead = nextCalls.find((c) => c.sql.includes("from leads d"));
  assert.match(lead.sql, /where id<\$2 order by id desc limit 26$/);
  assert.deepEqual(lead.args, [7, 76]);
  const quote = nextCalls.find((c) => c.sql.includes("select q.*"));
  assert.match(
    quote.sql,
    /where \(total,id\)>\(\$3,\$4\) order by total,id limit 26$/,
  );
  assert.deepEqual(quote.args, [7, 41, 10, 76]);
  assert.match(quote.sql, /\(supplier=\$1 or buyer=\$1\)/);
});
test("invalid cursors restart, short pages terminate, and roles stay scoped", async () => {
  const calls = [];
  const state = await readState(adapter(calls, 1), owner, {
    leadsCursor: "invalid",
  });
  assert.equal(state.feeds.leads.next, null);
  assert.equal(state.feeds.leads.more, false);
  assert.deepEqual(calls.find((c) => c.sql.includes("from leads d")).args, [7]);
  assert.deepEqual(state.organizations, []);
  assert.deepEqual(state.events, []);
  const anonCalls = [];
  const anon = await readState(adapter(anonCalls), null, {});
  assert.equal(anonCalls.length, 1);
  assert.equal(anon.feeds, undefined);
  const staff = await readState(adapter([]), { ...owner, role: "sales" }, {});
  assert.deepEqual(staff.payments, []);
  assert.deepEqual(staff.invitations, []);
  const admin = await readState(adapter([]), { org: 1, role: "admin" }, {});
  assert.equal(admin.events.length, 25);
  assert.equal(admin.organizations.length, 25);
});
