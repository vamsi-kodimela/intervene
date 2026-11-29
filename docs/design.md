# The Intervene — design system and brand

The single reference for how anything from this project should look: the website, the Chrome Web Store
assets, the launch video, social images, the README and the extension's side panel. Everything visual
is generated from code (`site/index.html`, `packages/e2e/scripts/*.ts|mjs`, `packages/video/src/theme.ts`,
`packages/extension/public/sidepanel.css`), so this document describes the system those files implement.
When this document and a file disagree, fix one of them in the same change.

## 1. Philosophy

**Calm page, loud idea.** The product intervenes in network traffic; the brand does not intervene in the
reader's attention. White page, hairlines, one accent colour, lots of air. The only things that shout are
the headline and the single indigo word inside it.

**One accent, used once per view.** Indigo marks the one thing that matters: the italic word in a headline,
the active toggle, the brand's "vene". If two things on a surface are indigo, one of them is wrong.

**Say the use case, then the mechanism.** Every surface leads with "I need the app in a state it isn't in"
and only then explains mock / modify / sequence / collection and MCP. Features are proof, not the pitch.

**Show real traffic.** Examples are plausible API calls (`GET /api/orders → 200 { orders: [] }`), real
tool names (`list_requests`, `create_rule`, `delete_scenario`), real commands (`npx the-intervene install`).
No lorem ipsum, no `foo`, no fake dashboards.

**By hand and by agent carry equal weight.** The human side panel and the MCP agent are two doors to the
same room. Marketing shows both; neither is an afterthought. The agent story is told as a transcript, never
as a logo wall or a sparkle emoji.

**Nothing leaves your machine, visibly.** Privacy is a product feature, so it gets a sentence on every
major surface ("Nothing leaves your machine", "Runs on 127.0.0.1"), in the footer or a bullet, never
buried.

**Hand-drawn people, machine-set type.** Ink illustrations of people (and one robot) bring warmth;
everything else is precise. The two never blend: illustrations are multiplied onto the page, never put in
boxes, never given drop shadows.

## 2. Name and wordmark

- The product is **The Intervene**, always with "The", title case. npm package and CLI: `the-intervene`.
  Store listing and headings: "The Intervene". Never "Intervene" alone in prose, never "TheIntervene".
- The wordmark is the text "The Intervene" set in Bricolage Grotesque 700–800 with the last four letters
  coloured accent: The Inter**vene**. In HTML: `The Inter<b>vene</b>` with `b { color: var(--accent) }`.
- The mark sits to the left of the wordmark, gap ≈ 0.55em, mark height ≈ 1.4× the cap height
  (`brand(28)` in `store-assets.ts` renders a 28 px mark with 20 px text).
- Files: `brand/mark.svg` (the tile alone), `brand/logo.svg` (mark + wordmark on light),
  `brand/logo-dark.svg`, `brand/mark-disabled.svg` (greyed tile for the paused extension icon).
  `npm run brand` renders `brand/png/*` and the extension icons at 16/32/48/128. Never hand-edit the PNGs.

### The mark

A 128-unit rounded tile (radius 30) filled with the indigo gradient `#7c82ff → #4f46e5` (top-left to
bottom-right). On it, in white 14-unit round-capped strokes: a request path that enters low on the left
(`M22 84 H48`) and leaves high on the right (`M80 44 H106`); between them the intervention, a diagonal
detour in the light tint `#c7d2fe` (`M48 84 L80 44`); at its centre the node where it happens, a white
circle (r 11) with an indigo dot (r 5). Read it as: traffic came in, something stepped in, traffic went out
changed. Do not restyle, rotate, outline or recolour it. On dark surfaces it is unchanged (the tile carries
its own background). Minimum size 16 px.

## 3. Colour

Light is the default and the brand's home. Dark exists for the website (system preference or
`data-theme="dark"`), the YouTube thumbnail variant and the side panel; it is the same system with the
values inverted, not a second brand.

