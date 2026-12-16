export default defineNuxtConfig({
  modules: ['wordbake', '@pinia/nuxt'],
  // English is the default (the first); the keys are its text. Each language's words are in i18n/locales/<code>.json.
  // Its pages are at /, Slovenian's at /sl, German's at /de.
  wordbake: {
    locales: ['en', { code: 'sl', language: 'sl-SI' }, 'de'],
  },
  devtools: { enabled: false },
  compatibilityDate: '2026-12-01',
  // The other ways to render it, which test/e2e builds: `nuxi build --envName <name>` (or nuxi generate).
  $env: {
    // The language in a cookie and the browser's languages, not the URL.
    'no-prefix': { wordbake: { strategy: 'no_prefix' }, buildDir: '.nuxt-no-prefix', nitro: { output: { dir: '.output-no-prefix' } } },
    // nuxi generate: every page written ahead of time, in every language.
    'static': { buildDir: '.nuxt-static', nitro: { output: { dir: '.output-static' } } },
    // Every language prefixed, English at /en too: / only sends visitors to theirs. Under a path, /base/, as on
    // GitHub Pages.
    'prefix': { wordbake: { strategy: 'prefix' }, app: { baseURL: '/base/' }, buildDir: '.nuxt-prefix', nitro: { output: { dir: '.output-prefix' } } },
    // A single-page app: rendered in the browser, from a server or from a static host (nuxi generate).
    'spa': { ssr: false, buildDir: '.nuxt-spa', nitro: { output: { dir: '.output-spa' } } },
  },
})
