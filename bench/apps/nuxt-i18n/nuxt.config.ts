import codes from '../../.work/codes.json'

// @nuxtjs/i18n as its docs set it up: a file per language, loaded for the page's language; the language in a cookie
// (no_prefix), as wordbake keeps it.
export default defineNuxtConfig({
  extends: ['../../.work/base'],
  modules: ['@nuxtjs/i18n'],
  i18n: {
    restructureDir: '../../.work',
    langDir: 'locales',
    defaultLocale: 'en',
    strategy: 'no_prefix',
    locales: codes.map(code => ({ code, language: code, file: `${code}.json` })),
    detectBrowserLanguage: { useCookie: true, cookieKey: 'locale', fallbackLocale: 'en' },
  },
  nitro: { compressPublicAssets: { brotli: true } },
  devtools: { enabled: false },
  telemetry: false,
  compatibilityDate: '2026-12-01',
})
