# Benchmarks

Two sets of numbers:

- **A generated app**, built three ways from the same pages: without translations (the control), with
  @nuxtjs/i18n, and with wordbake. Anyone can reproduce it with `pnpm bench` ([bench/README.md](bench/README.md)
  says how it's built and measured). The full tables are in [bench/results/](bench/results/README.md).
- **Kova**, a real Nuxt and Vuetify app that used @nuxtjs/i18n before wordbake ([bench/kova/](bench/kova/README.md)).

Both measure pages in Chromium on a 4G-like connection (70 ms latency, 9 Mbit/s), nothing cached, medians of 3 runs.
The machine: AMD Ryzen 9 7900X3D, Node 26.7, Chromium 159, 2026-12-14.

## The generated app

864 keys over 6 pages, 60 components and a nav bar, in 2, 6, 12 and 24 languages. Below is page `/` in the last
of 24 languages (a pseudo-Lithuanian), and the English page where it differs. `/p3` and the other language counts
give the same picture ([all of them](bench/results/README.md)).

| | no translations | @nuxtjs/i18n | wordbake |
|---|---|---|---|
| JS and catalog over the wire (br) | 83 KB | 209 KB (en: 189 KB) | 102 KB (en: 89 KB) |
| JS the browser parses | 254 KB | 364 KB, and a 99 KB catalog | 295 KB (en: 275 KB) |
| Requests for a catalog | – | 1 | – |
| Hydrated | 231 ms | 436 ms | 243 ms |
| Script CPU | 5.7 ms | 8.7 ms | 6.3 ms |
| Server CPU per render | 0.68 ms | 1.47 ms | 0.73 ms |
| Server JS heap after GC | 14.8 MB | 18.5 MB | 18.5 MB |
| Build | 2.7 s | 3.6 s | 3.8 s |
| Client folder (`.output/public/_nuxt`) | 0.4 MB | 0.6 MB | 4.6 MB |

### What the numbers say

- **In the browser, wordbake costs about what one language does.** The English page is 6 KB over the wire more than
  the app without translations: the 1 KB runtime, `<i18n-t>`, and the scripts being split one more way. It hydrates
  5–15 ms after it.
- **The other language's page is 13 KB larger than the English one** (@nuxtjs/i18n's catalog, 20 KB): the
  pseudo-translations are 15 % longer than the English, and accented letters compress less well. Real translations
  will differ.
- **@nuxtjs/i18n adds vue-i18n (107 KB parsed, 29 KB over the wire) and a request for the whole language's catalog.**
  The page can't hydrate until that request is back, and it starts only once the scripts have run: hydration comes
  180–200 ms later. Nitro serves the catalog uncompressed (76.5 KB, 96.6 KB for the long language). Behind a proxy
  that compresses it, it would be 14 KB and 30 KB, but still a round trip before the page hydrates.
- **Neither grows in the browser with the number of languages.** From 2 to 24 languages, a page in either app stays
  within 1 KB over the wire.
- **On the server, wordbake renders about as fast as the app without translations** (0.70–0.75 ms against 0.68 ms);
  @nuxtjs/i18n takes 1.23–1.47 ms. wordbake's heap grows with the number of languages, from 16.0 MB with 2 to 18.5 MB
  with 24: each file's messages are registered on the server in every language.
- **The cost is on disk.** Every language gets a copy of each chunk with words in it, here about 110 KB of JS (and its
  `.br` and `.gz`) per language. The client folder grows from 0.6 MB with 2 languages to 4.6 MB with 24, where
  @nuxtjs/i18n's stays at 0.6 MB. A visitor downloads one copy; switching languages downloads the new language's.

Before the entry's library code had a chunk of its own, each language's copy carried Vue and Nuxt's runtime along,
and the client folder with 24 languages was 11.6 MB.

## A text-heavy site

The same three builds of a site whose pages are mostly text from the catalogs, like a news site, docs or marketing
pages kept in locale files. It has 30 articles of ~650 words, a front page listing them, and 514 keys; the English
catalog is 137 KB. (`pnpm bench content`, see [bench/README.md](bench/README.md).) Below is an article page,
`/news/a15`, with 24 languages, then in the last one, a pseudo-Lithuanian. With 6 languages the numbers are the same
within 1 KB ([all of them](bench/results/content/README.md)).

