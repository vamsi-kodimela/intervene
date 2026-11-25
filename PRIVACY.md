# Privacy policy for The Intervene

Effective 2026-11-25.

The Intervene is a developer tool. It intercepts, mocks and modifies web requests made by the pages
you choose to test, and it lets AI agents on your own computer do the same through a local MCP
server. It is built so that nothing you do with it leaves your machine.

## What the extension processes

- **Requests made by web pages you visit.** To mock or modify a request, the extension must see it.
  It records method, URL, headers, timing and, when enabled in Settings, request and response
  bodies, into a request log.
- **Your rules, scenarios and settings.** These are stored in Chrome's extension storage.

## Where that data lives

- The request log is stored in IndexedDB inside your browser profile. It is cleared every time the
  browser starts, capped in size, and can be cleared at any moment from the side panel.
- Rules and settings are stored in `chrome.storage.local` inside your browser profile and are
  included only in exports you make yourself.
- Before anything is written to the log, URL query parameters that look like credentials (token,
  key, secret, password, auth, session, signature, credential) are replaced with `[redacted]`, and
  secret headers (Authorization, Cookie, Set-Cookie, X-Api-Key, Proxy-Authorization, X-Auth-Token)
  are masked.
- Hostnames you list under **Paused hosts** are never mocked or logged.

## What leaves your device

Nothing. The extension has no servers, no analytics, no crash reporting and no telemetry. It does
not download or execute remote code; mock bodies use a placeholder syntax, not scripts.

The optional MCP server is a program that runs on your own computer, started by Chrome through
native messaging when the extension is enabled. It listens only on the loopback address
(127.0.0.1), refuses requests that carry a browser `Origin` header or a non-loopback `Host`
header, and serves the request log and rule commands to local MCP clients such as coding agents
that you have configured. It never connects outward.

## Data categories declared on the Chrome Web Store

Google requires disclosure of data an extension handles even when it never leaves the device. The
Intervene declares the following, all of which describe the on-device request log:

| Category | Why it applies |
|---|---|
| Authentication information | A login form's request body can contain credentials. Headers and query strings are redacted; bodies are capped and stay on your device. |
| Web history | Each log entry records the request URL, the page it came from and the time. The log is cleared on browser start. |
| User activity | Network monitoring is the purpose of the extension. |
| Website content | Response bodies and headers are stored in the log. |

This data is not sold, not shared with third parties, not used for any purpose other than the
extension's single purpose, and not used to determine creditworthiness or for lending.

## Permissions, and why

| Permission | Used for |
|---|---|
| Access to all http/https sites | A request interceptor has to run on whichever site you are testing. It is only active where you use it, and you can pause hosts or the whole extension. |
| `storage`, `unlimitedStorage` | Rules, settings and the on-device request log. |
| `declarativeNetRequestWithHostAccess` | Header, redirect and block rules at the network layer. |
| `tabs` | Showing which tab a logged request came from, and scoping the log to the current tab. |
| `sidePanel` | The user interface. |
| `nativeMessaging` | Starting the local MCP server. |
| `alarms` | Reconnecting to the MCP server once a minute if it is not running. |

## Changes and contact

Changes to this policy are published in this repository with a new effective date. Questions and
concerns: open an issue at https://github.com/vamsi-kodimela/intervene/issues.
