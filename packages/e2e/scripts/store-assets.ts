// Composes Chrome Web Store assets from the side-panel screenshots, the brand mark and the site's ink illustrations:
//   store/screenshots/*.png  1280x800 (store requires 1280x800 or 640x400), five scenes
//   store/promo-small.png    440x280 small promo tile
//   store/promo-marquee.png  1400x560 marquee promo tile
//   store/icon-128.png       128x128 store icon (96px mark + 16px transparent padding, per store guidance)
// Same visual system as site/index.html: white page, hairlines, one indigo accent, display + italic serif
// headlines, ink illustrations multiplied onto the page, dark panel screenshots framed with a 1px border.
// Usage: npx tsx scripts/store-assets.ts   (run `npm run screenshots` first; needs network for Google Fonts)
import { chromium, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..', '..');
const shots = resolve(root, 'screenshots');
const ink = resolve(root, 'site', 'assets', 'ink');
const out = resolve(root, 'store');
mkdirSync(resolve(out, 'screenshots'), { recursive: true });

const markBig = readFileSync(resolve(root, 'brand', 'mark.svg'), 'utf8').replace(/width="\d+" height="\d+"/, 'width="96" height="96"');

const png = (name: string) => {
  const src = resolve(shots, name);
  if (!existsSync(src)) throw new Error(`${src} missing; run npm run screenshots first`);
  return `data:image/png;base64,${readFileSync(src).toString('base64')}`;
};
const webp = (name: string) => `data:image/webp;base64,${readFileSync(resolve(ink, name)).toString('base64')}`;

const FONTS = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Instrument+Serif:ital@1&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap';

const symbol = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="mark-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c82ff"/><stop offset="1" stop-color="#4f46e5"/></linearGradient>
  <symbol id="mark" viewBox="0 0 128 128">
    <rect x="4" y="4" width="120" height="120" rx="30" fill="url(#mark-bg)"/>
    <path d="M22 84 H48" stroke="#fff" stroke-width="14" stroke-linecap="round" fill="none"/>
    <path d="M80 44 H106" stroke="#fff" stroke-width="14" stroke-linecap="round" fill="none"/>
    <path d="M48 84 L80 44" stroke="#c7d2fe" stroke-width="14" stroke-linecap="round" fill="none"/>
    <circle cx="64" cy="64" r="11" fill="#fff"/><circle cx="64" cy="64" r="5" fill="#4f46e5"/>
  </symbol></defs></svg>`;
const brand = (size = 28) => `<span class="brand" style="--s:${size}px"><svg><use href="#mark"/></svg><span>The Inter<b>vene</b></span></span>`;

const css = `
  :root { --bg:#fff; --bg-2:#f7f7f9; --fg:#111318; --muted:#5b6070; --faint:#8a8f9e; --line:#e6e7ec; --line-2:#d4d6de;
    --accent:#4f46e5; --accent-soft:#eef0ff; --ok:#0f7a5a; --warn:#a15c07; --bad:#c0264b; --code-bg:#111318; --code-fg:#e8e9ee; --code-muted:#9ba0b0;
    --display:"Bricolage Grotesque","Inter",system-ui,sans-serif; --serif:"Instrument Serif",Georgia,serif; --body:"Inter","Segoe UI",system-ui,sans-serif; --mono:"JetBrains Mono",ui-monospace,Consolas,monospace; }
  * { box-sizing: border-box; margin: 0; }
  body { background: var(--bg); color: var(--fg); font-family: var(--body); -webkit-font-smoothing: antialiased; }
  .frame { position: relative; overflow: hidden; background: var(--bg); }
  .frame.tint { background: var(--bg-2); }
  .shot { width: 1280px; height: 800px; }
  .top { position: absolute; left: 64px; right: 64px; top: 36px; display: flex; justify-content: space-between; align-items: center; font-size: 14px; color: var(--muted); }
  .top .tag { display: flex; gap: 18px; }
  .top .tag span::before { content: ""; display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: var(--accent); margin: 0 8px 2px 0; }
  .brand { display: inline-flex; align-items: center; gap: .55em; font-family: var(--display); font-weight: 700; font-size: calc(var(--s) * .72); color: var(--fg); }
  .brand svg { width: var(--s); height: var(--s); display: block; }
  .brand b { color: var(--accent); }
  .copy { position: absolute; left: 64px; top: 112px; width: 560px; display: grid; gap: 20px; align-content: start; }
  .eyebrow { font-size: 13px; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); font-weight: 600; }
  h1 { font-family: var(--display); font-weight: 800; font-size: 56px; line-height: .98; letter-spacing: -.025em; text-wrap: balance; }
  h1 em { font-family: var(--serif); font-style: italic; font-weight: 400; color: var(--accent); letter-spacing: 0; }
  .lede { font-size: 19px; line-height: 1.5; color: var(--muted); max-width: 500px; }
  .panel { position: absolute; left: 816px; top: 124px; width: 400px; border-radius: 14px; border: 1px solid var(--line-2); display: block; box-shadow: 0 30px 70px -30px rgba(17,19,24,.25); }
  .ink { position: absolute; mix-blend-mode: multiply; filter: brightness(1.07) contrast(1.1); pointer-events: none; }
  .props { position: absolute; left: 64px; width: 420px; display: grid; gap: 14px; }

  /* props ported from the site */
  .prompt { display: flex; align-items: center; gap: 12px; border: 1px solid var(--line-2); border-radius: 12px; padding: 13px 16px; background: var(--bg); font-family: var(--mono); font-size: 14px; }
  .prompt .pk { color: var(--accent); font-weight: 600; font-size: 10px; letter-spacing: .12em; text-transform: uppercase; }
  .prompt .caret { width: 2px; height: 16px; background: var(--accent); margin-left: 2px; }
  .benefits { position: absolute; left: 64px; top: 560px; width: 600px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 28px; }
  .benefit { padding-top: 16px; border-top: 2px solid var(--fg); display: grid; gap: 6px; }
  .benefit .big { font-family: var(--display); font-weight: 800; font-size: 26px; letter-spacing: -.03em; line-height: 1; }
  .benefit .big em { font-family: var(--serif); font-style: italic; font-weight: 400; color: var(--accent); }
  .benefit p { color: var(--muted); font-size: 13.5px; line-height: 1.4; }
  .checks { list-style: none; padding: 0; display: grid; gap: 12px; font-size: 16px; color: var(--muted); }
  .checks li { display: grid; grid-template-columns: 22px 1fr; gap: 8px; } .checks li::before { content: "✓"; color: var(--ok); font-weight: 700; }
  .rule { display: grid; gap: 6px; padding: 14px 0; border-top: 1px solid var(--line); }
  .rule .tagline { display: flex; gap: 10px; align-items: baseline; }
  .rule .t { font-family: var(--mono); font-size: 10.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--accent); }
  .rule h3 { font-family: var(--display); font-weight: 600; font-size: 16px; letter-spacing: -.01em; }
  .rule pre { background: var(--code-bg); color: var(--code-muted); border-radius: 10px; padding: 11px 14px; font: 12.5px/1.55 var(--mono); }
  .rule pre b { color: var(--code-fg); font-weight: 500; } .rule pre i { color: #34d399; font-style: normal; } .rule pre u { color: #a5aaff; text-decoration: none; }
  .seq { display: grid; gap: 6px; }
  .seq div { display: grid; grid-template-columns: 26px 1fr auto; gap: 8px; align-items: center; font: 12.5px var(--mono); color: var(--muted); }
  .seq div span:first-child { color: var(--faint); }
  .seq .st { padding: 2px 8px; border-radius: 999px; font-size: 10.5px; letter-spacing: .06em; text-transform: uppercase; font-weight: 600; border: 1px solid currentColor; }
  .seq .st.p { color: var(--warn); } .seq .st.c { color: var(--ok); }
  .scen { display: flex; flex-wrap: wrap; gap: 8px; }
  .scen span { display: inline-flex; align-items: center; gap: 8px; border: 1px solid var(--line-2); border-radius: 999px; padding: 7px 13px; font-size: 14px; color: var(--muted); background: var(--bg); }
  .scen span::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: var(--faint); }
  .scen span.on { border-color: var(--fg); color: var(--fg); } .scen span.on::before { background: var(--ok); }
  .tpl { display: flex; flex-wrap: wrap; gap: 8px; }
  .tpl code { font: 13px var(--mono); background: var(--accent-soft); color: var(--fg); padding: 4px 8px; border-radius: 6px; }
  .label { font-size: 11px; letter-spacing: .12em; text-transform: uppercase; color: var(--faint); font-weight: 600; }
  .cmd { display: flex; align-items: center; gap: 10px; background: var(--code-bg); color: var(--code-fg); border-radius: 10px; padding: 11px 14px; font: 12.5px var(--mono); white-space: nowrap; }
  .cmd .d { color: var(--code-muted); }
  .transcript { border-radius: 14px; padding: 16px 18px; font: 12.5px/1.6 var(--mono); display: grid; gap: 10px; background: var(--code-bg); color: var(--code-muted); }
  .transcript .h { font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: #6f7488; }
  .transcript .u { color: var(--code-fg); font-family: var(--body); font-size: 14px; } .transcript .u::before { content: "› "; color: #a5aaff; font-family: var(--mono); }
  .transcript .t { padding-left: 12px; border-left: 2px solid rgba(255,255,255,.14); display: grid; gap: 2px; }
  .transcript .t b { color: #34d399; font-weight: 500; } .transcript .t i { color: #fbbf24; font-style: normal; }

  /* promo tiles */
  .small { width: 440px; height: 280px; }
  .small .brand { position: absolute; left: 28px; top: 26px; }
  .small h2 { position: absolute; left: 28px; top: 92px; width: 250px; font-family: var(--display); font-weight: 800; font-size: 30px; line-height: 1; letter-spacing: -.025em; }
  .small h2 em { font-family: var(--serif); font-style: italic; font-weight: 400; color: var(--accent); letter-spacing: 0; }
  .small p { position: absolute; left: 28px; bottom: 26px; font-size: 12.5px; color: var(--muted); }
  .marquee { width: 1400px; height: 560px; }
  .marquee .copy { top: 96px; width: 600px; } .marquee h1 { font-size: 58px; } .marquee .lede { font-size: 20px; }
  .marquee .panel { left: 1064px; top: 84px; width: 336px; border-right: 0; border-radius: 14px 0 0 0; }
  .crop { position: absolute; left: 816px; top: 124px; width: 400px; height: 560px; overflow: hidden; border-radius: 14px; border: 1px solid var(--line-2); box-shadow: 0 30px 70px -30px rgba(17,19,24,.25); -webkit-mask-image: linear-gradient(#000 72%, transparent); mask-image: linear-gradient(#000 72%, transparent); }
  .crop img { width: 400px; display: block; }
  .icon { width: 128px; height: 128px; display: flex; align-items: center; justify-content: center; background: transparent; }
`;

const doc = (body: string) => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>${css}</style></head><body>${symbol}${body}</body></html>`;

async function render(page: Page, w: number, h: number, body: string, file: string, opts: { jpeg?: boolean; omitBackground?: boolean } = { jpeg: true }) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(doc(body), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  const clip = { x: 0, y: 0, width: w, height: h };
  await page.screenshot({ path: file, clip, omitBackground: opts.omitBackground });
  if (opts.jpeg) await page.screenshot({ path: file.replace(/\.png$/, '.jpg'), type: 'jpeg', quality: 92, clip });
}

const top = (right: string) => `<div class="top">${brand(28)}<div class="tag">${right}</div></div>`;
const tagline = '<span>Chrome extension</span><span>Local MCP server</span><span>Nothing leaves your machine</span>';

const scenes: Array<{ file: string; body: string; tint?: boolean }> = [
  {
    file: '1-hero.png',
    body: `${top(tagline)}
      <div class="copy" style="width:620px;top:118px;gap:24px">
        <span class="eyebrow">Stop waiting on the backend</span>
        <h1 style="font-size:64px">Put your app in <em>any state,</em><br>in seconds.</h1>
        <p class="lede">Mock, patch or replay any API response in Chrome, or ask your coding agent to over MCP. No tickets, no staging accounts.</p>
      </div>
      <div class="benefits">
        <div class="benefit"><div class="big">Days <em>→ seconds</em></div><p>Empty, erroring, enterprise, 10,000 rows. On demand.</p></div>
        <div class="benefit"><div class="big">0 <em>backend changes</em></div><p>Requests are answered before they leave the page.</p></div>
        <div class="benefit"><div class="big">1 <em>sentence</em></div><p>Or just ask Claude Code, Cursor or any MCP agent.</p></div>
      </div>
      <img class="ink" src="${webp('hero.webp')}" style="left:690px;top:70px;width:560px;height:560px">
      <div class="prompt" style="position:absolute;left:740px;top:640px;width:460px"><span class="pk">Ask</span><span>Show me this dashboard with zero projects</span><span class="caret"></span></div>`,
  },
  {
    file: '2-traffic.png',
    tint: true,
    body: `${top(tagline)}
      <div class="copy">
        <span class="eyebrow">Traffic log</span>
        <h1>Every request, <em>with its payloads.</em></h1>
        <p class="lede">Fetch, XHR and server-sent events for the tab you are on, with request and response bodies, headers and timing.</p>
      </div>
      <ul class="checks props" style="top:420px">
        <li>Click any row and turn it into a rule.</li>
        <li>Mocked and modified calls are tagged inline.</li>
        <li>Tokens and cookies are redacted before storage.</li>
        <li>The log clears when the browser restarts.</li>
      </ul>
      <img class="ink" src="${webp('qa.webp')}" style="left:430px;top:370px;width:440px;height:440px">
      <img class="panel" src="${png('traffic.png')}">`,
  },
  {
    file: '3-rules.png',
    body: `${top(tagline)}
      <div class="copy" style="width:520px">
        <span class="eyebrow">Rules</span>
        <h1>Four kinds of rule. <em>First match wins.</em></h1>
        <p class="lede">Anything that doesn't match passes straight through to the real network.</p>
      </div>
      <div class="props" style="top:386px;gap:0;width:400px">
        <div class="rule"><div class="tagline"><span class="t">mock</span><h3>Answer it yourself</h3></div><pre><b>GET /api/orders</b> → <i>200</i>  { <u>"orders"</u>: [], <u>"total"</u>: 0 }</pre></div>
        <div class="rule"><div class="tagline"><span class="t">modify</span><h3>Patch the real response</h3></div><pre><b>GET /api/me</b> → real, then <i>set</i> plan "enterprise"</pre></div>
        <div class="rule"><div class="tagline"><span class="t">sequence</span><h3>Nth call, Nth answer</h3></div>
          <div class="seq"><div><span>#1</span><span>GET /payments/pay_8f2</span><span class="st p">pending</span></div><div><span>#2</span><span>GET /payments/pay_8f2</span><span class="st p">pending</span></div><div><span>#3</span><span>GET /payments/pay_8f2</span><span class="st c">captured</span></div></div></div>
        <div class="rule"><div class="tagline"><span class="t">collection</span><h3>A whole fake REST or GraphQL resource, with state</h3></div></div>
      </div>
      <img class="ink" src="${webp('eng.webp')}" style="left:470px;top:400px;width:420px;height:420px">
      <div class="crop"><img src="${png('rules.png')}"></div>`,
  },
  {
    file: '4-scenarios.png',
    tint: true,
    body: `${top(tagline)}
      <div class="copy">
        <span class="eyebrow">Scenarios &amp; templates</span>
        <h1>Group rules. <em>Flip them together.</em></h1>
        <p class="lede">Switch "empty state" or "checkout 500" on with one toggle. Switch it off and the real API is back.</p>
      </div>
      <div class="props" style="top:400px;gap:26px">
        <div style="display:grid;gap:10px"><span class="label">Scenarios</span><div class="scen"><span class="on">Empty state</span><span>Checkout 500</span><span class="on">Acme on Enterprise</span><span>Slow network</span></div></div>
        <div style="display:grid;gap:10px"><span class="label">Templates, resolved per request</span><div class="tpl"><code>{{req.query.id}}</code><code>{{match.1}}</code><code>{{random.uuid}}</code><code>{{now.iso}}</code></div></div>
      </div>
      <img class="ink" src="${webp('pm.webp')}" style="left:440px;top:380px;width:440px;height:440px">
      <img class="panel" src="${png('rule-editor.png')}">`,
  },
  {
    file: '5-mcp.png',
    body: `${top(tagline)}
      <div class="copy" style="width:540px">
        <span class="eyebrow">AI-first</span>
        <h1>Describe the state. <em>Your agent builds it.</em></h1>
        <p class="lede">A local MCP server starts with the extension. Claude Code, Cursor or any MCP client reads the traffic, writes the rules and checks the result.</p>
      </div>
      <div class="props" style="top:426px;width:440px;gap:12px">
        <div class="cmd"><span class="d">$</span>npx the-intervene install</div>
        <div class="transcript">
          <span class="h">claude code · the-intervene</span>
          <div class="u">The orders page breaks on an empty list. Reproduce it.</div>
          <div class="t"><span><b>list_requests</b>  /api/orders → 200, 12 items</span><span><b>create_rule</b>  GET /api/orders → { orders: [] }</span><span><i>finding</i>  footer reads /api/orders/summary</span><span><b>create_rule</b>  /summary → { total: 0 }</span></div>
          <div class="u">That's the bug. Clean up.</div>
          <div class="t"><span><b>delete_scenario</b>  "Empty state" → 2 rules removed</span></div>
        </div>
      </div>
      <img class="ink" src="${webp('agent.webp')}" style="left:470px;top:400px;width:420px;height:420px">
      <img class="panel" src="${png('settings.png')}">`,
  },
];

const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage();

for (const s of scenes) {
  await render(page, 1280, 800, `<div class="frame shot${s.tint ? ' tint' : ''}">${s.body}</div>`, resolve(out, 'screenshots', s.file));
}

// small promo tile 440x280
await render(page, 440, 280, `<div class="frame small">
  ${brand(26)}
  <h2>Put your app in <em>any state,</em> in seconds.</h2>
  <p>Mock any request. Or ask your agent.</p>
  <img class="ink" src="${webp('hero.webp')}" style="left:236px;top:52px;width:240px;height:240px">
</div>`, resolve(out, 'promo-small.png'));

// marquee 1400x560
await render(page, 1400, 560, `<div class="frame marquee">
  <div class="top" style="top:32px;right:380px">${brand(28)}<div class="tag">${tagline}</div></div>
  <div class="copy">
    <h1>Stop waiting on the backend. <em>Put your app in any state, in seconds.</em></h1>
    <p class="lede">Mock, patch or replay any API response in Chrome, or let your coding agent do it over MCP.</p>
    <div class="prompt" style="width:470px;margin-top:10px"><span class="pk">Ask</span><span>Make checkout return a 500 on the second try</span><span class="caret"></span></div>
  </div>
  <img class="ink" src="${webp('hero.webp')}" style="left:640px;top:10px;width:520px;height:520px">
  <img class="panel" src="${png('traffic.png')}">
</div>`, resolve(out, 'promo-marquee.png'));

// store icon 128x128: 96px mark centred with transparent padding
await render(page, 128, 128, `<style>body{background:transparent}</style><div class="icon">${markBig}</div>`, resolve(out, 'icon-128.png'), { jpeg: false, omitBackground: true });

await browser.close();
console.log(`store assets → ${out}`);
