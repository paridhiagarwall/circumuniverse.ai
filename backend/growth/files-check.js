import test from "node:test";
import assert from "node:assert/strict";
import { detect, fileStores } from "./files.js";
const env = { GROWTH_FILE_STORE: "supabase", GROWTH_STORAGE_URL: "https://project.example.test", GROWTH_STORAGE_KEY: "k".repeat(40), GROWTH_STORAGE_BUCKET: "private-files" };
const id = "0b0f5f7e-0000-4000-8000-000000000001";
// A small in-memory storage service that answers like the REST interface.
function service({ open = false, down = false } = {}) {
  const calls = [], held = new Map();
  const send = async (url, options = {}) => {
    const method = options.method ?? "GET", path = new URL(url).pathname;
    calls.push({ method, path, url, headers: options.headers });
    if (down) throw Error("connect failed with " + env.GROWTH_STORAGE_KEY);
    if (path.startsWith("/storage/v1/bucket/")) return Response.json({ public: open });
    if (method === "POST") return held.has(path) ? new Response("", { status: 409 }) : (held.set(path, Buffer.from(options.body)), Response.json({}));
    if (!held.has(path)) return new Response("", { status: 404 });
    if (method === "DELETE") return held.delete(path), Response.json({});
    return new Response(held.get(path));
  };
  return { send, calls, held };
}
test("the first bytes decide the type", () => {
  const image = (text) => Buffer.from(text, "latin1");
  assert.equal(detect(image("%PDF-1.7 x")).extension, "pdf");
  assert.equal(detect(image("\x89PNG\r\n\x1a\nrest")).mime, "image/png");
  assert.equal(detect(image("\xff\xd8\xff\xe0")).mime, "image/jpeg");
  assert.equal(detect(image("RIFFxxxxWEBPVP8 ")).mime, "image/webp");
  for (const text of ["", "<svg onload=x>", "<html>%PDF-", "RIFFxxxxWAVE", "GIF89a", "PK\x03\x04"]) assert.equal(detect(image(text)), null);
});
test("a half-finished configuration stops the server", () => {
  assert.equal(fileStores({}).current.name, "database");
  assert.equal(fileStores(env, service().send).current.name, "supabase");
  // The settings may stay while new files go to the database again, so old files remain readable.
  assert.deepEqual(Object.keys(fileStores({ ...env, GROWTH_FILE_STORE: "database" })), ["current", "database", "supabase"]);
  for (const name of ["GROWTH_STORAGE_URL", "GROWTH_STORAGE_KEY", "GROWTH_STORAGE_BUCKET"]) {
    assert.throws(() => fileStores({ ...env, [name]: "" }), new RegExp(name));
    assert.throws(() => fileStores({ [name]: env[name] }), /Set /);
  }
  assert.throws(() => fileStores({ GROWTH_FILE_STORE: "supabase" }), /Set /);
  assert.throws(() => fileStores({ GROWTH_FILE_STORE: "disk" }), /GROWTH_FILE_STORE/);
  for (const bad of [{ GROWTH_STORAGE_URL: "http://project.example.test" }, { GROWTH_STORAGE_URL: "https://a.test/path" }, { GROWTH_STORAGE_KEY: "short" }, { GROWTH_STORAGE_BUCKET: "../other" }]) assert.throws(() => fileStores({ ...env, ...bad }), /Check the/);
});
test("the bucket store puts, reads and removes with the service key", async () => {
  const s = service(), store = fileStores(env, s.send).current, bytes = Buffer.from("%PDF-1.7");
  await store.put(id, bytes, "application/pdf");
  assert.deepEqual(await store.get(id), bytes);
  await assert.rejects(store.put(id, bytes, "application/pdf"), /refused/);
  await store.remove(id);
  await store.remove(id);
  assert.equal(await store.get(id), null);
  const put = s.calls.find((c) => c.method === "POST");
  assert.equal(put.url, "https://project.example.test/storage/v1/object/private-files/" + id);
  assert.deepEqual([put.headers.authorization, put.headers["content-type"], put.headers["x-upsert"]], ["Bearer " + env.GROWTH_STORAGE_KEY, "application/pdf", "false"]);
  assert.equal(s.calls.filter((c) => c.path.includes("/bucket/")).length, 1);
});
test("a public bucket is refused, and an error never shows the key", async () => {
  const open = service({ open: true });
  await assert.rejects(fileStores(env, open.send).current.put(id, Buffer.from("x"), "image/png"), /private bucket/);
  assert.equal(open.held.size, 0);
  await assert.rejects(fileStores(env, service({ down: true }).send).current.get(id), (e) => /not available/.test(e.message) && !e.stack.includes(env.GROWTH_STORAGE_KEY));
});
