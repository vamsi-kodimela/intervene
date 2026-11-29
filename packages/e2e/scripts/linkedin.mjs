// Renders the LinkedIn launch images into release/: a 1200x1200 square (most feed space) and a 1200x627 landscape.
// Same visual system as site/index.html and the store tiles. Usage: npm run social:linkedin  (needs network for Google Fonts)
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const hero = `data:image/webp;base64,${readFileSync(`${root}/site/assets/ink/hero.webp`).toString('base64')}`;
const agent = `data:image/webp;base64,${readFileSync(`${root}/site/assets/ink/agent.webp`).toString('base64')}`;
const FONTS = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Instrument+Serif:ital@1&family=Inter:wght@500;600&family=JetBrains+Mono:wght@500&display=swap';
const mark = (s) => `<svg viewBox="0 0 128 128" width="${s}" height="${s}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c82ff"/><stop offset="1" stop-color="#4f46e5"/></linearGradient></defs><rect x="4" y="4" width="120" height="120" rx="30" fill="url(#g)"/><path d="M22 84 H48" stroke="#fff" stroke-width="14" stroke-linecap="round" fill="none"/><path d="M80 44 H106" stroke="#fff" stroke-width="14" stroke-linecap="round" fill="none"/><path d="M48 84 L80 44" stroke="#c7d2fe" stroke-width="14" stroke-linecap="round" fill="none"/><circle cx="64" cy="64" r="11" fill="#fff"/><circle cx="64" cy="64" r="5" fill="#4f46e5"/></svg>`;
const chrome = `<span class="chrome"><span class="ring"></span><span class="dot"></span></span>`;

