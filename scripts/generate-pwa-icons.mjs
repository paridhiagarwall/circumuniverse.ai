// One-off generator for PWA icons (issue #118) — rasterizes public/favicon.svg
// with Playwright (already a devDependency, so no new tool needed) since no
// SVG rasterizer (sharp/rsvg-convert/inkscape) is available in this environment.
// Re-run manually if favicon.svg ever changes; not part of the build.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const svg = readFileSync(path.join(__dirname, '../public/favicon.svg'), 'utf-8');
const PRIMARY = 'rgb(74, 107, 87)'; // --primary from the default "sage" theme

const render = async (page, { size, background, padding, outFile }) => {
  const html = `<!doctype html><html><head><style>
    html,body{margin:0;padding:0;width:${size}px;height:${size}px;background:${background || 'transparent'};}
    .wrap{display:flex;align-items:center;justify-content:center;width:100%;height:100%;box-sizing:border-box;padding:${padding}px;}
    svg{width:100%;height:100%;}
  </style></head><body><div class="wrap">${svg}</div></body></html>`;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(html);
  await page.screenshot({ path: outFile, omitBackground: !background });
};

const run = async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();

  await render(page, { size: 192, padding: 24, outFile: path.join(__dirname, '../public/icon-192.png') });
  await render(page, { size: 512, padding: 64, outFile: path.join(__dirname, '../public/icon-512.png') });
  await render(page, { size: 512, background: PRIMARY, padding: 100, outFile: path.join(__dirname, '../public/icon-512-maskable.png') });

  await browser.close();
  console.log('Generated icon-192.png, icon-512.png, icon-512-maskable.png in public/');
};

run();
