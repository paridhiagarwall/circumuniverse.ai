import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import express from "express";
import { createTransport } from "./transport.js";

function fixture(t, san = "IP:127.0.0.1", ca = false) {
  const dir = mkdtempSync(join(tmpdir(), "growth-tls-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cert = join(dir, "cert.pem");
  const key = join(dir, "key.pem");
  execFileSync(
    "openssl",
    [
      "req",
      "-newkey",
      "ec",
      "-pkeyopt",
      "ec_paramgen_curve:P-256",
      "-nodes",
      "-x509",
      "-days",
      "1",
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=" + san,
      "-addext",
      ca ? "basicConstraints=CA:TRUE" : "basicConstraints=CA:FALSE",
      "-keyout",
      key,
      "-out",
      cert,
    ],
    { stdio: "pipe" },
  );
  return { GROWTH_TLS_CERT: cert, GROWTH_TLS_KEY: key };
}

test("invalid configuration never starts HTTP", (t) => {
  const setup = (env) => createTransport(express(), env);
  const tls = fixture(t);
  const other = fixture(t, "DNS:example.test");
  for (const env of [
    { HOST: "example.test" },
    { PORT: "bad" },
    { ...tls, HOST: "0.0.0.0" },
    { GROWTH_TLS_KEY: "" },
    { GROWTH_TLS_CERT: tls.GROWTH_TLS_CERT },
    { GROWTH_TLS_CA: "missing" },
    { ...tls, GROWTH_TLS_CERT: "missing" },
    { ...tls, GROWTH_TLS_CERT: tls.GROWTH_TLS_KEY },
    { ...tls, GROWTH_TLS_KEY: other.GROWTH_TLS_KEY },
    { ...tls, GROWTH_TLS_CA: other.GROWTH_TLS_CERT },
  ])
    assert.throws(() => setup(env));
  assert.throws(() => setup(other), /SAN/);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 172800000 });
  assert.throws(() => setup(tls), /validity/);
});

test("local CA must sign the configured leaf", (t) => {
  const ca = fixture(t, "DNS:local.test", true);
  const leaf = fixture(t);
  const csr = leaf.GROWTH_TLS_CERT + ".csr";
  execFileSync(
    "openssl",
    [
      "x509",
      "-x509toreq",
      "-in",
      leaf.GROWTH_TLS_CERT,
      "-signkey",
      leaf.GROWTH_TLS_KEY,
      "-out",
      csr,
      "-copy_extensions",
      "copy",
    ],
    { stdio: "pipe" },
  );
  execFileSync(
    "openssl",
    [
      "x509",
      "-req",
      "-in",
      csr,
      "-CA",
      ca.GROWTH_TLS_CERT,
      "-CAkey",
      ca.GROWTH_TLS_KEY,
      "-set_serial",
      "2",
      "-copy_extensions",
      "copy",
      "-out",
      leaf.GROWTH_TLS_CERT,
    ],
    { stdio: "pipe" },
  );
  assert.throws(() => createTransport(express(), leaf), /issuer/);
  assert.equal(
    createTransport(express(), { ...leaf, GROWTH_TLS_CA: ca.GROWTH_TLS_CERT })
      .secure,
    true,
  );
});

for (const secure of [false, true]) {
  test(
    (secure ? "HTTPS" : "HTTP") + " local request and cookie policy",
    async (t) => {
      const env = secure ? fixture(t) : {};
      const app = express();
      const transport = createTransport(app, { ...env, PORT: "0" });
      app.use((req, res) => {
        if (req.url === "/logout") res.clearCookie("cu", transport.clearCookie);
        else res.cookie("cu", "test", transport.cookie);
        res.end();
      });
      const server = transport.listen();
      t.after(() => new Promise((resolve) => server.close(resolve)));
      await once(server, "listening");
      const port = server.address().port;
      const host = "127.0.0.1:" + port;
      const origin = (secure ? "https://" : "http://") + host;
      function request(
        headers,
        method = "POST",
        path = "/",
        ca = secure ? readFileSync(env.GROWTH_TLS_CERT) : undefined,
      ) {
        return new Promise((resolve, reject) => {
          (secure ? https : http)
            .request(
              {
                host: "127.0.0.1",
                port,
                method,
                path,
                headers,
                ca,
                servername: "",
                agent: false,
              },
              (res) => {
                res.resume();
                resolve(res);
              },
            )
            .on("error", reject)
            .end();
        });
      }
      if (secure)
        await assert.rejects(request({}, "GET", "/", []), /self.signed/i);
      for (const headers of [
        { host: "example.test:" + port, origin },
        { host: "localhost:" + port, origin },
        { host: "127.0.0.1", origin },
        { origin: "null" },
        { origin: origin + "/" },
        {
          origin: origin.replace(
            secure ? "https:" : "http:",
            secure ? "http:" : "https:",
          ),
        },
        { origin: [origin, origin] },
        {},
        { "X-Workspace": "growth", "Sec-Fetch-Site": "cross-site" },
        {
          origin: "https://example.test",
          "X-Forwarded-Host": "example.test",
          "X-Workspace": "growth",
        },
      ])
        assert.equal((await request(headers)).statusCode, 403);
      assert.equal((await request({}, "GET")).statusCode, 200);
      assert.equal(
        (await request({ "X-Workspace": "growth" })).statusCode,
        200,
      );
      for (const path of ["/", "/logout"]) {
        const res = await request({ origin }, "POST", path);
        assert.equal(res.statusCode, 200);
        const [cookie] = res.headers["set-cookie"];
        assert.match(cookie, /Path=\//);
        assert.match(cookie, /HttpOnly/);
        assert.match(cookie, /SameSite=Strict/);
        assert.equal(cookie.includes("Secure"), secure);
        assert.equal(cookie.includes("Max-Age=28800"), path === "/");
        if (path === "/logout") assert.match(cookie, /1970/);
      }
    },
  );
}
