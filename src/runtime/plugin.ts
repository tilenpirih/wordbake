import { bundleLocale } from 'virtual:wordbake-data'
import { defineNuxtPlugin, useHead, useRequestEvent, useRouter, useRuntimeConfig, useState } from '#app'
import { defaultLocale, detect, locales, strategy } from '#build/wordbake.options.mjs'
import { detectLocale, localeFromPath, requestLocale } from './detect'
import { $d, $n, $rt, $t, $te, $tm, __t, __te, __tm, __tr, getLocaleCookie, setBrowserLocale, setLocaleCookie, useI18n } from './index'
import { $getRouteBaseName, $localePath, $switchLocalePath } from './routing'

// The page's language: its URL's (/de/about), or with no_prefix the request's (the cookie, then the browser's
// languages, unless the app set event.context.locale itself). Decided on the server and handed over in the payload;
// for a page the server didn't render (ssr: false, a static host) decided here the same way. A production bundle in
// the browser is that language already (the server, or the static page's script, picked its copy): it's the one to
// trust there.
const routing = { locales, defaultLocale, strategy, detect }

export default defineNuxtPlugin({
  name: 'wordbake',
  order: -30,
  setup(nuxtApp) {
    const state = useState('wordbake:locale', () => {
      if (import.meta.server)
        return localeFromPath(nuxtApp.ssrContext!.url, routing) ?? requestLocale(useRequestEvent()?.context ?? {}, routing) ?? defaultLocale
      const base = useRuntimeConfig().app.baseURL
      const path = location.pathname.startsWith(base) ? `/${location.pathname.slice(base.length)}` : location.pathname
      return localeFromPath(path, routing) ?? detectLocale(document.cookie, navigator.languages.join(','), routing).locale
    })
    if (bundleLocale && bundleLocale !== state.value)
      console.error(`wordbake: the page says ${state.value}, its scripts are in ${bundleLocale}`)
    const locale: string = bundleLocale ?? state.value
    if (import.meta.server) {
      (nuxtApp as any)._wordbakeLocale = locale
      // The server's t() and the script tags (server/plugin.ts) go by it too.
      const event = useRequestEvent()
      if (event)
        event.context.locale = locale
    }
    else {
      setBrowserLocale(locale)
      // Remembered, so a redirect to the visitor's language happens once (and `/` knows it with alwaysRedirect).
      if (strategy !== 'no_prefix' && detect.useCookie && getLocaleCookie() !== locale)
        setLocaleCookie(locale)
      // A link to another language's page loads that page: its scripts are in its language.
      if (strategy !== 'no_prefix') {
        nuxtApp.hook('app:mounted', () => {
          const router = useRouter()
          router.beforeEach((to) => {
            const target = localeFromPath(to.path, routing)
            if (!target || target === locale)
              return
            location.assign(router.resolve(to.fullPath).href)
            return false
          })
        })
      }
    }

    // For templates of components without <script setup> (the transform's import is in <script setup> otherwise).
    Object.assign(nuxtApp.vueApp.config.globalProperties, { __t, __tr, __te, __tm, $t, $te, $tm, $rt, $d, $n, $localePath, $switchLocalePath, $getRouteBaseName })
    const current = locales.find(l => l.code === locale)
    useHead({ htmlAttrs: { lang: current?.language ?? locale, dir: current?.dir ?? 'ltr' } })
    // With what the build turns nuxtApp.$i18n.t('…') into: nuxtApp.$i18n.__t('<id>').
    return { provide: { i18n: { ...useI18n(), __t, __te, __tm } } }
  },
})
