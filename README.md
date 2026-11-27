<p align="center">
  <img src="brand/png/logo-light.png#gh-light-mode-only" alt="The Intervene" width="420">
  <img src="brand/png/logo-dark.png#gh-dark-mode-only" alt="The Intervene" width="420">
</p>

**The Intervene.** Intercept, mock and modify any request in Chrome, with an MCP server so AI agents can do it for you.

Website: https://vamsi-kodimela.github.io/intervene/ (source in `site/`, deployed to GitHub Pages on push). The live page is a coming-soon page until the Chrome Web Store listing is approved; the full launch page is at `site/preview.html`.

Brand assets live in `brand/` (`mark.svg`, `logo.svg`, `logo-dark.svg`); `npm run brand` re-renders the extension icons and PNG previews from them.

- **Mock** a response, **modify** the real one with JSON patches, play a **sequence** of responses, or mock a whole stateful **collection** (REST or GraphQL).
- **Network rules** rewrite headers, redirect or block at the browser's network layer (navigations, scripts, images too).
- **Scenarios** group rules and toggle together ("empty state", "checkout 500", "slow network").
- A **request log** with full request and response payloads, redacted of credentials, scoped to the browser session.
- **MCP server** started with the extension: agents list traffic, create rules, verify hits, and clean up. Every side-panel action has a tool.

## Layout

| Package | What |
|---|---|
| `packages/core` | Pure data model, matcher, engine, templating, command layer. No browser APIs. Unit-tested. |
| `packages/extension` | MV3 extension: page-world patch (`injected`), bridge (`content`), service worker (`background`), side panel (`sidepanel`). |
| `packages/e2e` | Playwright tests against the built extension in a real Chromium. |

## Develop

```sh
npm install
npm test                 # core unit tests
npm run build            # builds packages/extension/dist
npm run dev              # watch build
```

Load `packages/extension/dist` via `chrome://extensions` → Developer mode → Load unpacked. The extension id is pinned by `packages/extension/key.json`.

## MCP server

The MCP server is a Node host that Chrome starts over native messaging the moment the extension is
enabled, and stops when the extension goes away. Nothing to run by hand. Install the registration once:

```sh
npm run install:host        # or, once published: npx the-intervene install
```

Then reload the extension. The side panel → Settings shows the registration command, for example:

```sh
claude mcp add --transport http intervene http://127.0.0.1:7411/mcp
```

No credential is needed: the endpoint binds to loopback only, checks the Host header, and refuses browser-originated requests.
`node packages/host/dist/cli.js status` tells you whether the endpoint is up. Logs: `~/.intervene/host.log`.

Tools: `intervene_status`, `list_tabs`, `list_rules`, `get_rule`, `create_rule`, `update_rule`, `delete_rule`,
`delete_all_rules`, `list_scenarios`, `upsert_scenario`, `delete_scenario`, `list_network_rules`,
`create_network_rule`, `update_network_rule`, `delete_network_rule`, `get_collection_data`,
`set_collection_data`, `reset_collection_data`, `list_requests`, `get_request`, `clear_requests`,
`get_settings`, `update_settings`, `export_state`, `import_state`.

## Rule templating

Bodies may contain placeholders, resolved per request without executing code:

```
{{req.method}} {{req.url}} {{req.path}} {{req.host}} {{req.query.id}} {{req.header.x-id}}
{{req.body}} {{req.body.user.name}} {{match.1}} (regex capture)
{{res.status}} {{res.body.items.0.id}} (modify rules)
{{now}} {{now.iso}} {{now.unix}} {{seq.count}}
{{random.uuid}} {{random.int:1:100}} {{random.float}} {{random.bool}} {{random.name}} {{random.email}} {{random.word}}
```
