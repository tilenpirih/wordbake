import codes from '../../.work/codes.json'

export default defineNuxtConfig({
  extends: ['../../.work/base'],
  modules: ['wordbake'],
  // The language in a cookie, as the @nuxtjs/i18n app keeps it: the same pages, the same requests.
  wordbake: { locales: codes, dir: '../../.work/locales', strategy: 'no_prefix', detectBrowserLanguage: { cookieKey: 'locale' } },
  nitro: { compressPublicAssets: { brotli: true } },
  devtools: { enabled: false },
  telemetry: false,
  compatibilityDate: '2026-12-01',
})
