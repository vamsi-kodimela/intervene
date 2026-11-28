# The Intervene — future plan

Research-backed roadmap, written 2026-11-28. Derived from a multi-source deep-research pass
(25 sources fetched, 120 claims extracted, 25 adversarially verified, 17 confirmed) plus an audit
of the current codebase. Each item names the demand signal, the persona it serves, rough
complexity against the MV3 + MCP architecture, and whether competitors already ship it.

## Where we stand

Already shipped: mock, modify (JSON patches), sequences, stateful REST/GraphQL collections,
DNR network rules (headers, redirect, block), scenarios, full-payload redacted log, templating,
import/export, side panel, MCP server with one tool per command. The traffic log already offers
**Mock** and **Modify** on each row; rules already carry a fixed `delayMs`; the log can be
filtered by `tabId`.

Not shipped: bulk mocking from the log, HAR import/export, test-fixture export, tab- or
origin-scoped rules, a read-only MCP mode, debugger deep mode, WebSocket/SSE interception.

## The three levers

### 1. Close the traffic-to-rule loop

Chrome DevTools (right-click a Network row → Override content / headers), Requestly (right-click a
traffic row → Redirect / Modify Header / Delay) and Chrome's DevTools MCP ("select a failing request
and ask your coding agent to investigate it") all start the workflow from the log, not from a blank
editor. This is table stakes. We have the start of it; finish it.

- Per-row actions beyond Mock/Modify: **Block**, **Redirect**, **Add to scenario**, **Delay**.
- An MCP tool (or resource) that returns a logged request as a ready-to-submit `create_rule`
  payload, so an agent can go from "this call failed" to "mock it" in one step.
- Mark log rows that a rule answered, with a link back to the rule (hit feedback loop).

Persona: frontend dev, QA, support engineer reproducing a bug. Complexity: low; the log already
holds full redacted payloads. Competitors: all have a form of it, but DevTools overrides are static
files with no matching, sequencing or templating, which is where we are richer.

Sources: https://developer.chrome.com/docs/devtools/overrides ·
https://developer.chrome.com/blog/chrome-devtools-mcp-debug-your-browser-session ·
https://docs.requestly.com/guides/inspect-traffic-and-apply-modifications-from-chrome-devtools-using-requestly

### 2. Record-and-replay, browser-native

Requestly documents "Create Mocks from this Session" (REST and GraphQL payload filtering, match on
full URL / path / path + query, generates a set of enabled Modify Response rules) and HAR
import/export, but every one of those pages says **Desktop App only**, and the bulk guide admits
"the current system can't handle the large volume of rules created in bulk". The MSW ecosystem
already generates handlers from HAR and OpenAPI (`@msw/source`, v0.7.0, MIT, actively maintained).

A free Chrome extension that does this natively is a differentiator, not a catch-up feature.

- Multi-select in the log → generate a **scenario** of mock rules, with a match-granularity
  chooser (full URL, path, path + query) and GraphQL `operationName` filtering.
- **HAR 1.2 export** of the log (or a filtered slice of it); **HAR import** into mock rules.
  Import must respect redaction and the forward-only schema (never invent absent keys).
- **Export as tests**: selected requests or a scenario → MSW handlers, Playwright `page.route`
  fixtures, or a HAR that feeds `@msw/source`. Pure exporter in `packages/core`, surfaced as a
  side-panel "Export as…" action and an MCP tool (`export_requests`, `format: har|msw|playwright`).

Persona: QA building regression fixtures, sales engineers freezing a demo, support reproducing
flaky backends, agents asked to "write a test that reproduces this". Complexity: medium.
Competitors: Requestly (Desktop only, HAR/.rqly only); no extension interceptor emits MSW or
Playwright code.

Sources: https://interceptor-docs.requestly.com/guides/record-and-mock-flaky-apis-in-bulk ·
https://interceptor-docs.requestly.com/sessions/record-api-sessions.md ·
https://interceptor-docs.requestly.com/sessions/import-view-har-file.md ·
https://github.com/mswjs/source

### 3. Shape the MCP surface like Playwright MCP

Playwright MCP is the best-documented reference design for agent-facing network tools:

- a compact numbered request list, filtered by URL regexp, with successful static resources
  hidden by default ("14 static requests not shown");
- a drill-down tool that fetches **one part** (request headers, request body, response headers,
  response body) of **one request** by index, writing binary bodies to a file instead of context;
- a single `browser_route` tool covering mock, error simulation, block and header rewrite;
- inspection always on; **mutating tools gated behind an opt-in capability**.

Also: Google's `chrome-devtools-mcp` needed `--autoConnect` (Dec 2025, "many of our users have
been asking for", issue #140) to reach the signed-in session, and it still requires Chrome 144+,
remote debugging enabled, a permission dialog, an "automated test software" banner and grants the
agent the whole profile. The Intervene already lives in the live session with none of that.
That is a positioning message: *no debugging port, no banner, scoped to network*.

Changes:

- `list_requests`: hide static resources by default, add a URL regexp filter, stable indexes,
  a `part` selector on `get_request`, and file output for large or binary bodies.
- Consider one `intervene_route`-style convenience tool over the fine-grained commands.
- A read-only / mutating capability split: an agent cannot change rules unless the user opts in.
- Keep deep mode per-tab and opt-in, because `chrome.debugger` triggers the same banner.

