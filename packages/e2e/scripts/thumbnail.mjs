// Renders the YouTube thumbnail (1280x720, light and dark) into release/. Usage: npm run video:thumbnail
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..').replace(/\/g, '/');
const hero = `data:image/webp;base64,${readFileSync(`${root}/site/assets/ink/hero.webp`).toString('base64')}`;
const FONTS = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=Instrument+Serif:ital@1&family=Inter:wght@500;600&display=swap';
const mark = `<svg viewBox="0 0 128 128" width="44" height="44"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c82ff"/><stop offset="1" stop-color="#4f46e5"/></linearGradient></defs><rect x="4" y="4" width="120" height="120" rx="30" fill="url(#g)"/><path d="M22 84 H48" stroke="#fff" stroke-width="14" stroke-linecap="round" fill="none"/><path d="M80 44 H106" stroke="#fff" stroke-width="14" stroke-linecap="round" fill="none"/><path d="M48 84 L80 44" stroke="#c7d2fe" stroke-width="14" stroke-linecap="round" fill="none"/><circle cx="64" cy="64" r="11" fill="#fff"/><circle cx="64" cy="64" r="5" fill="#4f46e5"/></svg>`;
const chrome = `<span class="chrome"><span class="ring"></span><span class="dot"></span></span>`;
const page = (dark) => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>
  :root { --bg:${dark ? '#0f1116' : '#fff'}; --fg:${dark ? '#eceef4' : '#111318'}; --muted:${dark ? '#a2a7b8' : '#5b6070'}; --line:${dark ? '#2f3340' : '#d4d6de'}; --accent:${dark ? '#8b90ff' : '#4f46e5'}; }
  * { box-sizing:border-box; margin:0 }
  body { width:1280px; height:720px; overflow:hidden; background:var(--bg); color:var(--fg); font-family:Inter,system-ui,sans-serif; -webkit-font-smoothing:antialiased; position:relative }
  .brand { position:absolute; left:56px; top:44px; display:flex; align-items:center; gap:14px; font:800 30px "Bricolage Grotesque"; letter-spacing:-.02em }
  .brand b { color:var(--accent) }
  h1 { position:absolute; left:56px; top:132px; width:760px; font:800 108px/0.92 "Bricolage Grotesque"; letter-spacing:-.035em }
  h1 em { display:block; margin-top:10px; font:italic 400 100px/0.92 "Instrument Serif"; color:var(--accent); letter-spacing:0 }
  .ink { position:absolute; right:-20px; bottom:-30px; width:640px; height:640px; mix-blend-mode:${dark ? 'screen' : 'multiply'}; filter:${dark ? 'invert(1) hue-rotate(180deg) ' : ''}brightness(1.07) contrast(1.1) }
  .badge { position:absolute; left:56px; bottom:48px; display:inline-flex; align-items:center; gap:14px; border:2px solid var(--line); border-radius:999px; padding:14px 26px 14px 16px; font:600 26px Inter; color:var(--fg); background:var(--bg) }
  .chrome { position:relative; width:36px; height:36px; display:block }
  .chrome .ring { position:absolute; inset:0; border-radius:50%; background:conic-gradient(from -30deg, #ea4335 0 120deg, #fbbc05 120deg 240deg, #34a853 240deg 360deg) }
  .chrome .dot { position:absolute; inset:9px; border-radius:50%; background:#4285f4; box-shadow:0 0 0 4px #fff }
</style></head><body>
  <div class="brand">${mark}<span>The Inter<b>vene</b></span></div>
  <h1>Stop waiting on the backend.<em>Any state. Seconds.</em></h1>
  <img class="ink" src="${hero}">
  <div class="badge">${chrome}Free Chrome extension</div>
</body></html>`;
const browser = await chromium.launch({ channel: 'chromium' });
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
for (const [name, dark] of [['the-intervene-launch-thumbnail', false], ['the-intervene-launch-thumbnail-dark', true]]) {
  await p.setContent(page(dark), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150);
  await p.screenshot({ path: `${root}/release/${name}.png` });
  await p.screenshot({ path: `${root}/release/${name}.jpg`, type: 'jpeg', quality: 92 });
}
await browser.close();
