import codes from '../../.work/codes.json'

// nuxt-i18n-micro as its docs set it up: a root file per language and one per page (bench/generate.mjs), the page's
// fetched for the page's language; the language in a cookie (no_prefix), as the other apps keep it.
export default defineNuxtConfig({
  extends: ['../../.work/micro'],
  modules: ['nuxt-i18n-micro'],
  i18n: {
    locales: codes.map(code => ({ code, iso: code })),
    defaultLocale: 'en',
    strategy: 'no_prefix',
    localeCookie: 'locale',
  },
  nitro: { compressPublicAssets: { brotli: true } },
  devtools: { enabled: false },
  telemetry: false,
  compatibilityDate: '2026-12-01',
})
