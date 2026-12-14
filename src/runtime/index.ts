import type { Ref } from 'vue'
import { readonly, ref } from 'vue'
import { reloadNuxtApp, tryUseNuxtApp } from '#app'
import { cookie, defaultLocale, locales } from '#build/wordbake.options.mjs'
import { formatCall } from './format'

// What the build turns t('…') into: __t('__WB_<id>__', params, count).
//
// In the browser's production build the id is already the text itself: the bundle was written once per language
// after it was built, so __t only fills placeholders. On the server and in dev each module registers its own messages
// in every language (__register, from an import the transform adds) and __t looks them up in the language of the
// request.

const SPECIALIZED = import.meta.client && !import.meta.dev
const registry: Record<string, string[]> = {}
const codes = locales.map(l => l.code)
const browserLocale = ref(defaultLocale)

export function __register(entries: Record<string, string[]>) {
  Object.assign(registry, entries)
}

/** Set by the Nitro plugin: the request's language, from Nitro's async context. */
const requestLocale = Symbol.for('wordbake:locale')

/**
 * The language being rendered: the request's on the server, the page's in the browser. On the server the Nuxt app's
 * (a variable read while rendering), else Nitro's async context: a useHead() getter is read after the app has
 * rendered, where there's no Nuxt app to ask.
 */
export function currentLocale(): string {
  if (!import.meta.server)
    return browserLocale.value
  return (tryUseNuxtApp() as any)?._wordbakeLocale ?? (globalThis as any)[requestLocale]?.() ?? defaultLocale
}

function text(id: string, locale: string) {
  if (SPECIALIZED)
    return id
  const texts = registry[id]
  return texts ? texts[codes.indexOf(locale)] ?? texts[0]! : id
}

export function __t(id: string, a?: unknown, b?: unknown): string {
  const locale = currentLocale()
  return formatCall(text(id, locale), a, b, locale)
}

/** The message as written, placeholders and plural forms and all, for <i18n-t>. */
export function __tr(id: string): string {
  return text(id, currentLocale())
}

/** Set once per page by the plugin: a switch reloads the page, so nothing has to follow it. */
export function setBrowserLocale(code: string) {
  browserLocale.value = code
}

export type Params = Record<string, unknown>

/**
 * `key` in the page's language, `{name}` filled from `params`; with a count, `one | many` picks the form the count
 * takes (and `{count}` is it). Every `t('…')` written with a literal key is replaced by its text when the app is built:
 * this function itself only ever sees a key known at run time, which reads as itself.
 */
export function t(key: string, params?: Params | number, count?: number): string {
  return formatCall(key, params, count, currentLocale())
}

/** The same as t(), as vue-i18n names it in templates and plain .ts. */
export const $t = t

/** Switches to `code`: keeps it in the cookie and reloads the page, which then loads that language's scripts. */
export function setLocale(code: string) {
  if (import.meta.server || !codes.includes(code) || code === browserLocale.value)
    return
  document.cookie = `${cookie}=${encodeURIComponent(code)}; path=/; max-age=31536000; samesite=lax`
  reloadNuxtApp({ force: true })
}

export interface I18n {
  t: typeof t
  /** The page's language. It doesn't change while the page is open: setLocale reloads it. */
  locale: Readonly<Ref<string>>
  locales: { code: string, name: string, language: string }[]
  setLocale: typeof setLocale
}

/** vue-i18n's useI18n, as far as it goes here: every scope is the same, so its options don't matter. */
export function useI18n(_options?: { useScope?: 'local' | 'global' | 'parent' }): I18n {
  if (!import.meta.server)
    return { t, locale: readonly(browserLocale), locales, setLocale }
  const app = tryUseNuxtApp() as any
  const locale = app ? (app._wordbakeLocaleRef ??= readonly(ref(currentLocale()))) : readonly(ref(currentLocale()))
  return { t, locale, locales, setLocale }
}
