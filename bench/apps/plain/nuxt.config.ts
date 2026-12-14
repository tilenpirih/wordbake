// The control: the same app with the English written in, no translations.
export default defineNuxtConfig({
  extends: ['../../.work/plain'],
  nitro: { compressPublicAssets: { brotli: true } },
  devtools: { enabled: false },
  telemetry: false,
  compatibilityDate: '2026-12-01',
})
