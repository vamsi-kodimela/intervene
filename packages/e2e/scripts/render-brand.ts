// Renders brand/*.svg to PNG: extension icons (enabled + disabled at 16/32/48/128) and logo previews.
// Usage: npx tsx scripts/render-brand.ts
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..', '..');
const brand = resolve(root, 'brand');
const icons = resolve(root, 'packages', 'extension', 'public', 'icons');
const previews = resolve(brand, 'png');
mkdirSync(icons, { recursive: true });
mkdirSync(previews, { recursive: true });

const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage();

async function render(svgFile: string, width: number, height: number, out: string, background = 'transparent'): Promise<void> {
  const svg = readFileSync(resolve(brand, svgFile), 'utf8');
  await page.setViewportSize({ width, height });
  await page.setContent(`<!doctype html><html><body style="margin:0;background:${background}"><div style="width:${width}px;height:${height}px">${svg.replace(/width="\d+" height="\d+"/, `width="${width}" height="${height}"`)}</div></body></html>`);
  const buf = await page.screenshot({ omitBackground: background === 'transparent', clip: { x: 0, y: 0, width, height } });
  writeFileSync(out, buf);
}

for (const size of [16, 32, 48, 128]) {
  await render('mark.svg', size, size, resolve(icons, `icon-${size}.png`));
  await render('mark-disabled.svg', size, size, resolve(icons, `icon-disabled-${size}.png`));
}
await render('mark.svg', 512, 512, resolve(previews, 'mark-512.png'));
await render('logo.svg', 1120, 256, resolve(previews, 'logo-light.png'), '#ffffff');
await render('logo-dark.svg', 1120, 256, resolve(previews, 'logo-dark.png'), '#0f1117');
await browser.close();
console.log(`icons → ${icons}\npreviews → ${previews}`);
