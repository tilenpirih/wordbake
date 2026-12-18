import type { ComputedRef } from 'vue'
import type { RouteLocationNormalizedLoaded, RouteLocationRaw, RouteLocationResolved } from 'vue-router'
import { computed } from 'vue'
import { useCookie, useRequestHeaders, useRequestURL, useRoute, useRouter, useRuntimeConfig } from '#app'
import { baseUrl, defaultLocale, detect, locales, pages, strategy } from '#build/wordbake.options.mjs'
import { detectLocale, pathIn } from './detect'
import { currentLocale } from './index'

// @nuxtjs/i18n's routing composables. Every page has a route per language (module.ts): `about___de` at /de/about.
// A link to another language's page loads that page anew (plugin.ts): its scripts are in its language.

const routing = { locales, defaultLocale, strategy, detect, pages }
const join = (base: string, path: string) => base.replace(/\/$/, '') + path

/** A route's name without its language: `about___de` → `about`. */
function baseName(name: unknown): string | undefined {
  return typeof name === 'string' ? name.split('___')[0] : undefined
}

/** The path of `to` in `locale` (the page's by default). A string without a leading slash is a route's name. */
function localePath(to: RouteLocationRaw, locale = currentLocale(), router = useRouter()): string {
  const target = typeof to === 'string' && !to.startsWith('/') ? { name: to } : to
  if (typeof target === 'object' && 'name' in target && target.name != null && strategy !== 'no_prefix') {
    const name = `${baseName(target.name)}___${locale}`
    return router.resolve({ ...target, name } as RouteLocationRaw).fullPath
  }
  return pathIn(typeof target === 'string' ? target : router.resolve(target).fullPath, locale, routing)
}

/** The page being shown, in `locale`. */
function switchLocalePath(locale: string, route = useRoute()): string {
  return pathIn(route.fullPath, locale, routing)
}

// The composables take the router and the route when they're called, in setup, so what they return also works where
// there's no Nuxt app to ask: in a useHead() getter, which the server reads after the page has rendered.
export function useLocalePath() {
  const router = useRouter()
  return (to: RouteLocationRaw, locale?: string): string => localePath(to, locale, router)
}
export function useLocaleRoute() {
  const router = useRouter()
  return (to: RouteLocationRaw, locale?: string): RouteLocationResolved => router.resolve(localePath(to, locale, router))
}
export function useSwitchLocalePath() {
  const route = useRoute()
  return (locale: string): string => switchLocalePath(locale, route)
}
export function useRouteBaseName() {
  const current = useRoute()
  return (route: RouteLocationNormalizedLoaded | string = current) => baseName(typeof route === 'string' ? route : route.name)
}
export const $localePath = localePath
export const $switchLocalePath = switchLocalePath
export const $getRouteBaseName = (route: RouteLocationNormalizedLoaded | string = useRoute()) => baseName(typeof route === 'string' ? route : route.name)

/** @nuxtjs/i18n's, for a page whose params differ per language. Here a page's params are the same in every language. */
export const useSetI18nParams = () => (_params: Record<string, unknown>) => {}

/** The first of the browser's languages this app has, or null (from Accept-Language on the server). */
export function useBrowserLocale(): string | null {
  // useRequestHeaders: useRequestHeader is only in #app from Nuxt 4.6
  const header = import.meta.server ? useRequestHeaders(['accept-language'])['accept-language'] : navigator.languages.join(',')
  return detectLocale('', header, routing).browser ?? null
}

/** The language the cookie remembers. */
export const useCookieLocale = () => useCookie<string>(detect.cookieKey, { default: () => '' })

interface HeadOptions { dir?: boolean, lang?: boolean, seo?: boolean }
interface LocaleHead {
  htmlAttrs: { lang?: string, dir?: 'ltr' | 'rtl' | 'auto' }
  link: ({ key: string, rel: 'alternate', hreflang: string, href: string } | { key: string, rel: 'canonical', href: string })[]
  meta: { key: string, property: string, content: string }[]
}

/**
 * @nuxtjs/i18n's: `<html lang dir>`, and with `seo` the page in every language (hreflang, x-default), its canonical
 * URL and og:locale. Pass it to useHead(). The URLs are absolute: set `baseUrl` for prerendered pages.
 */
export function useLocaleHead({ dir = true, lang = true, seo = true }: HeadOptions = {}): ComputedRef<LocaleHead> {
  const route = useRoute()
  const origin = baseUrl || useRequestURL().origin
  const appBase = useRuntimeConfig().app.baseURL
  const url = (path: string) => origin + join(appBase, path)
  return computed(() => {
    const code = currentLocale()
    const current = locales.find(l => l.code === code) ?? locales[0]!
    const head: LocaleHead = { htmlAttrs: {}, link: [], meta: [] }
    if (lang)
      head.htmlAttrs.lang = current.language
    if (dir)
      head.htmlAttrs.dir = current.dir
    if (seo && strategy !== 'no_prefix') {
      for (const l of locales)
        head.link.push({ key: `i18n-alt-${l.language}`, rel: 'alternate', hreflang: l.language, href: url(pathIn(route.path, l.code, routing)) })
      head.link.push({ key: 'i18n-xd', rel: 'alternate', hreflang: 'x-default', href: url(pathIn(route.path, defaultLocale, routing)) })
      head.link.push({ key: 'i18n-can', rel: 'canonical', href: url(route.path) })
      head.meta.push({ key: 'i18n-og', property: 'og:locale', content: current.language.replace('-', '_') })
      head.meta.push({ key: 'i18n-og-url', property: 'og:url', content: url(route.path) })
      for (const l of locales.filter(l => l.code !== code))
        head.meta.push({ key: `i18n-og-alt-${l.language}`, property: 'og:locale:alternate', content: l.language.replace('-', '_') })
    }
    return head
  })
}
