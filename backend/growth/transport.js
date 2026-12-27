import { X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";

function certificate(file) {
  const pem = readFileSync(file, "utf8").trim();
  if (
    !/^-----BEGIN CERTIFICATE-----[A-Za-z0-9+/=\r\n]+-----END CERTIFICATE-----$/.test(
      pem,
    )
  )
    throw Error("Expected one PEM certificate");
  const cert = new X509Certificate(pem);
  if (!(
    Date.parse(cert.validFrom) <= Date.now() &&
    Date.now() < Date.parse(cert.validTo)
  ))
    throw Error("Certificate outside validity period");
  return cert;
}

// Local trust is explicit. Pin a self-signed certificate or its direct issuer.
function tlsOptions(env, names) {
  const { GROWTH_TLS_CERT: file, GROWTH_TLS_KEY: key, GROWTH_TLS_CA: ca } = env;
  if (![file, key].every((path) => path?.trim()))
    throw Error("Set both GROWTH_TLS_CERT and GROWTH_TLS_KEY");
  const leaf = certificate(file);
  const issuer = ca === undefined ? leaf : certificate(ca);
  if (
    (issuer !== leaf && !issuer.ca) ||
    !leaf.checkIssued(issuer) ||
    !leaf.verify(issuer.publicKey)
  )
    throw Error("Invalid local certificate issuer");
  if (leaf.keyUsage && !leaf.keyUsage.includes("1.3.6.1.5.5.7.3.1"))
    throw Error("Certificate does not allow server authentication");
  for (const name of names) {
    const matches =
      name === "localhost"
        ? leaf.checkHost(name, { subject: "never", wildcards: false })
        : leaf.checkIP(name);
    if (!matches) names.delete(name);
  }
  // createServer also validates the private key against the certificate.
  return {
    cert: leaf.toString(),
    key: readFileSync(key),
    minVersion: "TLSv1.2",
  };
}

function allowed(req, names, secure, providerWebhook) {
  const headers = req.headersDistinct;
  if (headers.host?.length !== 1 || headers.origin?.length > 1) return false;
  const port = req.socket.localPort;
  const suffix = port === (secure ? 443 : 80) ? "" : ":" + port;
  const authority = req.headers.host.toLowerCase();
  const valid = [...names].some(
    (name) => authority === (name === "::1" ? "[::1]" : name) + suffix,
  );
  if (!valid) return false;
  const origin = req.headers.origin;
  if (origin !== undefined)
    return origin === (secure ? "https://" : "http://") + authority;
  if (providerWebhook && req.method === "POST" && req.url === "/webhooks/razorpay" && !req.headers["sec-fetch-site"]) return true;
  // Non-browser scripts use the existing Growth API header.
  return (
    ["GET", "HEAD"].includes(req.method) ||
    (!req.headers["sec-fetch-site"] && req.headers["x-workspace"] === "growth")
  );
}

export function createTransport(app, env = process.env) {
  const host = env.HOST ?? "127.0.0.1";
  const rawPort = env.PORT ?? "4317";
  const port = Number(rawPort);
  if (!/^\d+$/.test(rawPort) || port > 65535) throw Error("Invalid PORT");
  const secure = [
    env.GROWTH_TLS_CERT,
    env.GROWTH_TLS_KEY,
    env.GROWTH_TLS_CA,
  ].some((value) => value !== undefined);
  // The local Docker mapping uses a wildcard bind inside the container only.
  if (
    !["127.0.0.1", "localhost", "::1"].includes(host) &&
    !(host === "0.0.0.0" && !secure)
  )
    throw Error("Unsupported local HOST");
  const names = new Set(["localhost", host === "::1" ? "::1" : "127.0.0.1"]);
  const options = secure && tlsOptions(env, names);
  if (!names.has(host === "0.0.0.0" ? "127.0.0.1" : host))
    throw Error("Certificate SAN must cover HOST");

  const handle = (req, res) => {
    if (!allowed(req, names, secure, ["provider_fixture","razorpay_test"].includes(env.GROWTH_PAYMENT_MODE))) {
      res.writeHead(403, { "Content-Type": "application/json" });
      return res.end('{"error":"Forbidden"}');
    }
    app(req, res);
  };
  const server = secure
    ? https.createServer(options, handle)
    : http.createServer(handle);
  const clearCookie = Object.freeze({
    httpOnly: true,
    sameSite: "strict",
    secure,
    path: "/",
  });
  return {
    port,
    secure,
    clearCookie,
    cookie: Object.freeze({ ...clearCookie, maxAge: 28800000 }),
    listen: (callback) =>
      server.listen(port, host === "localhost" ? "127.0.0.1" : host, callback),
  };
}