| | no translations | @nuxtjs/i18n | wordbake |
|---|---|---|---|
| JS and catalog over the wire | 67 KB | 224 KB (lt: 301 KB) | 72 KB (lt: 76 KB) |
| of which the catalog | – | 132 KB (lt: 209 KB) | – |
| Hydrated | 229 ms | 465 ms (lt: 533 ms) | 232 ms (lt: 246 ms) |
| Script CPU | 5.6 ms | 8.3 ms | 5.9 ms |
| Server CPU per render | 0.72 ms | 1.18 ms | 0.73 ms |
| Client folder (`.output/public/_nuxt`) | 0.6 MB | 0.5 MB | 11.9 MB (6 languages: 3.1 MB) |

### What the numbers say

- **@nuxtjs/i18n sends every article with every page.** The catalog holds the whole language, so reading one
  article downloads all 30. Wordbake sends only the page's own words. The article page costs 5 KB (lt: 9 KB) more
  than with no translations at all: a third of what @nuxtjs/i18n's costs, a quarter in Lithuanian.
- **Compression narrows the gap.** Nitro serves the catalog uncompressed. Behind a CDN that compresses it, the catalog
  would be 32 KB (lt: 53 KB) with brotli. @nuxtjs/i18n's page would then be about 123 KB (lt: 144 KB), 1.7–1.9 times
  wordbake's, and the page still has to wait for that request before it hydrates.
- **With wordbake the page hydrates twice as soon** and renders on the server in 0.73 ms instead of 1.18 ms.
- **With @nuxtjs/i18n the catalog grows with the site.** Each new article makes every page heavier, until messages
  are split per page ([nuxt-modules/i18n#2859](https://github.com/nuxt-modules/i18n/issues/2859)). With wordbake an
  article page costs the same however many articles there are.
- **The cost is on disk again.** Each article's chunk is copied for every language: 11.9 MB with 24 languages.
- **This only applies to text that goes through `t()`.** Text from a CMS, an API or content files already comes with
  the page, in its language, either way. Only the labels around it are wordbake's.

## Kova

A self-hosted git forge, a full Nuxt 4 and Vuetify app. Its `main` branch used @nuxtjs/i18n 10 as a large app
usually does: each component's words in its `<i18n>` block, compiled into the component in every language, and
shared words in a file per language loaded for the page.

### English and Slovenian

| page | @nuxtjs/i18n → wordbake: over the wire | JS parsed | hydrated |
|---|---|---|---|
| `/` | 582 → 540 KB | 2002 → 1853 KB | 761 → 583 ms |
| `/explore` | 253 → 219 KB | 763 → 669 KB | 756 → 576 ms |
| `/acme/website` | 606 → 568 KB | 2119 → 1996 KB | 1352 → 1201 ms |
| `/acme/website/issues` | 531 → 493 KB | 1810 → 1691 KB | 1077 → 927 ms |
| `/acme/website/issues/1` | 584 → 542 KB | 2002 → 1853 KB | 1489 → 1342 ms |
| `/acme/website/commits/main` | 524 → 487 KB | 1794 → 1676 KB | 1057 → 921 ms |
| `/settings` | 330 → 293 KB | 950 → 830 KB | 1048 → 908 ms |

In English. The Slovenian pages are within 7 KB of these; they hydrate 77–102 ms later than the English ones with
@nuxtjs/i18n, 49–73 ms later with wordbake.

### More languages

The home page in English; beyond English and Slovenian the languages are pseudo-translations, complete in each.

| languages | over the wire | JS parsed | hydrated | server CPU per render (issues) | server heap after 3000 renders | client folder |
|---|---|---|---|---|---|---|
| 2 | 582 → 540 KB | 2002 → 1853 KB | 758 → 574 ms | 32.9 → 31.1 ms | 52.3 → 50.0 MB | 19 → 21 MB |
| 6 | 600 → 540 KB | 2130 → 1853 KB | 767 → 572 ms | 33.5 → 31.2 ms | 54.2 → 50.9 MB | 19 → 29 MB |
| 12 | 624 → 540 KB | 2323 → 1853 KB | 766 → 573 ms | 34.9 → 31.3 ms | 58.7 → 52.4 MB | 20 → 41 MB |
| 24 | 671 → 540 KB | 2707 → 1854 KB | 781 → 583 ms | 37.3 → 31.3 ms | 63.6 → 55.9 MB | 22 → 67 MB |

With `<i18n>` blocks every component carries every language, so each language added makes every page heavier:
705 KB more JS to parse on the home page with 24 languages than with 2. With wordbake the page stays the same.

The client folder was measured before the entry's library code had a chunk of its own (see above), so it is larger
here than wordbake makes it now.

## Run it yourself

```sh
pnpm install
pnpm bench            # 2, 6, 12 and 24 languages; or e.g. pnpm bench 2 24
```

About five minutes; Linux (it reads the server's CPU time from `/proc`) and Chromium.