| Token | Light | Dark | Role |
|---|---|---|---|
| `--bg` | `#ffffff` | `#0f1116` | page |
| `--bg-2` | `#f7f7f9` | `#151821` | alternating section tint |
| `--fg` | `#111318` | `#eceef4` | text, strong rules |
| `--muted` | `#5b6070` | `#a2a7b8` | secondary text, ledes |
| `--faint` | `#8a8f9e` | `#6f7488` | labels, tertiary text |
| `--line` | `#e6e7ec` | `#23262f` | hairlines |
| `--line-2` | `#d4d6de` | `#2f3340` | borders on pills, panels, inputs |
| `--accent` | `#4f46e5` | `#8b90ff` | the one accent |
| `--accent-soft` | `#eef0ff` | `rgba(139,144,255,.14)` | accent wash behind code chips |
| `--ok` | `#0f7a5a` | `#34d399` | success, hits, "captured" |
| `--warn` | `#a15c07` | `#fbbf24` | pending, findings |
| `--bad` | `#c0264b` | `#fb7185` | errors, 5xx |
| `--code-bg` | `#111318` | `#090b10` | terminal and transcript blocks |
| `--code-fg` | `#e8e9ee` | same | text inside code blocks |
| `--code-muted` | `#9ba0b0` | same | secondary text inside code blocks |

Inside code blocks, syntax accents are fixed regardless of theme: tool names `#34d399` (green), findings
`#fbbf24` (amber), verified / links `#a5aaff` (light indigo).

Rules:

- Accent is for emphasis and state, never for large fills. No indigo buttons wider than a pill, no indigo
  backgrounds behind text. The only large indigo area anywhere is the mark's tile.
- Semantic colours (`ok`, `warn`, `bad`) appear only as small text, dots or pill borders, never as fills.
- Greys come from the table. Do not introduce `#ccc`, `#888`, `gray`, opacity-on-black or Tailwind palettes.
- The Chrome badge ("Free Chrome extension", "Now on the Chrome Web Store") uses Google's four colours in
  the ring and dot only, drawn in CSS (`.chrome` in the scripts). Never embed the official Chrome logo.
- Third-party names (Claude Code, Cursor) are set as text, never as logos.

## 4. Typography

Four families, each with exactly one job. Loaded from Google Fonts on the site and in the generators,
bundled through `@remotion/google-fonts` in the video.

| Role | Family | Weights | Used for |
|---|---|---|---|
| Display | Bricolage Grotesque | 700, 800 | headlines, the wordmark, big numbers |
| Serif | Instrument Serif | 400 italic only | the accent phrase inside a headline |
| Body | Inter | 400, 500, 600 | everything else |
| Mono | JetBrains Mono | 400, 500 | URLs, tool names, commands, templates |

Fallbacks, in order: display → Inter → system-ui; serif → Georgia; body → "Segoe UI" → system-ui;
mono → ui-monospace → Consolas.

### The headline pattern

Every headline is a display-weight statement followed by an italic serif phrase in accent colour:

> **Stop waiting on the backend.** *Put your app in any state, in seconds.*
> **Describe the state.** *Your agent builds it.*
> **Nothing leaves** *your machine.*

- Display part: weight 800, line-height 0.92–0.98, letter-spacing −0.025 to −0.035em, `text-wrap: balance`.
- Serif part: `em.serif` / `h1 em`, weight 400, italic, letter-spacing 0, colour `--accent`, sized at
  roughly 0.9× the display size when stacked on its own line, 1× when inline.
- The serif phrase is the emotional half (the outcome); the display half is the plain statement. Never
  swap them, never set a whole headline in serif, never bold the serif.
- Eyebrows above headlines: Inter 600, 0.72rem (13–15 px in images), letter-spacing 0.14em, uppercase,
  accent colour.

### Sizes

