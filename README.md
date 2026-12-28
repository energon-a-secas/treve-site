<div align="center">

# Treve

Convert one dependency cooldown into the exact setting for npm, pnpm, uv, Cargo and more, then check the configs you have

[![Live][badge-site]][url-site]
[![HTML5][badge-html]][url-html]
[![CSS3][badge-css]][url-css]
[![JavaScript][badge-js]][url-js]
[![Claude Code][badge-claude]][url-claude]
[![License][badge-license]](LICENSE)

[badge-site]:    https://img.shields.io/badge/live_site-cddde4?style=for-the-badge&logo=googlechrome&logoColor=white
[badge-html]:    https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white
[badge-css]:     https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white
[badge-js]:      https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black
[badge-claude]:  https://img.shields.io/badge/Claude_Code-CC785C?style=for-the-badge&logo=anthropic&logoColor=white
[badge-license]: https://img.shields.io/badge/license-MIT-404040?style=for-the-badge

[url-site]:   https://treve.neorgon.com/
[url-html]:   #
[url-css]:    #
[url-js]:     #
[url-claude]: https://claude.ai/code

</div>

---

## Overview

A dependency cooldown makes your tools ignore package versions that are only
hours or days old, which gives a hijacked release time to be caught. Every tool
names the setting differently and counts in its own unit: seven days is `7` in
npm, `10080` in pnpm and `604800` in Bun. Treve writes the right line for each
one, and reads the configs you already have to tell you how long they really
wait.

**Live:** [treve.neorgon.com](https://treve.neorgon.com/)

---

## Features

- **Write settings** -- pick a wait and your tools, then copy the line for each file
- **Check a config** -- paste or open files to see what each setting means, and which ones use the wrong unit
- **Limits stated** -- each tool shows what its setting does not cover, the version it needs and how to exempt your own packages
- **Dated sources** -- each setting links to the tool's own docs, with the day they were read
- **Shareable link** -- holds the wait and the tools, never the contents of a config

Covers npm, pnpm, Yarn, Bun, Deno, uv, pip, Poetry, PDM, Cargo, Bundler,
Composer, NuGet, Renovate and Dependabot.

---

## Running locally

Serve it over HTTP (not `file://`):

```bash
make serve PORT=8907
node --test tests/treve.test.mjs
```

---

## Architecture

```
treve-site/
├── index.html          # HTML shell
├── css/
│   └── style.css       # All styles
├── js/
│   ├── tools.js        # One entry per tool: file, unit, snippet, limits, docs
│   ├── checker.js      # Reads a pasted config and judges its wait
│   ├── duration.js     # Parsing and printing durations
│   └── ...             # State, rendering, events and the vendored Neorgon kits
├── tests/              # node --test, no dependencies
├── 404.html
├── favicon.ico
├── energon-classic-logo.png
├── robots.txt
├── sitemap.xml
├── CNAME
├── Makefile
└── README.md
```

---

<div align="center">
<sub>Part of <a href="https://neorgon.com/">Neorgon</a></sub>
</div>
