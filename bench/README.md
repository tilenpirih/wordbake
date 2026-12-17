# The benchmark

```sh
pnpm bench              # 2, 6, 12 and 24 languages
pnpm bench 2 24         # only those
pnpm bench content 6 24 # the text-heavy site
RUNS=5 pnpm bench       # more runs per page (3 by default)
```

Linux only (it reads the server's CPU time from `/proc`). It uses Playwright's Chromium if that's installed
(`npx playwright-core install chromium`), else `/usr/bin/chromium`, or whatever `CHROMIUM=…` names. About five
minutes on a laptop. It writes `results/results.json` and the tables in `results/README.md`.

## What it builds

`generate.mjs` writes a made-up app of the size a real one has, into `.work/` (not in git):

- 6 pages and 60 components, each with 13 texts: sentences of 2 to 12 words, one with a name in it, one with a
  number, a plural and a sentence with a link (`<i18n-t>`). 864 keys in all.
- Each page has 10 components, two of them shared with the next page, and a nav bar with links to every page.
- The other languages are pseudo-translations: the same placeholders, accented letters, about 15 % longer than the
  English, as real translations tend to be.

`pnpm bench content …` builds a second shape instead, a site whose pages are mostly text (a news site, docs or
marketing pages written into the catalogs), with its results in `results/content/`:

- 30 articles of ~650 words (a lead, 3 sections of 4 paragraphs, links to the next 3) and a front page with every
  article's title and lead. 514 keys, the English catalog 140 KB.
- Keys are ids (`a07.s1.p2`) in nested files, as @nuxtjs/i18n apps name them; English keys would make it ship the
  English in the code as well as in the catalog.
- Measured: `/` and `/news/a15`; the server renders `/news/a15`.

Text that isn't in the catalogs (from a CMS, an API, content files) comes with the page in its language either way:
this shape doesn't apply to it, only to its labels around it.

It's built four ways, from the same pages (`apps/`):

| | |
|---|---|
| `plain` | The English written into the templates. No translations at all: the control, what one language costs. |
| `nuxt-i18n` | [@nuxtjs/i18n](https://i18n.nuxtjs.org) as its docs set it up: a JSON file per language (`langDir`), lazily loaded for the page's language, the language in a cookie (`no_prefix`). |
| `nuxt-i18n-micro` | [nuxt-i18n-micro](https://github.com/s00d/nuxt-i18n-micro) as its docs set it up: the nav bar's words in `locales/<code>.json`, each page's in `locales/pages/<route>/<code>.json` (a component's words in each page it's on), fetched for the page's language; plurals through `tc()`; the language in a cookie (`no_prefix`). |
| `wordbake` | This package. |

## What it measures

For each page (`/` and `/p3`) in the first and the last language, in Chromium with the connection slowed to 70 ms
and 9 Mbit/s (a good 4G), each run in a new browser context (nothing cached), the median of 3:

- **JS over the wire**: what the browser downloaded, brotli-compressed, scripts and catalog requests together, until
  the network was idle. That includes the chunks Nuxt prefetches for the links in view (the nav bar links to every
  page, so every page's chunks), the same for all four apps.
- **JS unpacked**: what the browser had to parse.
- **Catalog requests**: what @nuxtjs/i18n and nuxt-i18n-micro fetch besides the scripts.
- **Hydrated**: milliseconds from navigation until Nuxt reported the page hydrated.
- **Script CPU**: Chromium's `ScriptDuration`, the time the page's scripts ran.

On the server, for `/` in each of those languages: the CPU time per render (from `/proc`, over 600 requests, 8 at a
time, after 400 to warm up), and the JS heap after a full garbage collection once those are done.

For the build: its time, the size of `.output/public` (the scripts and nuxt-i18n-micro's translation payloads, with
their `.br` and `.gz` copies) and of the JS in it.
