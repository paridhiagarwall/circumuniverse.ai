import { createServer, defineConfig } from "vite";
import { resolve } from "node:path";
import { pages, questions } from "./site/content.js";

const root = import.meta.dirname;
// Canonical links, the sitemap and indexing stay off until a public address exists.
const siteURL = process.env.GROWTH_SITE_URL?.replace(/\/$/, "");
if (siteURL && !/^https:\/\/[a-z0-9.-]+$/.test(siteURL)) throw Error("GROWTH_SITE_URL must be an https origin");
const escape = (text) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

function head(page) {
  const json = [];
  if (page.name === "faq")
    json.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: questions.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })),
    });
  if (siteURL && page.name !== "home")
    json.push({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: siteURL + "/" },
        { "@type": "ListItem", position: 2, name: page.label, item: siteURL + page.path },
      ],
    });
  return [
    `<title>${escape(page.title)}</title>`,
    `<meta name="description" content="${escape(page.description)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${escape(page.title)}" />`,
    `<meta property="og:description" content="${escape(page.description)}" />`,
    ...(siteURL
      ? [
          `<link rel="canonical" href="${siteURL}${page.path}" />`,
          `<meta property="og:url" content="${siteURL}${page.path}" />`,
          `<meta property="og:image" content="${siteURL}/share.jpg" />`,
          `<meta name="twitter:card" content="summary_large_image" />`,
        ]
      : [`<meta name="robots" content="noindex" />`]),
    ...json.map((data) => `<script type="application/ld+json">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script>`),
  ].join("\n    ");
}

// Each public page ships as complete HTML, then hydrates.
function prerender() {
  let server;
  return {
    name: "growth-prerender",
    transformIndexHtml: {
      order: "pre",
      async handler(html, { path }) {
        const page = pages.find((p) => p.path === path.replace(/index\.html$/, ""));
        if (!page) return html;
        server ??= createServer({
          configFile: false,
          root,
          mode: "production",
          logLevel: "error",
          appType: "custom",
          server: { middlewareMode: true, hmr: false, ws: false, watch: null, fs: { allow: [resolve(root, "..")] } },
          optimizeDeps: { noDiscovery: true },
        });
        const { render } = await (await server).ssrLoadModule("/site/render.jsx");
        return html.replace("<!--head-->", () => head(page)).replace("<!--page-->", () => render(page.name));
      },
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        source: siteURL
          ? `User-agent: *\nDisallow: /app/\nDisallow: /v1/\nSitemap: ${siteURL}/sitemap.xml\n`
          : "User-agent: *\nDisallow: /\n",
      });
      if (siteURL)
        this.emitFile({
          type: "asset",
          fileName: "sitemap.xml",
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
            .map((p) => `<url><loc>${siteURL}${p.path}</loc></url>`)
            .join("\n")}\n</urlset>\n`,
        });
    },
    async closeBundle() {
      await (await server)?.close();
      server = undefined;
    },
  };
}

export default defineConfig({
  root,
  plugins: [prerender()],
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      input: [resolve(root, "app/index.html"), ...pages.map((p) => resolve(root, "." + p.path + "index.html"))],
    },
  },
});
