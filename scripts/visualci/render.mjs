// Renders every demo email template with its PreviewProps, for VisualCI.
//
//   cd apps/demo && "$GITHUB_WORKSPACE/node_modules/.bin/tsx" ../../scripts/visualci/render.mjs emails <out-dir>
//
// Imports each template under <emails-dir> (skipping static/ and files that
// don't default-export a component), renders it with this commit's react-email
// and the template's PreviewProps, as the preview app shows it, and writes
// <out-dir>/<path>.html. `email export` renders without PreviewProps, so the
// templates that need props fail there.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [emailsDir, outDir] = process.argv.slice(2);
const root = resolve(emailsDir);
// Resolve react and react-email from the demo app, as the templates do.
const require = createRequire(join(process.cwd(), 'package.json'));
const React = await import(pathToFileURL(require.resolve('react')).href);
const { render } = await import(pathToFileURL(require.resolve('react-email')).href);

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (e.name === 'static' ? [] : walk(join(dir, e.name)))
    : /\.(tsx|jsx)$/.test(e.name) ? [join(dir, e.name)] : []);

let count = 0;
let failed = 0;
for (const file of walk(root).sort()) {
  const name = relative(root, file).replace(/\.(tsx|jsx)$/, '');
  try {
    const mod = await import(pathToFileURL(file).href);
    const Email = mod.default?.default ?? mod.default;
    if (typeof Email !== 'function') continue;
    const html = await render(React.createElement(Email, Email.PreviewProps ?? {}));
    const out = join(outDir, `${name}.html`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, html);
    count++;
  } catch (e) {
    failed++;
    console.log(`failed: ${name}: ${String(e).split('\n')[0]}`);
  }
}
console.log(`done: ${count} emails, ${failed} failed`);
