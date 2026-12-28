<a id="readme-top"></a>

<p align="center">
  <a href="https://github.com/nulllogic/astro-linkhound">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/nulllogic/astro-linkhound/master/.imgs/header_dark.png">
      <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/nulllogic/astro-linkhound/master/.imgs/header_light.png">
      <img alt="astro-linkhound: no more broken links in your Astro site. An Astro integration that checks every link after each build." src="https://raw.githubusercontent.com/nulllogic/astro-linkhound/master/.imgs/header_light.png" width="100%">
    </picture>
  </a>
</p>

<p align="center">
━━━━━━━ ❖ ━━━━━━━
</p>

<h1 align="center">astro-linkhound</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/@nulllogic/astro-linkhound"><img alt="npm version" src="https://img.shields.io/npm/v/@nulllogic/astro-linkhound?style=flat&labelColor=17141F&color=E2366F&label=npm"></a>
  <a href="https://www.npmjs.com/package/@nulllogic/astro-linkhound"><img alt="npm downloads" src="https://img.shields.io/npm/dm/@nulllogic/astro-linkhound?style=flat&labelColor=17141F&color=7B5CFF"></a>
  <a href="https://astro.build"><img alt="Astro 7" src="https://img.shields.io/badge/astro-%5E7.0.0-FF7A18?style=flat&labelColor=17141F&logo=astro&logoColor=white"></a>
  <img alt="Node 22.12+" src="https://img.shields.io/badge/node-%E2%89%A522.12-7B5CFF?style=flat&labelColor=17141F&logo=nodedotjs&logoColor=white">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-E2366F?style=flat&labelColor=17141F"></a>
</p>

<p align="center">
  <b>An Astro integration that sniffs out broken links after every build.</b><br>
  Pages, assets, <code>#anchors</code> and redirects are checked against the build output.<br>
  External links are checked too, if you want: with retries, a cache and polite limits.
</p>

<p align="center">
– [ <a href="https://www.npmjs.com/package/@nulllogic/astro-linkhound">npm</a> ] — [ <a href="#getting-started">Quick start</a> ] — [ <a href="#options">Options</a> ] — [ <a href="https://github.com/nulllogic/astro-linkhound/issues">Bugs/Issues</a> ] –
</p>

<hr />

## Table of Contents

<details>
  <summary>↪ ≡˚ ✧ ━━━━⊱TOC⊰━━━━ ✧ ₊˚≡</summary>
<br />

