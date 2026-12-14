import codes from '../../.work/codes.json'

export default defineNuxtConfig({
  extends: ['../../.work/base'],
  modules: ['wordbake'],
  wordbake: { locales: codes, dir: '../../.work/locales' },
  nitro: { compressPublicAssets: { brotli: true } },
  devtools: { enabled: false },
  telemetry: false,
  compatibilityDate: '2026-12-01',
})
