# wordbake

[![npm](https://img.shields.io/npm/v/wordbake)](https://www.npmjs.com/package/wordbake)
[![CI](https://github.com/tilenpirih/wordbake/actions/workflows/ci.yml/badge.svg)](https://github.com/tilenpirih/wordbake/actions/workflows/ci.yml)

Translations for Nuxt, baked in when the app is built. A page loads its own language's words, and only the words its
own scripts use. It loads no catalog, no other language and no i18n library: a translated app costs the browser about
what the same app in one language does.

```vue
<template>
  <h1>{{ t('Hello, {name}!', { name }) }}</h1>
  <p>{{ t('{count} apple | {count} apples', { count }) }}</p>
</template>
```

`nuxi build` replaces each of those calls with its text. A Slovenian visitor's browser gets scripts with
`"Živjo, {name}!"` already in them, a German visitor's gets `"Hallo, {name}!"`, and nobody downloads the rest.

A page of a generated app with 864 keys in 24 languages, in the last of them, on a 4G-like connection
([the benchmarks](BENCHMARKS.md)):

| | no translations | @nuxtjs/i18n | nuxt-i18n-micro | wordbake |
|---|---|---|---|---|
| JS and catalog over the wire | 83 KB | 209 KB | 115 KB | 103 KB |
| Hydrated | 235 ms | 435 ms | 272 ms | 242 ms |
| Server CPU per render | 0.72 ms | 1.55 ms | 1.02 ms | 0.83 ms |
| Client files on disk | 0.4 MB | 0.6 MB | 5.3 MB | 4.7 MB |

The cost is the last line: each language gets its own copy of the scripts that have words in them.

## Contents

- [Install](#install)
- [Writing text](#writing-text)
- [Languages in the URL](#languages-in-the-url)
- [Switching languages](#switching-languages)
- [Rendering modes](#rendering-modes)
- [On the server](#on-the-server)
- [The catalogs](#the-catalogs)
- [Other libraries' words](#other-libraries-words)
- [Options](#options)
- [How it works](#how-it-works)
- [Limitations](#limitations)
- [Coming from @nuxtjs/i18n](#coming-from-nuxtjsi18n)
- [Benchmarks](BENCHMARKS.md) · [Changelog](CHANGELOG.md) · [Working on wordbake](DEVELOPING.md) · [The demo](demo/)

## Install

```sh
pnpm add wordbake      # or npm install wordbake
```

Add it to `modules` and list your languages:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['wordbake'],
  wordbake: {
    locales: ['en', 'de', { code: 'sl', language: 'sl-SI' }],
  },
})
```

The first language is the default. Its pages are where they were (`/about`), the others' have their code in front
(`/de/about`, `/sl/about`). Its text is what you write in the code, so the keys are plain English (or whatever the
first language is). Each language's words go in `i18n/locales/<code>.json`:

```json
{
  "Hello, {name}!": "Hallo, {name}!",
  "{count} apple | {count} apples": "{count} Apfel | {count} Äpfel"
}
```

You don't have to write those files by hand. Run `nuxi dev`, write `t('Some text')` anywhere, save, and the key shows
up in every catalog for someone to translate (see [The catalogs](#the-catalogs)).

Needs Nuxt 4. Works with server rendering, `nuxi generate` and `ssr: false` alike (see
[Rendering modes](#rendering-modes)). The options and composables are @nuxtjs/i18n's, so its config moves over as it
is (see [Coming from @nuxtjs/i18n](#coming-from-nuxtjsi18n)).

## Writing text

`t()` is auto-imported everywhere: templates, `<script setup>`, composables, Pinia stores, utils and server routes.

```ts
// app/composables/useGreeting.ts
export function useGreeting() {
  const hour = new Date().getHours()
  return hour < 12 ? t('Good morning.') : t('Good evening.')
}
```

```ts
// app/stores/basket.ts
export const useBasketStore = defineStore('basket', {
  state: () => ({ apples: 1 }),
  getters: {
    summary: state => t('There is {count} apple. | There are {count} apples.', { count: state.apples }),
  },
})
```

The key has to be a string literal, written in the call: that's what the build can see and replace. `` t(`Hi`) ``
without `${}` is one too; `t('status.' + s)` isn't, and the build warns about it. See [Limitations](#limitations)
for keys known only at run time. A `t('…')` in a comment, in a string, or as text in a template (`<p>Write t('…')
here</p>`) is left as it is.

### Values and plurals

| You write | You get |
|---|---|
| `t('Hello, {name}!', { name: 'Ana' })` | Hello, Ana! |
| `t('{count} file \| {count} files', { count: 3 })` | 3 files |
| `t('{count} file \| {count} files', 3)` | 3 files (`{count}` and `{n}` take the count) |
| `t('{n} new \| {n} new', { n: 2 }, 2)` | 2 new (params and a count) |
| `t('Write to hello{\'@\'}example.com')` | Write to hello@example.com (`{'…'}` is a literal) |
| `t("Pricing {'\|'} Acme")` | Pricing \| Acme (a `\|` that isn't a plural form) |

Plural forms are separated by `|` and picked by the language's own rules (`Intl.PluralRules`, for the locale's
`language`). English has two forms
(one, other), Slovenian four (one, two, few, other), Polish three. A translation lists as many forms as its language
has, in that order:

```json
{ "{count} apple | {count} apples": "{count} jabolko | {count} jabolki | {count} jabolka | {count} jabolk" }
```

One form more than that puts a form for 0 first, as vue-i18n's `no apples | one apple | {count} apples` does.

Keys can also be ids, `t('home.title')`, with the default language's catalog giving the text, nested or not:
`{ "home": { "title": "Welcome" } }` is `home.title`, as in vue-i18n. Text as the key is the easier way: the code
reads as the page does, and a missing translation shows the default language, not an id.

A missing translation comes from the language's base language first (`pt-br` from `pt`), then `fallbackLocale`, then
the default language.

### More of vue-i18n

| You write | You get |
|---|---|
| `te('home.badge')` | whether the page's language has it translated |
| `tm('features')` with `rt(item)` | the messages under a key: `["Fast", "Small"]` for `features.0`, `features.1` |
| `"title": "Welcome to @:brand"` in a catalog | a linked message, written in when the app is built; `@.upper:brand`, `@.lower:`, `@.capitalize:` too |
| `$n(1234.5)`, `$n(9.99, 'currency')` | `1.234,5`, `9,99 €` in German: `Intl.NumberFormat`, with the named formats of `numberFormats` |
| `$d(date, 'short')`, `$d(date, { dateStyle: 'long' })` | the date as the page's language writes it, with `datetimeFormats` |
| `$i18n.t('…')`, `useNuxtApp().$i18n` | the same as `useI18n()` |

`te()` and `tm()` are built in like `t()`, so their key is a literal too. `d` and `n` come from `useI18n()`.

### A sentence with a component in it

When a link or a component sits in the middle of a sentence, keep the sentence whole for the translator and put the
component in a slot:

```vue
<i18n-t keypath="Read {page} to learn more." tag="p">
  <template #page>
    <nuxt-link to="/docs">{{ t('the docs') }}</nuxt-link>
  </template>
</i18n-t>
```

`keypath` has to be a literal attribute, not `:keypath`. `:plural="count"` picks a plural form, as in vue-i18n.

### Words for one component

A component can carry its own translations in an `<i18n>` block. Its `t()` calls look there first, then in the
catalogs. That's for the odd word that means something else in one place: "Empty" the verb on a button where the rest
of the app has "Empty" the adjective. It isn't for size: wherever a word is kept, a page's scripts carry only the words
they use, so every new key goes to the catalogs.

```vue
<template>
  <button>{{ t('Empty') }}</button>
</template>

<i18n lang="json">
{
  "en": { "Empty": "Empty" },
  "de": { "Empty": "Leeren" },
  "sl": { "Empty": "Izprazni" }
}
</i18n>
```

A block can also hold one language, as vue-i18n allows: `<i18n lang="json" locale="de">{ "Empty": "Leeren" }</i18n>`,
one block per language. `wordbake extract` joins them into one.

`useI18n()` returns the same `t`, so code written for vue-i18n (`const { t } = useI18n()`) keeps working, and so do
`$t` in templates and `this.$t()` in a component written with the Options API.

## Languages in the URL

Every page has a route per language, named as @nuxtjs/i18n names them: `/de/about` is `about___de`. `strategy` says
where the language goes:

| `strategy` | English (default) | German |
|---|---|---|
| `prefix_except_default` (the default) | `/about` | `/de/about` |
| `prefix` | `/en/about` | `/de/about` |
| `prefix_and_default` | `/about` and `/en/about` | `/de/about` |
| `no_prefix` | `/about` | `/about`, by a cookie and the browser's languages |

**A path per language.** A page can have its own path in a language, as with @nuxtjs/i18n's `customRoutes: 'meta'`:

```ts
// app/pages/about.vue, <script setup>
definePageMeta({ i18n: { paths: { de: '/ueber-uns', sl: '/o-nas' } } })
```

That's `/de/ueber-uns` and `/sl/o-nas`, and `/about` in a language it doesn't name (the file's path). Params are written
as in file names (`/blog/[slug]`) or as vue-router writes them (`/blog/:slug`), the same ones in every language. Links
(`localePath('/about')`, `<nuxt-link-locale to="/about">`), the language switch, hreflang, redirects and prerendering
all use each language's path. Nuxt reads it when the app is built, so it has to be written out (no variables), and a
route rule is for one path: give such a page's rule for each language's path.

Link to a page in the page's language with `<nuxt-link-locale>` or `useLocalePath()`, and to this page in another
language with `<switch-locale-path-link>` or `useSwitchLocalePath()`:

```vue
<script setup lang="ts">
const localePath = useLocalePath()
const switchLocalePath = useSwitchLocalePath()
</script>

<template>
  <nuxt-link-locale to="/about">
    {{ t('About') }}
  </nuxt-link-locale>
  <nuxt-link :to="localePath('/pricing')">
    {{ t('Pricing') }}
  </nuxt-link>
  <nuxt-link :to="localePath({ name: 'blog-slug', params: { slug } })">
    {{ post.title }}
  </nuxt-link>
  <switch-locale-path-link locale="de">
    Deutsch
  </switch-locale-path-link>
</template>
```

A plain `<NuxtLink to="/about">` goes to the default language's page, as with @nuxtjs/i18n. A link into another
language loads that page anew (its scripts are in its language); a link within one navigates as any link does.

**A visitor's language.** `detectBrowserLanguage` works as @nuxtjs/i18n's: a visitor who comes to `/` and whose browser
prefers German is sent to `/de`, once. The cookie (`i18n_redirected`) then remembers the language of the last page they
saw. `redirectOn: 'all'` sends them from every page, `'no prefix'` from every page without a prefix, `alwaysRedirect`
on every visit, and `detectBrowserLanguage: false` never. API routes are never redirected.

**Search engines.** `useLocaleHead()` gives each page's `<html lang dir>`, its URL in every language (`hreflang`,
`x-default`), its canonical URL and `og:locale`. Set `baseUrl` so prerendered pages have the right origin:

```ts
// app/app.vue, <script setup>
useHead(useLocaleHead())
```

`useRouteBaseName()` gives a route's name without its language (`about`), `useLocaleRoute()` the resolved route.

## Switching languages

```vue
<script setup lang="ts">
const { locale, locales, setLocale } = useI18n()
</script>

<template>
  <select :value="locale" @change="setLocale(($event.target as HTMLSelectElement).value)">
    <option v-for="l in locales" :key="l.code" :value="l.code" :lang="l.language">
      {{ l.name }}
    </option>
  </select>
</template>
```

- `locale`: the page's language. Setting it is `setLocale()`.
- `locales`: `{ code, name, language, dir }` for each language. `name` is the language's own name for itself
  ("Deutsch", "Slovenščina") unless you give one; `dir` is `rtl` for Arabic, Hebrew, Persian and the rest.
- `setLocale(code)`: loads this page in that language (`/de/about`; with `no_prefix`, the same URL with the cookie
  set). The scripts are different per language, so a switch loads the page, it doesn't re-render it.
  `nuxtApp.hook('i18n:beforeLocaleSwitch', ctx => …)` runs first and can change `ctx.newLocale`.
- Also there, as in @nuxtjs/i18n: `localeCodes`, `localeProperties`, `defaultLocale`, `strategy`,
  `getBrowserLocale()`, `getLocaleCookie()`, `setLocaleCookie(code)`.

`<html lang dir>` is set to the page's language.

## Rendering modes

Each language's words are in its own scripts, so something has to pick a page's scripts before they load: the server
when it renders the page, or, for a page written ahead of time, a small script inline in it that does what the server
would (the URL, then the cookie, then the browser's languages).

| Mode | The page's language |
|---|---|
| Server rendering (`nuxi build`) | the server's choice, for every request |
| `nuxi generate`, `prerender` route rules | every page written once per language (`/de/about/index.html`); at `/`, the inline script sends a visitor to theirs |
| `ssr: false`, from the server | the server points the shell at the language's scripts |
| `ssr: false` on a static host (`nuxi generate`) | the shell's inline script loads the language's scripts |
| `swr`, `isr`, `cache` route rules, a CDN | cached per URL, so per language; a response that depends on the cookie says `Vary: Cookie, Accept-Language` |

With `no_prefix`, the URL doesn't say the language, so a page written ahead of time can only be in one: the build
warns. And Nitro's own `swr`/`cache` keep one copy per URL, whatever its `Vary`: use a prefix strategy with them.

## On the server

`t()` in server routes answers in the language of the request. `getLocale()` says which one that is:

```ts
// server/api/hello.get.ts
export default defineEventHandler(() => ({
  message: t('Hello from the server ({locale}).', { locale: getLocale() }),
}))
```

For work outside a request, or in someone else's language (an email to another user, a background job), wrap it in
`withLocale`:

```ts
await withLocale(user.locale, () => sendMail(user.email, t('Your export is ready')))
```

`useTranslation(event)` gives a `t` for that event's language, as @nuxtjs/i18n's does.

A request's language is its URL's (`/de/…`), else the visitor's: the cookie, then `Accept-Language` (`de-AT` finds
`de`), then the default. An API route has no language in its URL, so it answers in the visitor's, and says so with
`Vary: Cookie, Accept-Language`.

To decide the visitor's language yourself (a signed-in user's setting, the domain), set `event.context.locale` in a
server middleware. It runs after wordbake's detection and wins over it, for API routes and for where `/` sends them
(with `no_prefix`, for the pages too):

```ts
// server/middleware/locale.ts
export default defineEventHandler(async (event) => {
  const user = await findUser(event)
  if (user?.locale)
    event.context.locale = user.locale
})
```

## The catalogs

`i18n/locales/<code>.json`, one per language, from the project's root (and from each layer's, for layers that have
their own), flat or nested. A value starting with `TODO_TRANSLATION: ` hasn't been translated yet: the page shows the
fallback's text in its place.

**In dev**, a key you write is added to every catalog when you save the file: the default language gets the text, the
others `TODO_TRANSLATION: <text>`. Turn that off with `autoExtract: false`.

**`wordbake extract`** goes through the whole project (app, server, shared, layers) and brings the catalogs in line
with the code: it adds keys that are missing, removes keys nothing uses any more and keeps every translation that's
still used. A key `te()` asks about, one under a `tm()` and one a message links to are kept. A nested file stays
nested, each key where it was (a new one where the other languages have it).

```sh
npx wordbake extract           # update the catalogs
npx wordbake extract --check            # in CI: fail if they're out of date (what's untranslated is counted)
npx wordbake extract --check --strict   # and if anything is left to translate
```

It also tidies `<i18n>` blocks: a key a component has in its block stays there, with every language listed.

## Other libraries' words

wordbake translates your project's code. A UI library's own labels ("Close", "No data available", a date picker's
month names) are in the library, and each library takes its language its own way. wordbake knows none of them; these
are the three cases you'll meet.

**The library takes text you hand it** (a prop, an option): hand it `t()`. It's baked in like the rest of your words.

```vue
<v-data-table :no-data-text="t('Nothing here yet')" />
```

**The library ships its own translations**: load the page's language in a plugin, with one `import()` per language
and the path written out in each. Each becomes a small chunk, and a page fetches only its own language's. The
language doesn't change while the page is open, so this runs once. Vuetify, with vuetify-nuxt-module, which waits for
its `vuetify:configuration` hook before it starts:

```ts
// app/plugins/vuetify-locale.ts
const packs = {
  de: () => import('vuetify/lib/locale/de.js'),
  sl: () => import('vuetify/lib/locale/sl.js'),
}

export default defineNuxtPlugin((nuxtApp) => {
  const code = useI18n().locale.value
  nuxtApp.hook('vuetify:configuration', async ({ vuetifyOptions }) => {
    const pack = await packs[code as keyof typeof packs]?.()
    vuetifyOptions.locale = { ...vuetifyOptions.locale, locale: code, fallback: 'en', messages: pack ? { [code]: pack.default } : {} }
  })
})
```

Any other library is the same: find where it takes its language, and a file per language it ships. If it only
exports every language from one module, that one chunk has them all. The chunk is one more request before the page
hydrates.

**Dates and numbers**: `$d` and `$n` (or `Intl` with `useI18n().locale`) know every language and cost nothing to
download.

**A library that learns a language from a bare import** (`import 'dayjs/locale/de'`, which dayjs-nuxt's `locales`
writes): Nitro's production build drops an import that binds nothing, unless its module is in `moduleSideEffects`.
The server then renders the default language where the browser renders the page's, and hydration complains. List
them:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  nitro: { moduleSideEffects: ['dayjs/locale/'] },
})
```

A library whose components call vue-i18n's `useI18n()` themselves needs vue-i18n, which wordbake isn't.

## Options

```ts
export default defineNuxtConfig({
  modules: ['wordbake'],
  wordbake: {
    locales: ['en', 'de'], // codes, or { code, name?, language?, dir? }
    defaultLocale: 'en', // the first of locales by default
    strategy: 'prefix_except_default', // or 'prefix', 'prefix_and_default', 'no_prefix'
    detectBrowserLanguage: { // or false: the URL (and with no_prefix the cookie setLocale writes) only
      useCookie: true, // remember the language, so a visitor is sent to it once
      cookieKey: 'i18n_redirected',
      cookieDomain: undefined, // '.example.com' to share it with subdomains
      cookieSecure: false,
      cookieCrossOrigin: false, // SameSite=None; Secure, for a site in another site's iframe
      redirectOn: 'root', // or 'all', 'no prefix'
      alwaysRedirect: false,
      fallbackLocale: undefined, // when the browser asks for none of ours; the default language otherwise
    },
    baseUrl: 'https://example.com', // for useLocaleHead's absolute URLs
    fallbackLocale: { 'de-ch': ['de'] }, // or 'en', ['de', 'en']; base language and default are implied
    numberFormats: { de: { currency: { style: 'currency', currency: 'EUR' } } }, // $n(9.99, 'currency')
    datetimeFormats: { en: { short: { dateStyle: 'short' } } }, // $d(date, 'short')
    dir: 'i18n/locales', // the catalogs' folder, from the root of the project and of each layer
    autoExtract: true, // add new keys to the catalogs while nuxi dev runs
  },
})
```

A locale as an object:

| | |
|---|---|
| `code` | In the URL, the cookie and the catalog's file name: `de`, `pt-br`. |
| `name` | For a language switcher. By default the language's name in itself (`Intl.DisplayNames`). |
| `language` | The BCP 47 tag for `<html lang>`, hreflang and plural rules. The code by default. |
| `dir` | `<html dir>`: `ltr`, `rtl` or `auto`. The language's own by default (`Intl.Locale`). |

## How it works

**Each call becomes its text.** A Vite transform finds every `t('…')`, `$t('…')` and `<i18n-t keypath="…">` with a
literal key in the project's files and replaces it with a call that carries an id: `t('Hello, {name}!', { name })`
becomes `__t('__WB_3f9a1c27e0__', { name })`.

**On the server and in dev**, each file registers its own messages in every language, and `__t` looks the id up in
the language of the request. That's why dev shows every language without a rebuild, and why an edit to a catalog shows
up on the next reload.

**In the browser's production build**, once Vite has written the chunks, wordbake rewrites them. For the default
language the ids are replaced in place. For each other language it writes a copy, to `/_nuxt/<code>/`, of the chunks
that contain words and of those that import them, with the ids replaced by that language's text. Chunks without
words stay where they are and are shared by every language. So that the entry's copies stay small, the code it loads
that has no words and can't reach any (Vue, most of Nuxt's runtime, most libraries) gets a chunk of its own: in the
benchmark's app, 190 KB that every language shares, and a 9 KB copy of the entry per language.

**Every page has a route per language** (`/de/about`, named `about___de`), added when Nuxt reads the pages, so
everything Nuxt does by path (its 404s, payloads, prerendering, route rules) sees each language's pages. A route rule
for `/about` applies to `/de/about` too, and what's prerendered is prerendered in every language. A page with a path per
language (`i18n.paths`) gets that path in its route, and a list of those pages goes to the app and the server, so
that a URL can be put into another language without the router.

**When a page is rendered**, the server points its `<script>` and `modulepreload` tags at the folder of the page's
language. A Slovenian page loads `/_nuxt/sl/entry.js`, which imports the shared chunk and `/_nuxt/sl/index.js`, and
the browser never sees an English or German word. In the script, `__t('Živjo, {name}!', { name })` only has to fill
in the values.

**A page written ahead of time** has nobody to point its tags. A prerendered page has its language's tags already
(its URL said which); at `/` it gets an inline script that sends a visitor to their language. An SPA's shell gets one
that writes its script tags for the visitor's language. Both run the same functions the server does, from their
source.

What's left at run time is a function that fills placeholders and picks plural forms, 0.8 KB minified. There is no
message compiler, no catalog to fetch and no lookup.

## Limitations

- **Keys have to be literals.** `t(variable)` can't be replaced when the app is built, so it shows the key itself,
  untranslated (the build warns about each file that does it). Map to literal calls instead:
  ```ts
  const label = { open: () => t('Open'), closed: () => t('Closed') }[status]()
  ```
  Server code (`server/`) is the exception: its `t()` looks keys up when called, so a variable works there.
- **A language switch loads the page.** The page's scripts are in its language; another language is another set of
  scripts. Within a language, navigation is client-side as always.
- **A page's params are the same in every language.** Its path can differ (`i18n.paths`), but a slug per language
  (`/blog/hello`, `/de/blog/hallo`) can't: `useSetI18nParams` is there, and a no-op. Paths come from page meta only,
  not from nuxt.config (`customRoutes: 'config'`) or `defineI18nRoute`. Nor is there a domain per language
  (`differentDomains`): with `no_prefix`, a server middleware can set `event.context.locale` by the domain.
- **With `prefix`, only `/` is sent to a language.** Another path without a prefix is a 404.
- **Pages written ahead of time with `no_prefix` are in the default language** (see
  [Rendering modes](#rendering-modes)).
- **The inline script of a page written ahead of time** needs `script-src 'unsafe-inline'` (or its hash) under a
  Content Security Policy.
- **More files on disk.** Every language gets a copy of each chunk with words in it. In the benchmark's app with 24
  languages, the client folder is 4.7 MB, against 0.6 MB with @nuxtjs/i18n (see [the benchmarks](BENCHMARKS.md)).
  A visitor still downloads one copy, but switching languages downloads that language's copies.
- **The message format is vue-i18n's, without custom modifiers or a custom message compiler**: `{name}`, `{'@'}`
  literals, `|` plurals by the language's rules, linked messages with `upper`, `lower` and `capitalize`. Messages that
  arrive at run time (`defineI18nLocale` loading from an API, `setLocaleMessage`) can't be: the words are in the
  scripts.
- **Only your project's files are transformed** (and its layers'), not packages in `node_modules`.
- **`t`, `te` and `tm` are taken by name.** Any call `t('…')` with a literal in your project's code is taken as a
  translation (`$t('…')`, `this.$t('…')`, `$i18n.t('…')` and `nuxtApp.$i18n.t('…')` too; another object's method,
  like `i18n.t('…')`, isn't). Don't name another function `t`, `te` or `tm`.
- **It turns on Nitro's `experimental.asyncContext`**, so a `useHead()` getter evaluated after the render still knows
  the request's language.

## Coming from @nuxtjs/i18n

Rename `i18n` to `wordbake` in nuxt.config. `locales` (`code`, `name`, `language`, `dir`), `defaultLocale`,
`strategy`, `detectBrowserLanguage` and `baseUrl` mean what they meant. From `i18n.config.ts`, `fallbackLocale`,
`numberFormats` and `datetimeFormats` move into the module's options. Each language's messages go in
`i18n/locales/<code>.json`, nested as they were (`file`/`files` per locale and `lazy` don't apply: a page has only its
own language's words anyway).

| @nuxtjs/i18n | wordbake |
|---|---|
| `const { t, te, tm, rt, d, n, locale } = useI18n()` | the same, or just `t()` |
| `$t`, `$te`, `$tm`, `$rt`, `$d`, `$n`, `$i18n` | the same |
| `this.$t('…')` (Options API), `nuxtApp.$i18n.t('…')` | the same |
| `t('key', { n })`, `t('key', count)`, linked messages | the same |
| `<i18n-t keypath="…">` | the same, with a literal `keypath` |
| `<i18n>` blocks | the same (JSON; one with every language, or one per `locale`) |
| `useLocalePath`, `useLocaleRoute`, `useSwitchLocalePath`, `useRouteBaseName` | the same |
| `<NuxtLinkLocale>`, `<SwitchLocalePathLink>`, `useLocaleHead` | the same |
| `setLocale(code)`, `locale.value = code` | the same, and it loads the page in that language |
| `i18n:beforeLocaleSwitch` | the same; `i18n:localeSwitched` isn't (the page loads anew) |
| `useTranslation(event)` on the server | the same, or just `t()` |
| `definePageMeta({ i18n: { paths } })` (`customRoutes: 'meta'`) | the same |
| `customRoutes: 'config'`, `defineI18nRoute`, `differentDomains`, `defineI18nLocale` | not there (see [Limitations](#limitations)) |

## License

MIT