- [Why astro-linkhound?](#why)
- [Features](#features)
- [Prerequisites](#prerequisites)
- [Getting started](#getting-started)
- [Build output](#build-output)
- [What is checked](#what-is-checked)
  - [Internal links](#internal-links)
  - [External links](#external-links)
- [Ignoring links](#ignoring)
- [AI assistants](#ai)
- [Using it in CI](#ci)
- [Options](#options)
- [Roadmap](#roadmap)
- [Development](#development)
- [Contributing](#contributing)
- [License](#license)

<br />
</details>

<hr />

<a id="why"></a>

## ┌ 🤔 Why astro-linkhound? ┐

Links break quietly. A page gets renamed, a heading changes and its `#anchor` with it, an image moves, or a site you linked to goes away. Nothing tells you, until a visitor (or a search engine) finds the 404.

**astro-linkhound** reads every HTML page of your build and checks every link in it:

- It checks **the files Astro actually built**, not your source files, so links from Markdown, MDX, components and CMS content are all covered.
- Every problem is listed **with its page, line and column**, so you can find it right away.
- It **knows Astro**: `base`, `trailingSlash`, `site`, redirects and server-rendered routes are taken into account, so you don't get false alarms.
- It is **fast and offline by default**. Checking external links is one option away.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<hr />

<a id="features"></a>

## ┌ ✨ Features ┐

| | |
|---|---|
| 🔗 **Every kind of link** | `<a>`, `<img>` and `srcset`, `<source>`, `<link>`, `<script>`, `<iframe>`, `<video>`, `<audio>`, Open Graph images and `<meta refresh>` redirects. |
| ⚓ **Anchor checks** | `/docs/setup/#install` fails if there's no `id="install"` on that page. |
| 🔠 **Letter-case check** | `/About/` works on macOS but 404s on Linux hosts: it's reported. |
| 🧭 **Astro-aware** | Honours `base`, `trailingSlash`, `site`, redirects and server-rendered routes. |
| 🌍 **External links** (opt-in) | HEAD with a GET fallback, retries with backoff, `Retry-After`, per-host limits. |
| 💾 **Cache** | Working external links are remembered for 24 hours, so rebuilds stay fast. |
| 📈 **Statistics** | How many links the site has, and how many work, are broken or were not checked. |
| 🤖 **Made for AI assistants** | Every build writes an `output.json`, and `agentsMd` tells coding agents how to read it. |
| 🧪 **CI-friendly** | `failOnBroken` fails the build, and `reportFile` writes a JSON report. |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<hr />

<a id="prerequisites"></a>

### ⓘ Prerequisites

- [🚀 Astro](https://astro.build) `^7.0.0`
- [💻 Node](https://nodejs.org) `>= 22.12`

<hr />

<a id="getting-started"></a>

## ┌ 🧭 Getting started ┐

**1. Install the package**

```sh
npm i -D @nulllogic/astro-linkhound
# or
pnpm add -D @nulllogic/astro-linkhound
# or
yarn add -D @nulllogic/astro-linkhound
```

**2. Add the integration** to `astro.config.mjs`

```js
// astro.config.mjs
import {defineConfig} from 'astro/config';
import linkhound from '@nulllogic/astro-linkhound';

export default defineConfig({
  site: 'https://example.com',   // optional: absolute links to your own site are checked as internal
  integrations: [
    // other integrations…
    linkhound(),                 // put it last, see the tip below
  ],
});
```

> [!TIP]
> Put `linkhound()` **last** in `integrations`. Integrations such as `@astrojs/sitemap` or Pagefind write files at the end of the build too: if linkhound runs before them, links to those files are reported as missing.

**3. Run `astro build`** as usual. The links are checked once the build is done. 🙌

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<hr />

<a id="build-output"></a>

## ┌ 📊 Build output ┐

Problems are grouped by page. Each line shows the position in the built HTML file, the element and attribute, the link as written (and where a relative link really points) and what is wrong:

```
[astro-linkhound] Sniffing out broken links…
[astro-linkhound] Checking 3 external links (1 known good from cache)…
[astro-linkhound] / (index.html)
[ERROR] [astro-linkhound]   ✗ 1:47     meta[og:image]  https://example.com/og.png → /og.png  not found (404)
[ERROR] [astro-linkhound]   ✗ 1:195    a[href]         /blog/hello/#instalation  no element with id="instalation" on the target page
[ERROR] [astro-linkhound]   ✗ 1:272    a[href]         /About/  wrong letter case, the file is /about/ (404 on case-sensitive hosts)
[ERROR] [astro-linkhound]   ✗ 1:395    a[href]         https://this-domain-does-not-exist.dev/  domain not found (DNS)
[astro-linkhound] /blog/ (blog/index.html)
[ERROR] [astro-linkhound]   ✗ 1:54     a[href]         ../contact/ → /contact/  not found (404)
[ERROR] [astro-linkhound]   ✗ 1:87     a[href]         https://github.com/nulllogic/no-such-repo  404 Not Found
[WARN] [astro-linkhound]    ⚠ 1:140    a[href]         https://www.linkedin.com/in/someone  999: the server blocks automated checks, check by hand
[astro-linkhound] 18 links
[astro-linkhound]   ✓ working      11  ███████████████░░░░░░░░░  61.1%
[astro-linkhound]   ✗ broken        6  ████████░░░░░░░░░░░░░░░░  33.3%
[astro-linkhound]   ⚠ warnings      1  █░░░░░░░░░░░░░░░░░░░░░░░  5.5%
[astro-linkhound]   14 internal · 4 external
[astro-linkhound]   page links 13 · media 3 · social tags 2
[ERROR] [astro-linkhound] ✗ 6 broken links and 1 warning on 2 pages: checked 18 links on 5 pages in 900ms
[astro-linkhound] Report for AI assistants and scripts: .astro/integrations/astro-linkhound/output.json
```

When everything is fine:

```
[astro-linkhound] 412 links
[astro-linkhound]   ✓ working      400  ███████████████████████░  97%
[astro-linkhound]   ○ not checked   12  █░░░░░░░░░░░░░░░░░░░░░░░  2.9%
[astro-linkhound]   400 internal · 12 external
[astro-linkhound]   page links 341 · media 58 · scripts & styles 13
[astro-linkhound] ✓ No broken links: checked 400 links on 57 pages in 180ms
```

**○ Not checked** are external links while `checkExternalLinks` is off.

> [!NOTE]
> Astro minifies HTML by default, so most links are on line 1 of the built file. The column still points at the exact element. Set `compressHTML: false` in your Astro config if you prefer real line numbers.

**✗ Broken links** are errors. **⚠ Warnings** are things linkhound can't confirm, such as a site that blocks bots, a slow server or a link outside your `base`. Warnings never fail the build.

Too much for a big site? Keep only the statistics, or turn the log off:

```js
linkhound({
  logging: 'summary',   // true (default) | 'summary' | false
});
```

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<hr />

<a id="what-is-checked"></a>

## ┌ 🔍 What is checked ┐

| Element | Attributes |
|---|---|
| `<a>`, `<area>` | `href` (with its `#fragment`) |
| `<img>`, `<source>` | `src`, `srcset` |
| `<link>` | `href` (except `preconnect` and `dns-prefetch`) |
| `<script>`, `<iframe>`, `<embed>`, `<track>` | `src` |
| `<video>`, `<audio>` | `src`, `poster` |
| `<object>` | `data` |
| `<meta>` | `og:image`, `og:url`, `og:video`, `og:audio`, `twitter:image`, … and `http-equiv="refresh"` |

`mailto:`, `tel:`, `javascript:`, `data:` and other non-web links are skipped. Links inside `<script>` and `<style>` are not links, so they are skipped too. Links inside `<pre>` and `<noscript>` are checked.

<a id="internal-links"></a>

### Internal links

Relative links, root-relative links (`/blog/`) and absolute links to your own `site` are looked up in the build output, the way a static host would serve them:

| Link | Is OK when the build has |
|---|---|
| `/blog/` | `blog/index.html` |
| `/blog` | `blog`, `blog.html` or `blog/index.html` |
| `/logo.svg` | `logo.svg` |

Beyond "does it exist", linkhound also reports:

- **Missing anchors.** `#fragment` links on `<a>` and `<area>` must match an `id` (or `<a name>`) on the target page. `#`, `#top`, text fragments (`#:~:text=`) and hash routes (`#/path`) are always OK. Turn this off with `checkFragments: false`.
- **Wrong letter case.** `/About/` when the file is `about/index.html`. That works on macOS and Windows but 404s on most hosts.
- **`base` mistakes.** With `base: '/docs'`, a link to `/guide/` is an error when `/docs/guide/` exists (you forgot the base). Links to other paths outside the base are warnings: they belong to another site on the same domain.
- **`trailingSlash` mismatches.** With `trailingSlash: 'always'`, `/blog` is a warning. With `'never'`, `/blog/` is a warning.

Pages that are **server-rendered** (`prerender = false`) and **redirects** are not files in the build, so links that match those routes are accepted. Redirect pages Astro writes for static builds are checked as normal pages.

<a id="external-links"></a>

### External links

External links are off by default: they need the network and make the build slower. Turn them on:

```js
linkhound({
  checkExternalLinks: true,
});
```

Or tune them:

```js
linkhound({
  checkExternalLinks: {
    timeout: 10_000,          // per request, in ms
    retries: 2,               // after network errors, timeouts, 429 and 5xx
    concurrency: 16,          // requests at once
    perHostConcurrency: 2,    // requests at once to one host
    allowStatus: [403],       // count these statuses as OK
    headers: {'user-agent': 'my-site-link-checker'},
    cache: {ttl: 7 * 24 * 60 * 60 * 1000},   // remember working links for a week
  },
});
```

How a link is checked:

1. Each URL is requested **once per build**, however many pages link to it. The `#fragment` is dropped.
2. A **`HEAD`** request comes first. Many servers answer `HEAD` wrongly, so any failure that isn't temporary is asked again with **`GET`**. Only the status is read, never the body.
3. **Timeouts, network errors, `429` and `5xx`** are retried with exponential backoff. A `Retry-After` header is honoured (up to 30 s).
4. Redirects are followed. The status of the final page decides.
5. No host gets more than `perHostConcurrency` requests at once, so big sites don't rate-limit you.

How the result is reported:

| Result | Reported as |
|---|---|
| `2xx` (after redirects) | ✓ OK |
| `404`, `410`, other `4xx`, `5xx` | ✗ error |
| DNS failure, connection refused, TLS certificate problem | ✗ error |
| `401`, `403`, `429`, `999` (sites that block bots) | ⚠ warning |
| No response before the timeout | ⚠ warning |

**Cache.** Links that worked are saved to `node_modules/.astro/astro-linkhound/external-links.json` (inside Astro's `cacheDir`) and are not requested again for 24 hours. Broken links are never cached, so they are checked again on every build. Keep that folder between CI runs to make rebuilds fast, or set `cache: false` to always check everything.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<hr />

<a id="ignoring"></a>

## ┌ 🙈 Ignoring links ┐

Skip links with globs, regular expressions or a function. Each pattern is matched against the link as written **and** against the resolved URL:

```js
linkhound({
  ignore: [
    'https://twitter.com/**',          // `**` matches anything
    '/api/*',                          // `*` matches within one path segment
    /^https:\/\/(www\.)?linkedin\.com/,
    (url, {page}) => page.startsWith('/legacy/') && url.endsWith('.pdf'),
  ],
  ignorePages: ['/drafts/**', '/404'],  // don't scan these pages
});
```

Or skip a single element right in your markup:

```html
<a href="/only-on-production/" data-linkhound-ignore>Secret</a>
```

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<hr />

<a id="ai"></a>

## ┌ 🤖 AI assistants ┐

Every build writes the result of the check as JSON, also when `failOnBroken` stops the build:

```
.astro/integrations/astro-linkhound/output.json
```

```json
{
  "status": "failed",
  "message": "6 broken links and 1 warning: 18 checked links on 5 pages.",
  "stats": {"pages": 5, "total": 18, "working": 11, "broken": 6, "warnings": 1, "unchecked": 0, "…": "…"},
  "brokenTargets": [{"url": "/contact/", "reason": "not found (404)", "linkCount": 1, "pages": ["/blog/"]}],
  "problems": ["…"]
}
```

`status` is `passed`, `warnings`, `failed` or `nothing-checked` (there were no links to check). The file is not part of the build output, so it is never deployed. It is removed when a build starts, so an old result can't pass for a new one.

To let coding agents find it by themselves, turn on `agentsMd`:

```js
linkhound({
  agentsMd: true,
});
```

The build then adds a short block to the `AGENTS.md` in your project root (or creates the file). It tells the assistant where the report is and how to show it. Everything outside the block's markers stays as it is, so it works next to [astro-kompressor](https://github.com/nulllogic/astro-kompressor). Now you can ask:

> Are the links on my site fine?

- **Claude Code** reads `AGENTS.md` by itself (v2.1.277 or later) if the folder has no `CLAUDE.md`. If you have one, add the line `@AGENTS.md` to it. The build reminds you, but never edits `CLAUDE.md`.
- **Claude or ChatGPT in the browser** can't see your project: upload `output.json` to the chat. The instructions are included in the file.

To write no report, set `report: false`.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<hr />

<a id="ci"></a>

## ┌ 🤖 Using it in CI ┐

By default broken links are logged and the build still succeeds. In CI you probably want it to fail:

```js
linkhound({
  failOnBroken: !!process.env.CI,
  checkExternalLinks: !!process.env.CI,
  reportFile: 'link-report.json',
});
```

`failOnBroken` fails `astro build` (exit code 1) when there is at least one **error**. Warnings never fail it.

`reportFile` writes the plain result as JSON to a path you choose, relative to the project root, for example to upload as a build artifact:

```json
{
  "pages": 5,
  "links": 18,
  "external": 3,
  "stats": {"total": 18, "working": 11, "broken": 6, "warnings": 1, "…": "…"},
  "problems": [
    {
      "page": "/blog/",
      "file": "blog/index.html",
      "url": "/contact/",
      "severity": "error",
      "reason": "not found (404)",
      "attribute": "a[href]",
      "value": "../contact/",
      "line": 1,
      "column": 54
    }
  ],
  "durationMs": 900.12
}
```

Keep the cache between runs to skip external links that already worked, for example on GitHub Actions:

```yaml
- uses: actions/cache@v4
  with:
    path: node_modules/.astro/astro-linkhound
    key: linkhound-${{ github.run_id }}
    restore-keys: linkhound-
```

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<hr />

<a id="options"></a>

## ┌ ⚙️ Options ┐

| Option | Default | Description |
|---|---|---|
| `checkExternalLinks` | `false` | `true`, or an object to tune it (see below) |
| `checkExternalLinks.timeout` | `10000` | Timeout per request, in ms |
| `checkExternalLinks.retries` | `2` | Extra attempts after network errors, timeouts, `429` and `5xx` |
| `checkExternalLinks.concurrency` | `16` | Requests at once |
| `checkExternalLinks.perHostConcurrency` | `2` | Requests at once to the same host |
| `checkExternalLinks.headers` | browser-like `accept`, linkhound `user-agent` | Headers sent with every request |
| `checkExternalLinks.allowStatus` | `[]` | Extra status codes that count as OK |
| `checkExternalLinks.cache` | `true` (24 h) | `false`, `true` or `{ttl}` in ms |
| `checkFragments` | `true` | Check that `#fragment` links match an `id` on the target page |
| `failOnBroken` | `false` | Fail the build when a broken link is found |
| `ignore` | — | Links to skip: glob, RegExp, function or an array of them |
| `ignorePages` | — | Pages not to scan, matched against the page path |
| `report` | `true` | Write the [report for AI assistants](#ai) to `output.json` |
| `agentsMd` | `false` | Add instructions for AI assistants to `AGENTS.md` (needs `report`) |
| `reportFile` | `false` | Also write the plain result as JSON to this path |
| `logging` | `true` | `true` logs every problem and the statistics, `"summary"` only the statistics, `false` nothing |

All options are typed: your editor will autocomplete them and show their docs.

<details>
<summary><b>Using the checker without Astro</b></summary>
<br />

The checker works on any folder of HTML files:

```js
import {checkSite} from '@nulllogic/astro-linkhound';

const result = await checkSite(
  {distDir: '/path/to/dist', base: '/', trailingSlash: 'ignore', site: 'https://example.com'},
  {checkExternalLinks: true},
);
console.log(result.problems);
```

</details>

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<hr />

<a id="roadmap"></a>

## ┌ 🗺️ Roadmap ┐

- [x] Internal links, assets and `#anchors`
- [x] External links with retries, cache and per-host limits
- [x] JSON report and `failOnBroken` for CI
- [x] Statistics, `output.json` and `AGENTS.md` for AI assistants
- [ ] Report external links that redirect (so you can update them)
- [ ] Check links in `astro dev` and show them in the dev toolbar
- [ ] Check `#fragment`s on external pages

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<hr />

<a id="development"></a>

## ┌ 🛠️ Development ┐

```sh
make watch      # tsc --watch in Docker
npm run build   # compile to dist/
npm test        # build, then run the tests with node:test
```

The header images are generated by a script. Edit `.imgs/src/banner.mjs`, then run `node .imgs/src/banner.mjs`.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<hr />

<a id="contributing"></a>

## ┌ 🤝 Contributing ┐

Bug reports, ideas and pull requests are welcome! Please [open an issue](https://github.com/nulllogic/astro-linkhound/issues/new/choose) first to discuss bigger changes, and follow the [Code of Conduct](.github/CODE_OF_CONDUCT.md).

If this project saved you from a 404, consider [supporting it on Patreon](https://www.patreon.com/vladimirlukyanov) ❤️

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<hr />

<a id="license"></a>

## ┌ 📜 License ┐

[MIT](LICENSE) © NullLogic

<hr />

<p align="center">
  <a href="https://nulllogic.net/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/nulllogic/astro-linkhound/master/.imgs/logo_nulllogic_dark.png">
      <img alt="NullLogic" src="https://raw.githubusercontent.com/nulllogic/astro-linkhound/master/.imgs/logo_nulllogic.png">
    </picture>
  </a>
</p>
