// Screenshots every exported demo email at desktop and mobile widths, for VisualCI.
//
//   node scripts/visualci/shoot.mjs <export-dir> <out-dir>
//
// <export-dir> holds the rendered templates (render.mjs) with the demo's static/
// folder copied next to it, since the templates load images from /static/.
// Serves it on a local port and writes <out-dir>/desktop/<template>.png
// (800px wide) and <out-dir>/mobile/<template>.png (375px wide). Needs the
// `playwright` package and a Chromium it can launch (the Playwright container
// has both).
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { chromium } from 'playwright';

const [exportDir, outDir] = process.argv.slice(2);
const base = resolve(exportDir);
const TYPES = {
  '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.css': 'text/css',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
};
const server = createServer((req, res) => {
  const file = join(base, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(base) || !existsSync(file) || statSync(file).isDirectory()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (e.name === 'static' ? [] : walk(join(dir, e.name))) : e.name.endsWith('.html') ? [join(dir, e.name)] : []);
const pages = walk(base).map((f) => relative(base, f)).sort();
console.log(`${pages.length} emails`);

const browser = await chromium.launch();
let shots = 0;
for (const [device, width] of [['desktop', 800], ['mobile', 375]]) {
  const page = await browser.newPage({ viewport: { width, height: 600 }, deviceScaleFactor: 1 });
  for (const p of pages) {
    const out = join(outDir, device, p.replace(/\.html$/, '.png'));
    mkdirSync(dirname(out), { recursive: true });
    await page.goto(`${origin}/${p}`, { waitUntil: 'networkidle', timeout: 60_000 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: out, fullPage: true, animations: 'disabled' });
    shots++;
  }
  await page.close();
}
await browser.close();
server.close();
console.log(`done: ${shots} screenshots`);
