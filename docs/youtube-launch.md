# YouTube launch video metadata

Paste-ready for YouTube Studio. The file is `release/the-intervene-launch.mp4` (1080p, 30 fps, 78 s, rendered by
`npm run video:render`). Chapter times come from the scene lengths in `packages/video/src/scenes.ts`.

## Title (pick one, ≤ 70 characters shows in full)

1. The Intervene: put your web app in any state, in seconds
2. Stop waiting on the backend. Mock any API in Chrome, or ask your AI agent to.
3. Mock, patch and replay any API response in Chrome | The Intervene

## Description

```
Stop waiting on the backend. The Intervene is a free Chrome extension that lets you mock, patch or replay any API response your web app makes, in seconds. Empty states, error pages, enterprise plans, 10,000 rows: reach any state on demand, with zero backend changes. Or describe the state in one sentence and let Claude Code, Cursor or any MCP agent build it for you.

▶ Add to Chrome: https://chromewebstore.google.com/detail/the-intervene/bhjfjnjnpdjkklklicpccmemhkjcghfc
🌐 Website: https://intervene-alpha.vercel.app
💻 Source (open source): https://github.com/vamsi-kodimela/intervene

CHAPTERS
0:00 Stop waiting on the backend
0:20 How it works: patched before your app runs
0:33 Four kinds of rule: mock, modify, sequence, collection
0:46 Describe the state, your agent builds it (MCP)
0:57 Built for the whole team
1:10 Get started

WHAT IT DOES
• Traffic log: every fetch, XHR and SSE request with full request and response payloads. Click a row to turn it into a rule.
• Mock: answer a request yourself, no network involved.
• Modify: let the real request through and patch the JSON response.
• Sequence: return a different response on each call (pending → pending → captured) to test polling and retries.
• Collection: mock a whole REST or GraphQL resource with create, read, update and delete that keeps state.
• Scenarios: group rules and flip "empty state", "checkout 500" or "slow network" with one switch.
• Templates: {{req.query.id}}, {{match.1}}, {{random.uuid}}, {{now.iso}} resolved per request.
• Network rules: rewrite headers, redirect or block at the browser's network layer.

AI-FIRST
A local MCP server starts with the extension. Register it once and your coding agent can list the traffic a page produced, create and verify rules, and clean up afterwards. Every side-panel action has a matching tool.

  npx the-intervene install
  claude mcp add --transport http intervene http://127.0.0.1:7411/mcp

PRIVACY
Nothing leaves your machine. No accounts, no servers, no analytics, no remote code. The log clears on browser restart and credentials are redacted before anything is stored. Privacy policy: https://intervene-alpha.vercel.app/privacy

WHO IT'S FOR
Sales demos, front-end engineers building ahead of the API, QA reproducing failures, product reviewing edge cases, designers checking real screens with real content, and support replaying a customer's bug with their data.

#ChromeExtension #APIMocking #MCP #ClaudeCode #Cursor #WebDevelopment #DevTools #Frontend #QA #AIAgents
```

## Tags (comma-separated, under the 500-character limit)

```
the intervene, api mocking, mock api, chrome extension, request interceptor, mock server, intercept requests, modify response, mock fetch, mock xhr, mcp server, model context protocol, claude code, cursor ai, ai coding agent, frontend development, web development, qa testing, devtools, developer tools, empty state, error state, reproduce bug, json mock, graphql mock, rest mock, network mocking, browser devtools, ai developer tools
```

## Settings

| Field | Value |
|---|---|
| Category | Science & Technology |
| Audience | Not made for kids |
| Language | English |
| License | Standard YouTube licence |
| Visibility | Public (schedule for a weekday 9–11 am in your main audience's time zone if you want a launch moment) |
| Comments | On |
| Altered content | No (the voiceover is synthetic, but nothing depicts a real person or event, so YouTube's disclosure does not apply) |
| Playlist | Create "The Intervene" so later demo clips sit next to it |

## Thumbnail

1280×720, same system as the site: white background, the hero ink illustration on the right, three lines of
Bricolage Grotesque on the left: "Stop waiting on the backend." in near-black and "any state, in seconds" in
indigo italic serif. Add the Chrome logo small in a corner so it reads as an extension at a glance. Keep text
under six words per line; it has to read at 160 px wide. `npm run video:thumbnail` renders it (light and dark) to `release/the-intervene-launch-thumbnail*.png`.

## Pinned comment

```
Add it to Chrome (free): https://chromewebstore.google.com/detail/the-intervene/bhjfjnjnpdjkklklicpccmemhkjcghfc
Want your agent to drive it? `npx the-intervene install`, then register http://127.0.0.1:7411/mcp with Claude Code or Cursor. Docs and source: https://github.com/vamsi-kodimela/intervene
```

## End screen (last 20 s, from 0:58)

Subscribe button bottom-left, a "best for viewer" video slot on the right, and the website link card pointing at
the Chrome Web Store page.
