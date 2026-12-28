# CLAUDE.md: Treve

Dependency cooldown settings: one wait in, the exact setting per tool out, plus a
checker for existing configs. Static, no backend, no build step.

**Domain:** treve.neorgon.com (reserved in CNAME, not published) · **Port:** 8907

## Run

```bash
make serve PORT=8907
node --test tests/treve.test.mjs
```

## Architecture

| Module | Owns |
|---|---|
| `js/tools.js` | The catalogue: file, unit, `emit(seconds)`, exemption, limits, docs link, `CHECKED` date |
| `js/checker.js` | `checkConfig(text, target, fileName)`: finds settings, reads each in its tool's unit, judges it |
| `js/duration.js` | Parse and print durations, always in seconds |
| `js/state.js` | Wait, tools and view; link hash; saved preferences |
| `js/render.js`, `js/events.js` | DOM and listeners |

`js/neorgon-*.js` and `css/neorgon-*.css` are vendored kits. Never edit them here.

## Rules

- **Read the official docs before changing `tools.js`,** then update `CHECKED`. A stale
  unit here is wrong security advice.
- **Round up, never down.** Tools that take whole days get the longer wait.
- **Pasted configs stay in memory.** They are never saved, logged or put in the link:
  an `.npmrc` can hold a token.
- Adding a tool: an entry in `TOOLS`, a reader in `READ`, and its key in `owner()` or
  `readBlocks()`. The round-trip tests then cover it.

## Gotchas

- `minimumReleaseAge` belongs to pnpm (minutes), Bun (seconds) and Renovate (a string).
  `owner()` tells them apart by `=`, by the quoted key and by the value.
- The checker is line based because people paste fragments that do not parse.
- Dependabot rows are built per `package-ecosystem`, since an entry with no cooldown
  still gets the 3 day default on GitHub.com.

## Verified on 2026-12-28

The generated npm, pnpm, Yarn, Bun, Deno, uv, pip, Poetry and PDM settings were run in the
real tools with a 200 day wait: each one picked the newest version older than that. Cargo,
Bundler, Composer, NuGet, Renovate and Dependabot were checked against their docs only.

## Before publishing

The Makefile is still the stamped template: its default port is 8000 and it has no test
target. Port 8907 was free on 2026-12-28 but is not in `scripts/repo-tools.sh`.

Fleet registration has not been done: port, registry entry, hub card, favicon glyph,
og image and GitHub repo. `scripts/scaffold.py --existing` does the mechanical half.