Site: body 16 px / 1.55; `h1` clamp(2.6rem, 6.4vw, 5rem); `h2` clamp(1.8rem, 3.6vw, 2.8rem); `h3` 1.15rem
600; lede 1.12rem muted, max-width 36rem.
Images: see §7 for per-format sizes. Side panel: body 13 px / 1.45, mono 12 px.

### Voice in copy

Short declaratives. Second person. No exclamation marks. No "seamless", "powerful", "supercharge",
"unleash", "revolutionary". Numbers as digits ("10,000 rows", "checkout 500"). Product nouns in lowercase
unless they start a sentence (mock, modify, sequence, collection, scenario, network rule). The four rule
kinds are always listed in that order. The standard proof points, reused verbatim:

- "Stop waiting on the backend."
- "Put your app in any state, in seconds."
- "Describe the state. Your agent builds it."
- "Nothing leaves your machine."
- "Every side-panel action has a matching tool." (or "Every panel action is an MCP tool.")
- "No accounts, no servers, no analytics, no remote code."

## 5. Layout and components

- **Grid.** Content column max 1120 px on the site; 64 px margins on 1200–1400 px images, 56 px on
  smaller ones. Sections alternate `--bg` and `--bg-2`; no cards-on-cards.
- **Hairlines, not boxes.** Separation is a 1 px `--line`. Strong rules (the top border of a benefit or a
  column label) are 2 px `--fg`. Shadows are reserved for the dark panel screenshot and the dark transcript
  (`0 30px 70px -30px rgba(17,19,24,.25)` or similar, always soft and long, never a drop shadow on text).
- **Radii.** Pills 999 px; panels and code blocks 10–14 px; the side-panel screenshot frame 14 px with a 1 px
  `--line-2` border; the mark 30/128 of its size.
- **Pills.** 1–2 px `--line-2` border, `--bg` fill, 600 weight. A leading 6–8 px indigo dot marks a feature
  pill; a green dot and `--fg` border mark an "on" scenario; a `--faint` dot marks "off".
- **Prompt field.** The "Ask" box: `--line-2` border, 12–14 px radius, mono text, a tiny uppercase accent
  "ASK" label on the left and a 2 px indigo caret (blinking only when motion is allowed). It always contains
  a realistic state request ("Show me this dashboard with zero projects").
- **Terminal / transcript.** `--code-bg` block, 12–18 px radius, mono. Transcripts have a faint uppercase
  header ("claude code · the-intervene"), user lines in Inter prefixed with an indigo "›", and tool lines
  indented behind a 2 px translucent left border, tool names green, findings amber, verification light indigo.
- **Command.** `$` in `--code-muted` followed by the command in `--code-fg`, one per block, never wrapped.
- **Dark panel screenshots.** The real side panel at 400 px wide, framed with a 1 px `--line-2` border and
  the soft shadow; cropped panels fade out with a mask rather than a hard edge.
- **Benefits row.** Three columns, each topped by a 2 px `--fg` rule, a big display number or word with a
  serif accent ("Days → *seconds*", "0 *backend changes*", "1 *sentence*"), then a muted 13.5 px line.

## 6. Illustration

Ink line drawings of people in `site/assets/ink/*.webp`, 1024×1024, black line on white with the single
indigo object (laptop, robot face) as the only colour. One per audience: `hero` (developer waving among
flying envelopes), `eng`, `qa`, `pm`, `design`, `sales`, `support`, `agent` (developer leaning back while a
robot points at the laptop), `privacy`.

- Placed with `mix-blend-mode: multiply` plus `filter: brightness(1.07) contrast(1.1)` so the white
  background disappears into the page. On dark surfaces add `invert(1) hue-rotate(180deg)` and switch to
  `screen`. Never put them in a box, never add a shadow, never crop a head.
- Scale: roughly 40–50 % of the shorter side of the frame, anchored to a corner or beside the headline,
  overlapping the margin slightly (`right:-20px` is normal).