Persona: agent users in Claude Code, Cursor, Copilot. Complexity: low to medium. Competitors:
DevTools MCP lists requests but cannot mock; Playwright MCP mocks but only in its own browser.

Sources: https://playwright.dev/mcp/tools/network-mocking · https://playwright.dev/mcp/capabilities ·
https://github.com/ChromeDevTools/chrome-devtools-mcp/issues/140

## Supporting findings

**MV3 limits bind everyone; be honest about them.** Requestly's migration (issue #1690) shows DNR
matches only host or full URL (their "Path" operand was deprecated), scopes only by initiator
domain (their "Page URL" filter became "Page Domain contains"), regex is RE2 with no lookaround
and a 2 KB compiled-rule limit ("no solution"), and in-extension body modification works only for
XHR/fetch, not HTML/CSS/static files.

- Validate patterns at save time and show the RE2 / 2 KB error, instead of failing open silently.
- Say "fetch/XHR only" in the rule editor and docs.
- Per-tab and per-origin scoping via DNR **session rules with `tabIds`** is feasible and something
  Requestly's extension does not offer.
- Debugger deep mode is the justified route to documents, scripts, CSS and full page-URL conditions.

Sources: https://github.com/requestly/requestly/issues/1690 ·
https://github.com/requestly/requestly/issues/1863 ·
https://interceptor-docs.requestly.com/troubleshoot/http-rules/rules-not-working

**Distribution-based latency.** WireMock (lognormal with median/sigma since 3.13, uniform with
bounds), Hoverfly and MockServer all sample delays from a distribution to simulate long tails. We
have fixed `delayMs`; add `uniform` and `lognormal` modes and a failure-rate knob as optional
schema fields. Cheap chaos testing for loading states, skeletons, races and timeouts.

Sources: https://wiremock.org/docs/simulating-faults/ · https://docs.hoverfly.io/

**Market wedge (medium confidence).** Requestly, now BrowserStack, shows no free tier on its main
pricing page: Team $10/user/month annual, Team Pro $15, Enterprise, with HTTP Rules split onto a
separate page that appears to keep a ~5-rule free tier. People pay for team sharing, workspaces and
Desktop sessions. Our message: **unlimited rules, no login, your traffic never leaves the
machine.** Make the export format stable and diff-friendly (sorted keys, one rule per block) so
rule packs can live in a repo and be shared with `import_state` and no account.

Sources: https://requestly.com/pricing/ · https://app.requestly.io/pricing

## Roadmap

### Quick wins (days each)

- [ ] Block, Redirect, Add-to-scenario and Delay actions on traffic rows.
- [ ] Mark rows a rule answered; link to the rule.
- [ ] MCP tool that returns a log entry as a prefilled `create_rule` payload.
- [ ] `list_requests`: hide static resources by default, URL regexp filter, stable indexes.
- [ ] `get_request`: `part` selector; large/binary bodies written to a file, path returned.
- [ ] Save-time RE2 / 2 KB regex validation with a visible error; fetch/XHR-only notice.
- [ ] `uniform` and `lognormal` delay modes alongside fixed `delayMs`.
- [ ] Diff-friendly export format (sorted keys, stable ordering).
- [ ] Site and store copy: "no debugging port, no banner, no login, local only".

### Medium (weeks each)

- [ ] Multi-select log → scenario of mock rules (full URL / path / path + query; GraphQL
      `operationName` filter).
- [ ] HAR 1.2 export; HAR import into mock rules, redaction-aware.
- [ ] Export as MSW handlers / Playwright `page.route` fixtures (side panel + MCP).
- [ ] Per-tab and per-origin rule scoping via DNR session rules with `tabIds`.
- [ ] Read-only vs mutating MCP capability split, opt-in from Settings.
- [ ] Optional `intervene_route` convenience tool.

### Big bets (months each)

- [ ] Debugger deep mode (build-order step 6): HTML/CSS/script modification, page-URL conditions,
      per-tab, opt-in.
- [ ] WebSocket and SSE interception (build-order step 7).
- [ ] OpenAPI / GraphQL schema → mock collection generation.
- [ ] Published agent skill: "reproduce this bug from the log, then write the test" (step 8).

## Open questions

- What do Chrome Web Store reviews of Requestly, ModHeader and Tweak actually complain about, and
  do users prefer a side panel or a DevTools panel? No verified evidence survived for this angle.
- Does Requestly's extension itself offer any recording or bulk mocking today? The safe statement
  is "documented as Desktop-only", not "absent from the extension".
- How are agent-native devtools discovered (MCP registries, Hacker News, Product Hunt), and would a
  published Claude Code / Cursor skill materially drive installs?

## Research caveats

Verified coverage concentrates on Requestly, Chrome DevTools, Playwright MCP, MSW and WireMock.
Nothing verified survived for ModHeader, Tweak, Resource Override, Mockoon, Proxyman, Charles,
HTTP Toolkit, Postman mocks or Beeceptor; those angles are unaddressed, not negative. Refuted and
therefore not asserted here: that Requestly gates MCP behind a paid tier; that Requestly's
extension has no recording at all; that Requestly rules fail mostly due to permissions or
refresh. Pricing was checked 2026-11-28 and changes often. Several Requestly doc URLs have moved to
interceptor-docs.requestly.com.
