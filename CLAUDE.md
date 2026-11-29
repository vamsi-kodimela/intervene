# The Intervene — working notes for agents

Chrome MV3 extension that intercepts, mocks and modifies requests, with an MCP server for agents.
Reference design: the Rewire spec (`C:\Users\vamsi\OneDrive\Desktop\REWIRE-SPEC.md`) for the MCP
host, native messaging, command layer and storage-is-truth model. The Intervene extends it with
full-payload logging, modify rules, templating, redirect/block, debugger deep mode and WebSocket/SSE.

Anything visual (site, store assets, video, social images, side panel) follows `docs/design.md`; read it before
touching copy, colours, type or illustrations, and update it in the same change if the system moves.

## Commands

```sh
npm install
npm test                                  # core unit tests (vitest)
npm run build                             # build extension to packages/extension/dist
npm run dev                               # watch build
npm run typecheck                         # all packages
npm run e2e                               # Playwright against the built extension (build first)
```

## Architecture rules (keep these true)

- `packages/core` is pure: no `chrome.*`, no DOM-only APIs beyond `URL`. Everything that decides
  behaviour (matching, dispatch, templating, patches, commands, normalisation) lives here with tests.
- Storage is the truth: `storage.local.state` (rules, scenarios, networkRules, settings) and
  `storage.local.collections`. The service worker is the only writer; every write goes through
  `applyCommand` inside the serialised queue (`background/queue.ts`). The side panel never writes
  storage directly; it sends `{t:'cmd'}` messages. The MCP host will do the same over native messaging.
- The injected script (MAIN world, `document_start`) must stay small (budget 120 KB, enforced by the
  build) and must never import UI or schema libraries.
- Fail open: an invalid pattern, exhausted sequence, missing scenario, or missing state all pass the
  request through to the network.
- Forward-only schema: new stored fields are optional with documented defaults; readers tolerate
  unknown fields; import never invents keys that were absent.
- Request log lives in IndexedDB (`background/logdb.ts`), cleared on browser startup; URLs and
  secret headers are redacted before entries leave the page.

## Build order (status)

1. Shared core — done.
2. Extension skeleton: patch engine, bridge, worker, IndexedDB log, side panel — done, e2e-tested.
3. MCP host (`packages/host`): Chrome spawns it over native messaging when the extension starts;
   stateless streamable HTTP on 127.0.0.1:7411 (scans to 7420), no auth header (loopback bind + Host check + refusing requests with an Origin header),
   one tool per command; `the-intervene install|uninstall|status` writes the Windows registry keys or the
   POSIX NativeMessagingHosts manifests — done, e2e-tested (`tests/mcp.spec.ts` needs the host installed).
4. DNR header/redirect/block — core + worker sync done; UI done.
5. Collections, sequences, scenarios, modify, templating — done.
6. Debugger deep mode (per-tab `chrome.debugger` Fetch domain).
7. WebSocket and SSE (WebSocket patch; SSE already logged as `sse`).
8. Agent skill for install + mocking; docs.
