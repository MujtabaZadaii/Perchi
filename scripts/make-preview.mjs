// Build the single-file preview: inline CSS, JS, fonts and favicon from dist.
// Rules work offline in the preview; the optional on-device AI still needs
// internet (model download) and browser support (Chrome Prompt API / WebGPU).
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const browserDir = join(root, 'dist', 'whatsapp-order-rescue', 'browser');
const outPath = process.argv[2] || join(root, 'dist', 'parchi-preview.html');

const files = readdirSync(browserDir);
const mainJs = files.find((f) => /^main-.*\.js$/.test(f));
const stylesCss = files.find((f) => /^styles-.*\.css$/.test(f));
if (!mainJs || !stylesCss) throw new Error('Run `npm run build` first.');

let css = readFileSync(join(browserDir, stylesCss), 'utf8');
css = css.replace(/url\("\.\/media\/([^"]+)"\)/g, (_m, name) => {
  const font = readFileSync(join(browserDir, 'media', name));
  return `url(data:font/woff2;base64,${font.toString('base64')})`;
});

const js = readFileSync(join(browserDir, mainJs), 'utf8').replaceAll('</script', '<\\/script');
const favicon = readFileSync(join(browserDir, 'favicon.svg'));
let html = readFileSync(join(browserDir, 'index.html'), 'utf8');

html = html.replace(
  '<link rel="icon" href="favicon.svg" type="image/svg+xml">',
  () => `<link rel="icon" href="data:image/svg+xml;base64,${favicon.toString('base64')}" type="image/svg+xml">`,
);
html = html.replace(/<link rel="stylesheet"[^>]*>/, '');
html = html.replace(/<noscript><link rel="stylesheet"[^>]*><\/noscript>/, '');
html = html.replace('</head>', () => `<style>${css}</style></head>`);
html = html.replace(
  new RegExp(`<script src="${mainJs}" type="module"></script>`),
  () => `<script type="module">${js}</script>`,
);
html = html.replace(
  '<!doctype html>',
  '<!doctype html>\n<!-- Parchi single-file preview. Smart rules work offline. Optional free on-device AI needs internet once (model download) and browser support (Chrome Prompt API on desktop, or WebGPU + shader-f16 for the ~580 MB Qwen3 model). No hosted API, no key; order data stays on the device. -->',
);

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, html);
console.log(`Wrote ${outPath} (${html.length} bytes)`);
