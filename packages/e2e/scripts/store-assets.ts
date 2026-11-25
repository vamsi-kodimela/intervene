// Composes Chrome Web Store assets from the side-panel screenshots and the brand mark:
//   store/screenshots/*.png  1280x800 (store requires 1280x800 or 640x400)
//   store/promo-small.png    440x280 small promo tile
//   store/promo-marquee.png  1400x560 marquee promo tile
//   store/icon-128.png       128x128 store icon (96px mark + 16px transparent padding, per store guidance)
// Usage: npx tsx scripts/store-assets.ts   (run `npm run screenshots` first)
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..', '..');
const shots = resolve(root, 'screenshots');
const out = resolve(root, 'store');
mkdirSync(resolve(out, 'screenshots'), { recursive: true });

const mark = readFileSync(resolve(root, 'brand', 'mark.svg'), 'utf8').replace(/width="\d+" height="\d+"/, 'width="72" height="72"');
const markBig = readFileSync(resolve(root, 'brand', 'mark.svg'), 'utf8').replace(/width="d+" height="d+"/, 'width="96" height="96"');
const logoDark = readFileSync(resolve(root, 'brand', 'logo-dark.svg'), 'utf8').replace(/width="\d+" height="\d+"/, 'width="400" height="73"');

const frames = [
  { file: 'traffic.png', out: '1-traffic.png', title: 'Every request, with its payloads', sub: 'Request and response bodies, headers and timing for the tab you are on. Credentials are redacted before they are stored.' },
  { file: 'rules.png', out: '2-rules.png', title: 'Mock, modify, sequence, collection', sub: 'Answer a request outright, patch the real response, play a sequence of states, or mock a whole REST or GraphQL resource.' },
  { file: 'rule-editor.png', out: '3-rule-editor.png', title: 'Rules in seconds, grouped into scenarios', sub: 'Start from a logged request. Templates like {{random.uuid}} and {{req.query.id}} make bodies dynamic without any code.' },
  { file: 'settings.png', out: '4-mcp.png', title: 'AI agents drive it over MCP', sub: 'A local MCP server starts with the extension. Agents list traffic, create rules, verify hits and clean up, all from your editor.' },
];

const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage();

const base = `
  <style>
    * { box-sizing: border-box; margin: 0; }
    body { font-family: Inter, "Segoe UI", system-ui, sans-serif; background: #0f1117; color: #e6e9f0; }
    .frame { width: 1280px; height: 800px; display: flex; align-items: center; gap: 56px; padding: 0 72px;
      background: radial-gradient(900px 600px at 85% 50%, rgba(99,102,241,.22), transparent 60%), #0f1117; }
    .copy { flex: 1; }
    .copy h1 { font-size: 44px; line-height: 1.1; font-weight: 700; letter-spacing: -1px; margin: 28px 0 18px; }
    .copy p { font-size: 20px; line-height: 1.45; color: #a3a9b8; max-width: 440px; }
    .shot { width: 400px; height: 720px; border-radius: 14px; box-shadow: 0 30px 80px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.08); display: block; }
    .tile { width: 440px; height: 280px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px;
      background: radial-gradient(500px 300px at 50% 120%, rgba(99,102,241,.35), transparent 70%), #0f1117; }
    .tile p { color: #a3a9b8; font-size: 17px; letter-spacing: .2px; }
    .marquee { width: 1400px; height: 560px; display: flex; align-items: flex-start; gap: 48px; padding: 0 0 0 96px; overflow: hidden;
      background: radial-gradient(900px 500px at 80% 60%, rgba(99,102,241,.28), transparent 65%), #0f1117; }
    .marquee .copy { flex: 0 0 640px; padding-top: 96px; }
    .marquee h1 { font-size: 54px; line-height: 1.08; font-weight: 700; letter-spacing: -1.5px; margin: 34px 0 20px; }
    .marquee p { font-size: 22px; line-height: 1.45; color: #a3a9b8; max-width: 560px; }
    .marquee .shot { width: 400px; height: 720px; margin-top: 44px; border-radius: 14px; box-shadow: 0 30px 80px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.08); }
    .marquee .shot2 { width: 400px; height: 720px; margin-top: 150px; margin-left: -16px; border-radius: 14px; box-shadow: 0 30px 80px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.08); }
    .icon { width: 128px; height: 128px; display: flex; align-items: center; justify-content: center; background: transparent; }
  </style>`;

for (const f of frames) {
  const src = resolve(shots, f.file);
  if (!existsSync(src)) throw new Error(`${src} missing; run npm run screenshots first`);
  const img = readFileSync(src).toString('base64');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.setContent(`<!doctype html><html><head>${base}</head><body><div class="frame">
    <div class="copy">${mark}<h1>${f.title}</h1><p>${f.sub}</p></div>
    <img class="shot" src="data:image/png;base64,${img}">
  </div></body></html>`);
  const clip = { x: 0, y: 0, width: 1280, height: 800 };
  await page.screenshot({ path: resolve(out, 'screenshots', f.out), clip });
  await page.screenshot({ path: resolve(out, 'screenshots', f.out.replace(/.png$/, '.jpg')), type: 'jpeg', quality: 92, clip });
}

await page.setViewportSize({ width: 440, height: 280 });
await page.setContent(`<!doctype html><html><head>${base}</head><body><div class="tile">${logoDark}<p>Intercept, mock and modify any request. AI-first.</p></div></body></html>`);
await page.screenshot({ path: resolve(out, 'promo-small.png'), clip: { x: 0, y: 0, width: 440, height: 280 } });
await page.screenshot({ path: resolve(out, 'promo-small.jpg'), type: 'jpeg', quality: 92, clip: { x: 0, y: 0, width: 440, height: 280 } });

// marquee 1400x560
const traffic = readFileSync(resolve(shots, 'traffic.png')).toString('base64');
const rules = readFileSync(resolve(shots, 'rules.png')).toString('base64');
await page.setViewportSize({ width: 1400, height: 560 });
await page.setContent(`<!doctype html><html><head>${base}</head><body><div class="marquee">
  <div class="copy">${logoDark}<h1>Intercept, mock and modify any request.</h1><p>Full-payload traffic log, mock and patch rules, scenarios, and a local MCP server so your AI agent can mock for you.</p></div>
  <img class="shot" src="data:image/png;base64,${traffic}"><img class="shot2" src="data:image/png;base64,${rules}">
</div></body></html>`);
await page.screenshot({ path: resolve(out, 'promo-marquee.png'), clip: { x: 0, y: 0, width: 1400, height: 560 } });
await page.screenshot({ path: resolve(out, 'promo-marquee.jpg'), type: 'jpeg', quality: 92, clip: { x: 0, y: 0, width: 1400, height: 560 } });

// store icon 128x128: 96px mark centred with transparent padding
await page.setViewportSize({ width: 128, height: 128 });
await page.setContent(`<!doctype html><html><head>${base}<style>body{background:transparent}</style></head><body><div class="icon">${markBig}</div></body></html>`);
await page.screenshot({ path: resolve(out, 'icon-128.png'), omitBackground: true, clip: { x: 0, y: 0, width: 128, height: 128 } });

await browser.close();
console.log(`store assets → ${out}`);