const css = `
  :root { --bg:#fff; --fg:#111318; --muted:#5b6070; --faint:#8a8f9e; --line:#e6e7ec; --line-2:#d4d6de; --accent:#4f46e5; --accent-soft:#eef0ff;
    --display:"Bricolage Grotesque",Inter,system-ui,sans-serif; --serif:"Instrument Serif",Georgia,serif; --body:Inter,system-ui,sans-serif; --mono:"JetBrains Mono",ui-monospace,Consolas,monospace }
  * { box-sizing:border-box; margin:0 }
  body { overflow:hidden; background:var(--bg); color:var(--fg); font-family:var(--body); -webkit-font-smoothing:antialiased; position:relative }
  .brand { position:absolute; display:flex; align-items:center; gap:14px; font:800 30px var(--display); letter-spacing:-.02em }
  .brand b { color:var(--accent) }
  .live { position:absolute; display:inline-flex; align-items:center; gap:12px; border:2px solid var(--line-2); border-radius:999px; padding:10px 20px 10px 12px; font:600 18px var(--body); background:var(--bg) }
  .chrome { position:relative; width:28px; height:28px; display:block }
  .chrome .ring { position:absolute; inset:0; border-radius:50%; background:conic-gradient(from -30deg, #ea4335 0 120deg, #fbbc05 120deg 240deg, #34a853 240deg 360deg) }
  .chrome .dot { position:absolute; inset:7px; border-radius:50%; background:#4285f4; box-shadow:0 0 0 3px #fff }
  .eyebrow { position:absolute; font:600 15px var(--body); letter-spacing:.14em; text-transform:uppercase; color:var(--accent) }
  h1 { position:absolute; font:800 100px/0.92 var(--display); letter-spacing:-.035em }
  h1 em { display:block; margin-top:14px; font:italic 400 92px/0.95 var(--serif); color:var(--accent); letter-spacing:0 }
  .ink { position:absolute; mix-blend-mode:multiply; filter:brightness(1.07) contrast(1.1) }
  .kinds { position:absolute; display:flex; gap:10px; flex-wrap:wrap }
  .kinds span { border:1.5px solid var(--line-2); border-radius:999px; padding:9px 16px; font:600 17px var(--body); color:var(--fg); background:var(--bg) }
  .kinds span::before { content:""; display:inline-block; width:8px; height:8px; border-radius:50%; background:var(--accent); margin:0 10px 2px 0 }
  .prompt { position:absolute; display:flex; align-items:center; gap:14px; border:1.5px solid var(--line-2); border-radius:14px; padding:16px 20px; background:var(--bg); font:500 18px var(--mono); box-shadow:0 24px 50px -30px rgba(17,19,24,.35) }
  .prompt .pk { color:var(--accent); font:600 11px var(--mono); letter-spacing:.12em; text-transform:uppercase }
  .prompt .caret { width:2px; height:20px; background:var(--accent); margin-left:2px }
  .cmd { position:absolute; display:flex; gap:12px; align-items:center; background:#111318; color:#e8e9ee; border-radius:12px; padding:14px 18px; font:500 17px var(--mono); white-space:nowrap }
  .cmd .d { color:#9ba0b0 }
  .transcript { position:absolute; border-radius:18px; padding:22px 26px; font:500 16.5px/1.65 var(--mono); display:grid; gap:12px; background:#111318; color:#9ba0b0; box-shadow:0 40px 80px -40px rgba(17,19,24,.5) }
  .transcript .h { font-size:11px; letter-spacing:.12em; text-transform:uppercase; color:#6f7488 }
  .transcript .u { color:#e8e9ee; font:500 19px/1.4 var(--body) } .transcript .u::before { content:"› "; color:#a5aaff; font-family:var(--mono) }
  .transcript .t { padding-left:14px; border-left:2px solid rgba(255,255,255,.14); display:grid; gap:3px }
  .transcript .t b { color:#34d399; font-weight:500 } .transcript .t i { color:#fbbf24; font-style:normal } .transcript .t u { color:#a5aaff; text-decoration:none }
  .col { position:absolute; display:grid; gap:0; align-content:start }
  .col .label { font:600 12px var(--body); letter-spacing:.14em; text-transform:uppercase; color:var(--faint); padding-bottom:12px; border-bottom:2px solid var(--fg); display:flex; justify-content:space-between; align-items:center }
  .col .label b { color:var(--fg) }
  .rule { display:grid; gap:7px; padding:15px 0; border-bottom:1px solid var(--line) }
  .rule .tl { display:flex; gap:10px; align-items:baseline }
  .rule .t { font:500 11px var(--mono); letter-spacing:.08em; text-transform:uppercase; color:var(--accent); min-width:86px }
  .rule h3 { font:600 18px var(--display); letter-spacing:-.01em }
  .rule pre { font:500 14px/1.5 var(--mono); color:var(--muted); white-space:pre-wrap; padding-left:96px }
  .rule pre b { color:var(--fg); font-weight:500 } .rule pre i { color:#0f7a5a; font-style:normal }
  .scen { display:flex; flex-wrap:wrap; gap:8px; padding-top:14px }
  .scen span { display:inline-flex; align-items:center; gap:8px; border:1.5px solid var(--line-2); border-radius:999px; padding:7px 13px; font:500 14px var(--body); color:var(--muted); background:var(--bg) }
  .scen span::before { content:""; width:7px; height:7px; border-radius:50%; background:var(--faint) }
  .scen span.on { border-color:var(--fg); color:var(--fg) } .scen span.on::before { background:#0f7a5a }
  .foot { position:absolute; left:64px; right:64px; display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--line); padding-top:22px; font:500 17px var(--body); color:var(--muted) }
  .foot .tags { display:flex; gap:22px } .foot .tags span::before { content:""; display:inline-block; width:6px; height:6px; border-radius:50%; background:var(--accent); margin:0 9px 3px 0 }
  .foot .url { font:600 18px var(--body); color:var(--fg) }
`;
const doc = (w, h, body) => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>${css} body{width:${w}px;height:${h}px}</style></head><body>${body}</body></html>`;

const square = doc(1200, 1200, `
  <div class="brand" style="left:64px;top:56px">${mark(44)}<span>The Inter<b>vene</b></span></div>
  <div class="live" style="right:64px;top:50px">${chrome}Now on the Chrome Web Store</div>
  <span class="eyebrow" style="left:64px;top:176px">Free · Open source · Chrome extension + MCP server for coding agents</span>
  <h1 style="left:60px;top:210px;width:900px;font-size:96px">Stop waiting on the backend.<em style="font-size:88px;margin-top:12px">Put your app in any state, in seconds.</em></h1>
  <div class="kinds" style="left:64px;top:578px;width:560px"><span>Mock</span><span>Modify</span><span>Sequence</span><span>Collection</span><span>Scenarios</span><span>MCP server</span></div>
  <img class="ink" src="${hero}" style="right:10px;top:560px;width:500px;height:500px">
  <div class="prompt" style="left:64px;top:688px;width:620px"><span class="pk">Ask</span><span>Show me this dashboard with zero projects</span><span class="caret"></span></div>
  <div class="transcript" style="left:64px;top:758px;width:620px;padding:14px 20px;font-size:13.5px;gap:6px;border-radius:14px;line-height:1.55">
    <span class="h">claude code · the-intervene · mcp</span>
    <div class="u" style="font-size:16px">The orders page breaks on an empty list. Reproduce it.</div>
    <div class="t"><span><b>list_requests</b>  /api/orders → 200, 12 items</span><span><b>create_rule</b>  GET /api/orders → { orders: [] }</span><span><u>verified</u>  1 hit, footer shows "0 orders"</span></div>
    <div class="u" style="font-size:16px">That's the bug. Clean up.</div>
    <div class="t"><span><b>delete_scenario</b>  "Empty state" → rule removed</span></div>
  </div>
  <div class="cmd" style="left:64px;top:1000px;font-size:14px;padding:12px 16px"><span class="d">$</span>npx the-intervene install</div>
  <div class="cmd" style="left:340px;top:1000px;font-size:12.5px;padding:12px 16px"><span class="d">$</span>claude mcp add --transport http intervene http://127.0.0.1:7411/mcp</div>
  <div class="foot" style="bottom:56px;white-space:nowrap"><div class="tags"><span>Local MCP server</span><span>Claude Code · Cursor · any MCP client</span><span>Nothing leaves your machine</span></div><span class="url">intervene.simplified.ninja</span></div>
