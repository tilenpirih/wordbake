# wordbake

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

| | no translations | @nuxtjs/i18n | wordbake |
|---|---|---|---|
| JS and catalog over the wire | 83 KB | 209 KB | 102 KB |
| Hydrated | 231 ms | 436 ms | 243 ms |
| Server CPU per render | 0.68 ms | 1.47 ms | 0.73 ms |
| Client files on disk | 0.4 MB | 0.6 MB | 4.6 MB |

The cost is the last line: each language gets its own copy of the scripts that have words in them.

## Contents

- [Install](#install)
- [Writing text](#writing-text)
- [Switching languages](#switching-languages)
- [On the server](#on-the-server)
- [The catalogs](#the-catalogs)
- [Options](#options)
- [How it works](#how-it-works)
- [Limitations](#limitations)
- [Coming from @nuxtjs/i18n](#coming-from-nuxtjsi18n)
- [Benchmarks](BENCHMARKS.md) · [Working on wordbake](DEVELOPING.md) · [The demo](demo/)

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

The first language is the default. Its text is what you write in the code, so the keys are plain English (or
whatever the first language is). Each language's words go in `i18n/locales/<code>.json`:

```json
{
  "Hello, {name}!": "Hallo, {name}!",
  "{count} apple | {count} apples": "{count} Apfel | {count} Äpfel"
}
```

You don't have to write those files by hand. Run `nuxi dev`, write `t('Some text')` anywhere, save, and the key shows
up in every catalog for someone to translate (see [The catalogs](#the-catalogs)).

Needs Nuxt 4 and server-side rendering: the server picks each page's language (see [Limitations](#limitations)).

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

The key has to be a string literal, written in the call: that's what the build can see and replace. See
[Limitations](#limitations) for keys known only at run time.

### Values and plurals

| You write | You get |
|---|---|
| `t('Hello, {name}!', { name: 'Ana' })` | Hello, Ana! |
| `t('{count} file \| {count} files', { count: 3 })` | 3 files |
| `t('{count} file \| {count} files', 3)` | 3 files (`{count}` and `{n}` take the count) |
| `t('{n} new \| {n} new', { n: 2 }, 2)` | 2 new (params and a count) |
| `t('Write to hello{\'@\'}example.com')` | Write to hello@example.com (`{'…'}` is a literal) |

Plural forms are separated by `|` and picked by the language's own rules (`Intl.PluralRules`). English has two forms
(one, other), Slovenian four (one, two, few, other), Polish three. A translation lists as many forms as its language
has, in that order:

```json
{ "{count} apple | {count} apples": "{count} jabolko | {count} jabolki | {count} jabolka | {count} jabolk" }
```

Keys can also be ids, `t('home.title')`, with the default language's catalog giving the text. Text as the key is the
easier way: the code reads as the page does, and a missing translation shows the default language, not an id.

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
of the app has "Empty" the adjective.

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

`useI18n()` returns the same `t`, so code written for vue-i18n (`const { t } = useI18n()`) keeps working, and so does
`$t` in templates.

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

- `locale`: the page's language (read-only).
- `locales`: `{ code, name, language }` for each language. `name` is the language's own name for itself ("Deutsch",
  "Slovenščina") unless you give one.
- `setLocale(code)`: keeps the choice in a cookie and reloads the page. The scripts are different per language, so a
  switch is a reload, not a re-render.

A visitor's language is decided on the server for every request: the cookie, then the browser's `Accept-Language`
(`de-AT` finds `de`), then the default. `<html lang>` is set to it.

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

To decide the language yourself (a signed-in user's setting, the domain), set `event.context.locale` in a server
middleware. It runs after wordbake's detection and wins over it:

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
their own). A value starting with `TODO_TRANSLATION: ` hasn't been translated yet: the page shows the default
language's text in its place.

**In dev**, a key you write is added to every catalog when you save the file: the default language gets the text, the
others `TODO_TRANSLATION: <text>`. Turn that off with `autoExtract: false`.

**`wordbake extract`** goes through the whole project (app, server, shared, layers) and brings the catalogs in line
with the code: it adds keys that are missing, removes keys nothing uses any more and keeps every translation that's
still used.

```sh
npx wordbake extract           # update the catalogs
npx wordbake extract --check   # in CI: fail if they're out of date or anything is untranslated
```

It also tidies `<i18n>` blocks: a key a component has in its block stays there, with every language listed.

### Vuetify

With [vuetify-nuxt-module](https://github.com/vuetifyjs/nuxt-module), Vuetify's own labels ("Close", "No data
available", the date picker) follow the page's language. Only that language's Vuetify messages are sent to the
browser.

## Options

```ts
export default defineNuxtConfig({
  modules: ['wordbake'],
  wordbake: {
    locales: ['en', 'de'], // codes, or { code, name?, language? }
    defaultLocale: 'en', // the first of locales by default
    dir: 'i18n/locales', // the catalogs' folder, from the root of the project and of each layer
    cookie: 'locale', // where setLocale keeps the choice
    autoExtract: true, // add new keys to the catalogs while nuxi dev runs
  },
})
```

A locale as an object:

| | |
|---|---|
| `code` | In the cookie and the catalog's file name: `de`, `pt-br`. |
| `name` | For a language switcher. By default the language's name in itself (`Intl.DisplayNames`). |
| `language` | The BCP 47 tag for `<html lang>` and plural rules. The code by default. |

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

**When a page is rendered**, the server points its `<script>` and `modulepreload` tags at the folder of the page's
language. A Slovenian page loads `/_nuxt/sl/entry.js`, which imports the shared chunk and `/_nuxt/sl/index.js`, and
the browser never sees an English or German word. In the script, `__t('Živjo, {name}!', { name })` only has to fill
in the values.

What's left at run time is a function that fills placeholders and picks plural forms, 0.8 KB minified. There is no
message compiler, no catalog to fetch and no lookup.

## Limitations

- **Keys have to be literals.** `t(variable)` can't be replaced when the app is built, so it shows the key itself,
  untranslated (the build warns about each file that does it). Map to literal calls instead:
  ```ts
  const label = { open: () => t('Open'), closed: () => t('Closed') }[status]()
  ```
  Server code (`server/`) is the exception: its `t()` looks keys up when called, so a variable works there.
- **A language switch reloads the page.** The page's scripts are in its language; another language is another set of
  scripts.
- **The language comes from a cookie or the browser, not the URL.** There are no `/de/…` routes, and no
  `useLocalePath`. A server middleware can set `event.context.locale` from anything it likes (a domain, a user's
  setting), but routing by a path prefix isn't built in.
- **It needs the server.** Each page's language is chosen when it's rendered. `nuxi generate` writes static pages
  that can't be chosen per visitor, and `ssr: false` hasn't been tried.
- **More files on disk.** Every language gets a copy of each chunk with words in it. In the benchmark's app with 24
  languages, the client folder is 4.6 MB, against 0.6 MB with @nuxtjs/i18n (see [the benchmarks](BENCHMARKS.md)).
  A visitor still downloads one copy, but switching languages downloads that language's copies.
- **The message format is the common part of vue-i18n's**: `{name}`, `{'@'}` literals and `|` plurals. Linked
  messages (`@:key`), modifiers and `$d`/`$n` aren't there. Use `Intl.DateTimeFormat` and `Intl.NumberFormat` with
  `useI18n().locale`.
- **Only your project's files are transformed** (and its layers'), not packages in `node_modules`.
- **`t` is taken by name.** Any call `t('…')` with a literal in your project's code is taken as a translation (a
  method like `i18n.t('…')` isn't). Don't name another function `t`.
- **It turns on Nitro's `experimental.asyncContext`**, so a `useHead()` getter evaluated after the render still knows
  the request's language.

## Coming from @nuxtjs/i18n

| @nuxtjs/i18n | wordbake |
|---|---|
| `const { t } = useI18n()` | the same, or just `t()` |
| `$t('key')` in templates | the same |
| `t('key', { n })`, `t('key', count)` | the same |
| `<i18n-t keypath="…">` | the same, with a literal `keypath` |
| `<i18n>` blocks | the same (JSON) |
| `setLocale(code)` | the same, and it reloads the page |
| `useLocalePath`, prefix strategies | not there: cookie and `Accept-Language` |
| `langDir` with `file` per locale | `i18n/locales/<code>.json` |
| `$d`, `$n`, linked messages | `Intl`, plain keys |

## License

MIT
