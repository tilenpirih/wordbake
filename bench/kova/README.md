# Kova: a real app

Kova is a self-hosted git forge, a full Nuxt 4 and Vuetify app, where wordbake started. Its
`main` branch used @nuxtjs/i18n 10 as vue-i18n is usually set up for a large app: each component's words in its
`<i18n>` block (`useI18n({ useScope: 'local' })`), compiled into the component in every language, and the words many
components share in a file per language, loaded for the page's language. wordbake was first Kova's own module, on a
branch; these compare the two.

The same pages, the same data, Chromium on a 4G-like connection (70 ms, 9 Mbit/s), nothing cached, medians of 3.
Measured with Kova's `scripts/bench/i18n.mjs`, which does what `bench/run.mjs` here does.

- `nuxt-i18n-2.json`, `wordbake-2.json`: English and Slovenian, 7 pages each, and a client-side navigation.
- `nuxt-i18n-<n>.txt`, `wordbake-<n>.txt`: 2, 6, 12 and 24 languages. Beyond English and Slovenian the languages are
  pseudo-translations (the generator's), so the catalogs are full in each.

These were measured before wordbake gave the entry's library code a chunk of its own: the client folder below is
larger than it would be now. What a page loads is the same.
