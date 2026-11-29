# Chrome Web Store listing copy

Paste-ready text for the developer dashboard. Assets come from `npm run screenshots && npm run store-assets`
(`store/screenshots/*.png`, five 1280×800 scenes in the site's visual system, `store/promo-small.png` at 440×280, `store/promo-marquee.png` at 1400×560, icon `packages/extension/public/icons/icon-128.png`);
the upload zip comes from `npm run build && npm run zip:first-upload` the first time, then `npm run zip` (`release/the-intervene-<version>[-first-upload].zip`).

## Store listing

**Name:** The Intervene

**Summary (≤132 chars):**
Intercept, mock and modify any request in Chrome. AI-first: a local MCP server lets coding agents mock for you.

**Category:** Developer Tools. **Language:** English.

**Description:**

The Intervene is a request interceptor for people who build and test web apps. Open the side panel on any page and you see every fetch, XHR and server-sent-events request the page makes, with request and response bodies, headers and timing. Click one and turn it into a rule.

Rules come in four kinds:
• Mock: answer the request yourself, no network involved.
• Modify: let the real request through and patch the response with JSON set/remove/merge/append operations.
• Sequence: return a different response on each call (pending → captured → failed) to test polling and retries.
• Collection: mock a whole REST or GraphQL resource with create, read, update and delete state that persists while you work.

Network rules rewrite headers, redirect or block at the browser's network layer, so they also apply to navigations, scripts and images. Scenarios group rules so you can toggle "empty state", "checkout 500" or "slow network" with one switch. Mock bodies accept placeholders such as {{req.query.id}}, {{match.1}}, {{random.uuid}} and {{now.iso}}, so responses can be dynamic without writing code.

AI-first: when the extension is enabled, Chrome starts a small MCP server on your own machine (127.0.0.1). Register it with Claude Code, Cursor or any MCP client and your agent can list the traffic a page produced, create and verify rules, and clean up afterwards. Every action in the side panel has a matching tool.

Everything stays on your computer. There are no accounts, no servers, no analytics and no remote code. The request log lives in your browser profile, is cleared on browser start, and credentials in URLs and headers are redacted before anything is stored. Hosts you list as paused are never touched.

The MCP server needs Node 22 or newer and a one-time `npx the-intervene install`. The extension works fully without it.

Source and documentation: https://github.com/vamsi-kodimela/intervene

## Privacy tab

**Single purpose description:**
Lets developers intercept, mock and modify the web requests made by pages they are testing, from the side panel or through a local MCP server used by AI coding agents.

**Permission justifications:**

- **Host permission (all http/https sites):** A request interceptor must run on whichever site the developer is testing, which cannot be known in advance. The content script only observes and answers requests according to rules the user created; the user can pause individual hosts or the whole extension.
- **storage / unlimitedStorage:** Rules, scenarios and settings live in chrome.storage.local. The request log, which includes response bodies up to a user-set cap, lives in IndexedDB and can exceed the default quota.
- **declarativeNetRequestWithHostAccess:** Header, redirect and block rules created by the user are applied as session rules at the network layer.
- **tabs:** To show which tab a logged request came from, filter the log to the current tab, and let MCP clients see the open tab URLs so an agent knows which origin to match.
- **sidePanel:** The whole user interface is a side panel.
- **nativeMessaging:** Starts the local MCP server (a Node process on 127.0.0.1) when the extension is enabled. The extension works without it.
- **alarms:** A one-minute alarm retries the native-messaging connection when the host is installed after the extension.

**Remote code:** No. All code ships in the package. Mock bodies use a placeholder syntax that is interpolated, never evaluated.

**Data usage:** The Web Store FAQ says data handled only locally must still be disclosed, so tick the
categories the request log actually touches, and nothing else:
- Authentication information (request bodies of login calls can contain credentials; headers and query strings are redacted, bodies are capped and stay on device)
- Web history (URLs of logged requests with the page URL and time, cleared on browser start)
- User activity (network monitoring is the extension's purpose)
- Website content (response bodies and headers)
Leave unticked: personally identifiable information, health, financial, personal communications, location.
Certify all three: not sold to third parties; not used or transferred for purposes unrelated to the single purpose; not used to determine creditworthiness or for lending.

**Privacy policy URL:** https://intervene.simplified.ninja/privacy (served from `site/privacy.html`; the GitHub Pages copy at https://vamsi-kodimela.github.io/intervene/privacy.html stays as a fallback).

## Distribution

Visibility **Unlisted** for the first upload; install from the store link, confirm the MCP host connects, then switch to **Public**.
The store rejects a `key` field, so `npm run zip` strips it. For the FIRST upload of the item use
`npm run zip:first-upload`: it adds `key.private.pem` to the zip root as `key.pem`, which is how the store
assigns the development id `bhjfjnjnpdjkklklicpccmemhkjcghfc` that the native-messaging host manifest pins.
Every later update uses the plain `npm run zip` artifact.