- `hero` is the default when the message is the use case; `agent` when the message is the MCP workflow.
- New illustrations must match: same line weight, same single indigo accent, a person doing something
  recognisable, no backgrounds, no gradients, no text inside the drawing.

## 7. Surfaces and their generators

| Surface | Size | Generator | Notes |
|---|---|---|---|
| Website | responsive | `site/index.html` (hand-written) | light + dark, reduced-motion safe |
| Store screenshots | 1280×800 ×5 | `npm run store-assets` | hero, traffic, rules, scenarios, mcp |
| Store promo tiles | 440×280, 1400×560 | `npm run store-assets` | |
| Store icon | 128×128 | `npm run store-assets` | 96 px mark, transparent padding |
| Extension icons | 16/32/48/128 | `npm run brand` | enabled + disabled |
| YouTube thumbnail | 1280×720 | `npm run video:thumbnail` | light + dark |
| Launch video | 1920×1080 30 fps | `npm run video:render` | `packages/video`, `theme.ts` holds tokens |
| LinkedIn / social | 1200×1200, 1200×627 | `npm run social:linkedin` | square is primary |

Image rules of thumb: brand top-left and a pill badge top-right; eyebrow, headline, serif subline down the
left; illustration right; proof row or footer along the bottom with a 1 px `--line` above it; the URL
(`intervene.simplified.ninja`) bottom-right in `--fg` 600. Headline sizes: 108/100 px on 1280×720,
90/80 px on 1200×1200, 84/78 px on 1200×627, 56–64 px on 1280×800 store scenes. Always export PNG and
a quality-92 JPG. Check the render visually before shipping; the scripts do not detect overlap.

## 8. Motion

Only on the website and in the video. Entrance: opacity 0.6→1 and 12 px rise over 0.7 s with
`cubic-bezier(.2,.7,.2,1)`, staggered 80 ms. Decorative loops (the caret blink, the traffic dots on the
flow diagram) run only under `prefers-reduced-motion: no-preference`; under `reduce` everything is static
and `scroll-behavior` is `auto`. No parallax, no autoplaying video, no hover transforms larger than 1 px.

## 9. The extension side panel

The product UI is part of the brand but lives under different constraints: it must load instantly, respect
the user's OS theme, and stay out of the injected-script budget. So it uses the system font stack and a
dark-first palette in `packages/extension/public/sidepanel.css`. The intent is the same system at panel
scale:

- Dark `--bg #0f1117`, light `--bg #ffffff`; accent `#818cf8` dark / `#4f46e5` light; `--ok #34d399`,
  `--warn #fbbf24`, `--danger #f87171`; a dedicated `--mock #22d3ee` cyan tags mocked and modified rows in
  the traffic log, the one place a fifth hue is allowed because it must be distinguishable from status colours.
- 13 px body, 12 px mono, 6 px radii, 1 px `--line` separators, sticky toolbars, no shadows.
- Known drift to converge when the panel is next restyled: dark `--bg` `#0f1117` vs the site's `#0f1116`,
  dark accent `#818cf8` vs `#8b90ff`, `--muted` and `--line` values that differ by a few points. Prefer the
  site's values; do not invent a third set.

## 10. Checklist before shipping anything visual

- One accent colour on the surface, used for the serif phrase or one state, not both.
- Headline follows display + italic serif; the serif half names the outcome.
- Fonts are the four above, correct weights, fallbacks present.
- Greys and semantic colours come from the token table.
- Illustrations multiplied onto the page, not boxed; indigo is their only colour.
- Real request paths, real tool names, real commands; the four rule kinds in order.
- "Nothing leaves your machine" or an equivalent privacy line is present.
- Both doors shown where space allows: the side panel and the agent.
- Brand top-left, URL present, Chrome badge drawn in CSS, no third-party logos.
- Light and dark both checked where the surface supports dark; reduced motion respected.
- Generated from a script in the repo and re-rendered after copy changes, never edited in an image tool.
