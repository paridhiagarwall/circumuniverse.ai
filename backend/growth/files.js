// Private files. One adapter interface: put(key, bytes, mime, db), get(key, db), remove(key, db).
import { createHash } from "node:crypto";
import { guarded, trader } from "./procurement.js";
export const fileLimit = 1048576;
const starts = (b, text, at = 0) => b.toString("latin1", at, at + text.length) === text;
const kinds = [
  ["application/pdf", "pdf", (b) => starts(b, "%PDF-")],
  ["image/png", "png", (b) => starts(b, "\x89PNG\r\n\x1a\n")],
  ["image/jpeg", "jpg", (b) => starts(b, "\xff\xd8\xff")],
  ["image/webp", "webp", (b) => starts(b, "RIFF") && starts(b, "WEBP", 8)],
];
// The first bytes decide the type. The name and the type that the browser sends do not count.
export function detect(bytes) {
  const [mime, extension] = kinds.find(([, , test]) => test(bytes)) ?? [];
  return mime ? { mime, extension } : null;
}
export const databaseStore = {
  name: "database",
  put: (key, bytes, _mime, db) => db("insert into file_data(file,data) values($1,$2)", key, bytes),
  get: async (key, db) => (await db("select data from file_data where file=$1", key))[0]?.data ?? null,
  // The bytes leave together with the file row.
  remove: async () => {},
};
// Supabase Storage through its REST interface. The service key stays on the server and never reaches an error or a log.
export function supabaseStore({ url, key, bucket }, send = fetch) {
  let checked;
  const call = async (path, options = {}) => {
    try {
      return await send(url + "/storage/v1/" + path, { ...options, redirect: "error", signal: AbortSignal.timeout(8000), headers: { authorization: "Bearer " + key, apikey: key, ...options.headers } });
    } catch {
      throw Error("File storage is not available");
    }
  };
  const object = (id) => `object/${bucket}/${id}`;
  // A public bucket would skip every access check, so nothing is stored there.
  const priv = () => (checked ??= (async () => {
    const res = await call("bucket/" + bucket);
    if (!res.ok || (await res.json()).public !== false) throw Error("File storage needs a private bucket");
  })().catch((error) => { checked = undefined; throw error; }));
  return {
    name: "supabase",
    async put(id, bytes, mime) {
      await priv();
      const res = await call(object(id), { method: "POST", body: bytes, headers: { "content-type": mime, "x-upsert": "false" } });
      if (!res.ok) throw Error("File storage refused the file");
    },
    async get(id) {
      const res = await call(object(id));
      if (res.status === 404 || res.status === 400) return null;
      if (!res.ok) throw Error("File storage is not available");
      return Buffer.from(await res.arrayBuffer());
    },
    async remove(id) {
      const res = await call(object(id), { method: "DELETE" });
      if (!res.ok && res.status !== 404 && res.status !== 400) throw Error("File storage did not remove the file");
    },
  };
}
// GROWTH_FILE_STORE chooses the store for new files. A half-finished configuration stops the server.
export function fileStores(env = process.env, send) {
  const mode = env.GROWTH_FILE_STORE || "database", names = ["GROWTH_STORAGE_URL", "GROWTH_STORAGE_KEY", "GROWTH_STORAGE_BUCKET"];
  if (!["database", "supabase"].includes(mode)) throw Error("Check GROWTH_FILE_STORE");
  const missing = names.filter((name) => !env[name]);
  if (missing.length === names.length && mode === "database") return { current: databaseStore, database: databaseStore };
  if (missing.length) throw Error("Set " + missing.join(", "));
  const [url, key, bucket] = names.map((name) => env[name]);
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(url) || key.length < 32 || !/^[a-z0-9][a-z0-9_-]{1,62}$/.test(bucket)) throw Error("Check the GROWTH_STORAGE settings");
  const supabase = supabaseStore({ url, key, bucket }, send);
  return { current: mode === "supabase" ? supabase : databaseStore, database: databaseStore, supabase };
}
const stores = fileStores();
const columns = "id,name,mime,size,created";
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
async function save(c, purpose) {
  const { body, check, rows } = c;
  check(typeof body.data === "string" && body.data.length <= 1398104 && /^[A-Za-z0-9+/]+={0,2}$/.test(body.data), 400, "Use a file of up to 1 MB");
  const bytes = Buffer.from(body.data, "base64"), type = detect(bytes);
  check(bytes.length <= fileLimit, 400, "Use a file of up to 1 MB");
  check(type, 400, "Use a PDF, PNG, JPEG or WebP file");
  // The extension always agrees with the detected type.
  // eslint-disable-next-line no-control-regex
  const base = c.str("name", 255).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069"\\/:*?<>|]/g, " ").replace(/\.[A-Za-z0-9]{1,5}$/, "").trim().slice(0, 100) || "file";
  const old = await rows("select id,store from files where org=$1 and purpose='message' and message is null and created<now()-interval '1 day' limit 20", c.org);
  for (const file of old) {
    await stores[file.store]?.remove(file.id, rows);
    await rows("delete from files where id=$1", file.id);
  }
  const file = await guarded(() => c.one(`insert into files(org,member,purpose,name,mime,size,store) values($1,$2,$3,$4,$5,$6,$7) returning ${columns}`,
    c.org, c.me.id, purpose, base + "." + type.extension, type.mime, bytes.length, stores.current.name), c);
  await stores.current.put(file.id, bytes, type.mime, rows);
  return file;
}
const business = ({ me, allow }) => allow(["owner", "buyer"].includes(me.role) && me.kind !== "platform");
export const files = {
  async file_upload(c) {
    trader(c);
    return save(c, "message");
  },
  async evidence_upload(c) {
    business(c);
    const file = await save(c, "verification");
    await c.event("verification_document_added", c.org);
    return file;
  },
  async evidence_list(c) {
    const other = c.body.org !== undefined;
    if (other) c.allow(c.can("businesses.verify"));
    else business(c);
    return { files: await c.rows(`select ${columns} from files where purpose='verification' and org=$1 order by created,id`, other ? c.num("org") : c.org) };
  },
  async evidence_remove(c) {
    business(c);
    c.check(uuid.test(c.body.file), 400, "Check file");
    const file = await c.one("select id,store from files where id=$1 and purpose='verification' and org=$2", c.body.file, c.org);
    c.check(file, 404, "File unavailable");
    c.check(await c.one("delete from files where id=$1 returning id", file.id), 403, "Only the person who added this document can remove it");
    await stores[file.store]?.remove(file.id, c.rows);
    await c.event("verification_document_removed", c.org);
    return { ok: true };
  },
};
// Every download checks the session and the row again. Another organization receives the same answer as for a missing file.
export const downloadFile = (pool) => async (req, res) => {
  res.set({ "Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff" });
  const token = req.headers.cookie?.match(/(?:^|; *)cu=([a-f0-9]{64})(?:;|$)/)?.[1] || "";
  const client = await pool.connect();
  let file, bytes;
  try {
    const rows = async (sql, ...args) => (await client.query(sql, args)).rows;
    await rows("begin read only");
    await rows("select set_config('growth.digest',$1,true)", createHash("sha256").update(token).digest("hex"));
    if (token && uuid.test(req.params.id)) [file] = await rows("select id,name,mime,store from files where id=$1", req.params.id);
    if (file) bytes = await stores[file.store]?.get(file.id, rows);
  } finally {
    await client.query("rollback").catch(() => {});
    client.release();
  }
  if (!bytes) return res.status(404).json({ error: "File unavailable" });
  const plain = file.name.replace(/[^\x20-\x7e]|["\\%]/g, "_");
  res.set({ "Content-Type": file.mime, "Content-Security-Policy": "sandbox; default-src 'none'", "Content-Disposition": `attachment; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (x) => "%" + x.charCodeAt(0).toString(16))}` });
  res.send(bytes);
};
