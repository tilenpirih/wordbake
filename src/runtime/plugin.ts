import { bundleLocale, vuetifyMessages } from 'virtual:wordbake-data'
import { defineNuxtPlugin, useHead, useRequestEvent, useState } from '#app'
import { defaultLocale, locales } from '#build/wordbake.options.mjs'
import { $t, __t, __tr, setBrowserLocale } from './index'

// The page's language, decided once on the server (runtime/server/plugin.ts: the cookie, then the browser's
// languages, unless the app set event.context.locale itself) and handed over in the payload. A production bundle in
// the browser is that language already (the server picked its copy), so it's the one to trust there.
export default defineNuxtPlugin({
  name: 'wordbake',
  order: -30,
  setup(nuxtApp) {
    const state = useState('wordbake:locale', () => useRequestEvent()?.context.locale ?? defaultLocale)
    if (bundleLocale && bundleLocale !== state.value)
      console.error(`wordbake: the page says ${state.value}, its scripts are in ${bundleLocale}`)
    const locale: string = bundleLocale ?? state.value
    if (import.meta.server)
      (nuxtApp as any)._wordbakeLocale = locale
    else
      setBrowserLocale(locale)

    // For templates of components without <script setup> (the transform's import is in <script setup> otherwise).
    Object.assign(nuxtApp.vueApp.config.globalProperties, { __t, __tr, $t })
    useHead({ htmlAttrs: { lang: locales.find(l => l.code === locale)?.language ?? locale } })
    // Vuetify's own labels follow it (vuetify-nuxt-module).
    nuxtApp.hook('vuetify:configuration' as any, ({ vuetifyOptions }: { vuetifyOptions: { locale?: Record<string, any> } }) => {
      vuetifyOptions.locale = {
        ...vuetifyOptions.locale,
        locale,
        fallback: defaultLocale,
        messages: { ...vuetifyOptions.locale?.messages, ...vuetifyMessages(locale) },
      }
    })
  },
})
