// Request checks for a Vercel preview. TLS ends at the platform, so the app trusts one proxy hop.
export function hostedTransport(app, env = process.env) {
  const hosts = new Set([env.GROWTH_HOST, env.VERCEL_URL, env.VERCEL_BRANCH_URL].filter(Boolean).map((h) => h.toLowerCase()));
  app.set("trust proxy", 1);
  const clearCookie = Object.freeze({ httpOnly: true, sameSite: "strict", secure: true, path: "/" });
  const allowed = (req) => {
    const { host, origin } = req.headersDistinct;
    if (host?.length !== 1 || origin?.length > 1 || !hosts.has(host[0].toLowerCase())) return false;
    if (origin) return origin[0] === "https://" + host[0].toLowerCase();
    if (["GET", "HEAD"].includes(req.method)) return true;
    if (req.headers["sec-fetch-site"]) return false;
    return req.headers["x-workspace"] === "growth" || req.url === "/jobs/run";
  };
  return {
    clearCookie,
    cookie: Object.freeze({ ...clearCookie, maxAge: 28800000 }),
    handler(req, res) {
      if (allowed(req)) return app(req, res);
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end('{"error":"Forbidden"}');
    },
  };
}
