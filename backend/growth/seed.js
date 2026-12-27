import { provisionFactor } from "./mfa.js";
import { writeFile } from "node:fs/promises";
import { pool } from "./db.js";
import bcrypt from "bcryptjs";
const pass = process.env.DEMO_PASSWORD;
if (!pass || pass.length < 16 || pass.length > 72)
  throw Error("Set a random DEMO_PASSWORD (16–72 characters)");
const db = await pool.connect();
const demoFactors = {};
const one = async (sql, ...args) => (await db.query(sql, args)).rows[0];
try {
  await db.query("begin");
  const hash = await bcrypt.hash(pass, 11);
  async function org(name, city, kind, roles, bio) {
    const {
      rows: [{ id }],
    } = await db.query(
      "insert into organizations(name,city,kind,bio,status) values($1,$2,$3,$4,'verified') returning id",
      [name, city, kind, bio],
    );
    for (const role of roles) {
      const member = await db.query(
        "insert into members(email,hash,org,role) values($1,$2,$3,$4) returning id",
        [
          role + "@example.test",
          hash,
          id,
          ["vendor", "packaging"].includes(role)
            ? "owner"
            : role === "procurement"
              ? "buyer"
              : role,
        ],
      );
      if (["admin", "ads"].includes(role)) {
        const email = role + "@example.test";
        const { secret } = await provisionFactor(one, {
          id: member.rows[0].id,
          email,
          role,
        });
        demoFactors[email] = secret;
      }
    }
    return id;
  }
  await org("CircumUniverse", "Pune", "platform", ["admin", "ads"]);
  const a = await org(
    "Forma Works",
    "Pune",
    "supplier",
    ["owner", "sales"],
    "Precision motion components and maintenance for production lines.",
  );
  const b = await org(
    "Relay Systems",
    "Ahmedabad",
    "supplier",
    ["vendor"],
    "Factory software and operational planning tools.",
  );
  await org("Cobalt Mills", "Mumbai", "buyer", ["buyer"]);
  await org("Eastline Packaging", "Surat", "buyer", ["procurement"]);
  for (const data of [
    [
      a,
      "Deep groove bearing",
      "Physical",
      "6204-2RS · Sealed steel · 20 mm bore",
      380,
      50,
    ],
    [
      b,
      "Linewatch Cloud",
      "SaaS",
      "Production monitoring · Monthly per site",
      3200,
      1,
    ],
    [
      a,
      "Machine alignment",
      "Service",
      "On-site laser calibration · Per visit",
      8500,
      1,
    ],
    [
      b,
      "Plant maintenance kit",
      "Digital",
      "Editable inspection templates · Site licence",
      1250,
      1,
    ],
    [
      await org(
        "Kraftline Packaging",
        "Pune",
        "supplier",
        ["packaging"],
        "Custom transit packaging for factories.",
      ),
      "Corrugated cartons",
      "Physical",
      "5 ply · 400 × 300 × 250 mm · Kraft board",
      42,
      500,
    ],
  ])
    await db.query(
      "insert into listings(org,title,category,details,price,minimum) values($1,$2,$3,$4,$5,$6)",
      data,
    );
  if (!process.env.GROWTH_DEMO_FACTORS)
    throw Error("Set private GROWTH_DEMO_FACTORS file path");
  await writeFile(
    process.env.GROWTH_DEMO_FACTORS,
    JSON.stringify(demoFactors),
    { mode: 0o600, flag: "wx" },
  );
  await db.query("commit");
} finally {
  db.release(true);
  await pool.end();
}