`);

const wide = doc(1200, 627, `
  <div class="brand" style="left:56px;top:40px;font-size:26px">${mark(38)}<span>The Inter<b>vene</b></span></div>
  <div class="live" style="right:56px;top:36px;font-size:16px">${chrome}Now on the Chrome Web Store</div>
  <h1 style="left:52px;top:112px;width:680px;font-size:66px;line-height:.92">Stop waiting on the backend.<em style="font-size:50px;margin-top:10px;line-height:.95">Any state. Seconds. Or ask your agent.</em></h1>
  <div class="kinds" style="left:56px;top:304px;width:620px"><span>Mock</span><span>Modify</span><span>Sequence</span><span>Collection</span></div>
  <div class="col" style="left:56px;top:368px;width:620px">
    <div class="label" style="font-size:11px;padding-bottom:8px"><span>Or ask your agent · <b>local MCP server</b></span><span>Claude Code · Cursor</span></div>
    <div class="transcript" style="position:static;margin-top:10px;padding:12px 16px;font-size:13px;gap:6px;border-radius:12px">
      <div class="u" style="font-size:14px">The orders page breaks on an empty list. Reproduce it.</div>
      <div class="t"><span><b>list_requests</b>  /api/orders → 200, 12 items</span><span><b>create_rule</b>  GET /api/orders → { orders: [] }   <u>verified</u>  shows 0 orders</span></div>
    </div>
  </div>
  <img class="ink" src="${agent}" style="right:-20px;top:70px;width:470px;height:470px">
  <div class="foot" style="bottom:36px;padding-top:16px;font-size:15px"><div class="tags"><span>Free, open source</span><span>Every panel action is an MCP tool</span><span>Nothing leaves your machine</span></div><span class="url" style="font-size:16px">intervene.simplified.ninja</span></div>
`);

const browser = await chromium.launch({ channel: 'chromium' });
for (const [name, w, h, html] of [['the-intervene-linkedin-square', 1200, 1200, square], ['the-intervene-linkedin-wide', 1200, 627, wide]]) {
  const p = await browser.newPage({ viewport: { width: w, height: h } });
  await p.setContent(html, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150);
  await p.screenshot({ path: `${root}/release/${name}.png` });
  await p.screenshot({ path: `${root}/release/${name}.jpg`, type: 'jpeg', quality: 92 });
  await p.close();
}
await browser.close();
console.log(`linkedin images -> ${root}/release`);
