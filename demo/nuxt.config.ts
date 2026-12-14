export default defineNuxtConfig({
  modules: ['wordbake', '@pinia/nuxt'],
  // English is the default (the first); the keys are its text. Each language's words are in i18n/locales/<code>.json.
  wordbake: {
    locales: ['en', { code: 'sl', language: 'sl-SI' }, 'de'],
  },
  devtools: { enabled: false },
  compatibilityDate: '2026-12-01',
})
