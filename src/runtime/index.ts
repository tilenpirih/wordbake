import type { ComputedRef, Ref, WritableComputedRef } from 'vue'
import { formats } from 'virtual:wordbake-data'
import { computed, readonly, ref } from 'vue'
import { reloadNuxtApp, tryUseNuxtApp, useNuxtApp, useRouter } from '#app'
import { defaultLocale, detect, locales, pages, strategy } from '#build/wordbake.options.mjs'
import { detectLocale, pathIn } from './detect'
import { formatCall } from './format'

// What the build turns t('…') into: __t('__WB_<id>__', params, count), and te/tm into __te/__tm.
//
// In the browser's production build the id is already the text itself: the bundle was written once per language
// after it was built, so __t only fills placeholders. On the server and in dev each module registers its own messages
// in every language (__register, from an import the transform adds) and __t looks them up in the language of the
// request.

const SPECIALIZED = import.meta.client && !import.meta.dev
const registry: Record<string, string[]> = {}
const codes = locales.map(l => l.code)
const browserLocale = ref(defaultLocale)
const routing = { locales, defaultLocale, strategy, detect, pages }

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

const languageOf = (code: string) => locales.find(l => l.code === code)?.language ?? code

/** The language being rendered as a BCP 47 tag (`sl-SI`), for Intl: plural rules, numbers, dates. */
export const currentLanguage = () => languageOf(currentLocale())

function text(id: string, locale: string) {
  if (SPECIALIZED)
    return id
  const texts = registry[id]
  return texts ? texts[codes.indexOf(locale)] ?? texts[0]! : id
}

export function __t(id: string, a?: unknown, b?: unknown): string {
  const locale = currentLocale()
  return formatCall(text(id, locale), a, b, languageOf(locale))
}

/** The message as written, placeholders and plural forms and all, for <i18n-t>. */
export function __tr(id: string): string {
  return text(id, currentLocale())
}

/** te('…'): the build wrote '1' where the page's language has the key translated. */
export function __te(id: string): boolean {
  return text(id, currentLocale()) === '1'
}

/** tm('…'): the build wrote the messages under the key as JSON. */
export function __tm(id: string): any {
  return JSON.parse(text(id, currentLocale()))
}

/** Set once per page by the plugin: a switch loads the page again, so nothing has to follow it. */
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
  return formatCall(key, params, count, currentLanguage())
}

/** The same as t(), as vue-i18n names it in templates and plain .ts. */
export const $t = t

/** Whether the page's language has `key` translated. Built in for a literal key; a key known at run time is never there. */
export function te(_key: string, _locale?: string): boolean {
  return false
}
export const $te = te

/** The messages under `key` (an object, or an array for `list.0`, `list.1`…). Built in for a literal key, as te(). */
export function tm(_key: string): any {
  return {}
}
export const $tm = tm

/** A message you already have (one of tm()'s), formatted as t() formats its own. */
export function rt(message: string, params?: Params | number, count?: number): string {
  return formatCall(message, params, count, currentLanguage())
}
export const $rt = rt

type Named<T> = string | (T & { key?: string, locale?: string })

function intlOptions<T extends object>(kind: 'number' | 'datetime', format: Named<T> | undefined, code: string): T | undefined {
  if (!format)
    return undefined
  const { key, locale: _, ...rest } = typeof format === 'string' ? { key: format } as { key: string, locale?: string } : format
  return { ...(key ? formats(code)?.[kind]?.[key] : undefined), ...rest } as T
}

/** vue-i18n's n(): `value` as the page's language writes numbers, in a named format (`numberFormats`) or with options. */
export function $n(value: number | bigint, format?: Named<Intl.NumberFormatOptions>, locale?: string): string {
  const code = locale ?? (typeof format === 'object' ? format.locale : undefined) ?? currentLocale()
  return new Intl.NumberFormat(languageOf(code), intlOptions('number', format, code)).format(value)
}

/** vue-i18n's d(): a date as the page's language writes it, in a named format (`datetimeFormats`) or with options. */
export function $d(value: Date | number | string, format?: Named<Intl.DateTimeFormatOptions>, locale?: string): string {
  const code = locale ?? (typeof format === 'object' ? format.locale : undefined) ?? currentLocale()
  return new Intl.DateTimeFormat(languageOf(code), intlOptions('datetime', format, code)).format(typeof value === 'string' ? new Date(value) : value)
}

/** The cookie that remembers a visitor's language, as `detectBrowserLanguage` sets it up. */
export function setLocaleCookie(code: string) {
  if (import.meta.server)
    return
  const parts = [`${detect.cookieKey}=${encodeURIComponent(code)}`, 'path=/', 'max-age=31536000', detect.cookieCrossOrigin ? 'samesite=none' : 'samesite=lax']
  if (detect.cookieDomain)
    parts.push(`domain=${detect.cookieDomain}`)
  if (detect.cookieSecure || detect.cookieCrossOrigin)
    parts.push('secure')
  document.cookie = parts.join('; ')
}

export function getLocaleCookie(): string | undefined {
  return import.meta.server ? undefined : detectLocale(document.cookie, '', routing).cookie
}

/** The first of the browser's languages this app has, or null. */
export function getBrowserLocale(): string | null {
  if (import.meta.server)
    return null
  return detectLocale('', navigator.languages.join(','), routing).browser ?? null
}

/**
 * Switches to `code`: the same page in that language, which loads its own scripts. With a prefix strategy that's
 * the page's URL in that language; with no_prefix, the cookie says it and the page loads again.
 */
export async function setLocale(code: string): Promise<void> {
  if (import.meta.server || !codes.includes(code) || code === browserLocale.value)
    return
  const nuxtApp = useNuxtApp()
  const ctx = { oldLocale: browserLocale.value, newLocale: code, initialSetup: false, context: nuxtApp }
  await nuxtApp.callHook('i18n:beforeLocaleSwitch', ctx)
  if (!codes.includes(ctx.newLocale) || ctx.newLocale === browserLocale.value)
    return
  if (strategy === 'no_prefix' || detect.useCookie)
    setLocaleCookie(ctx.newLocale)
  if (strategy === 'no_prefix')
    return reloadNuxtApp({ force: true })
  const router = useRouter()
  location.assign(router.resolve(pathIn(router.currentRoute.value.fullPath, ctx.newLocale, routing)).href)
}

type LocaleObject = (typeof locales)[number]

export interface I18n {
  t: typeof t
  te: (key: string, locale?: string) => boolean
  tm: (key: string) => any
  rt: typeof rt
  d: typeof $d
  n: typeof $n
  /** The page's language. Setting it is setLocale(): the page in that language loads. */
  locale: WritableComputedRef<string>
  locales: Readonly<Ref<LocaleObject[]>>
  localeCodes: Readonly<Ref<string[]>>
  availableLocales: string[]
  localeProperties: ComputedRef<LocaleObject>
  defaultLocale: string
  strategy: typeof strategy
  setLocale: typeof setLocale
  getLocaleCookie: typeof getLocaleCookie
  setLocaleCookie: typeof setLocaleCookie
  getBrowserLocale: typeof getBrowserLocale
}

/** vue-i18n's and @nuxtjs/i18n's useI18n, as far as it goes here: every scope is the same, so its options don't matter. */
export function useI18n(_options?: { useScope?: 'local' | 'global' | 'parent' }): I18n {
  // On the server, one per request (the app's); in the browser, the page's language for as long as it's open.
  const app = import.meta.server ? tryUseNuxtApp() as any : null
  const current: Ref<string> = !import.meta.server ? browserLocale : app ? (app._wordbakeLocaleRef ??= readonly(ref(currentLocale()))) : readonly(ref(currentLocale()))
  return {
    t,
    te,
    tm,
    rt,
    d: $d,
    n: $n,
    locale: computed({ get: () => current.value, set: code => void setLocale(code) }),
    locales: readonly(ref(locales)) as Readonly<Ref<LocaleObject[]>>,
    localeCodes: readonly(ref(codes)) as Readonly<Ref<string[]>>,
    availableLocales: codes,
    localeProperties: computed(() => locales.find(l => l.code === current.value) ?? locales[0]!),
    defaultLocale,
    strategy,
    setLocale,
    getLocaleCookie,
    setLocaleCookie,
    getBrowserLocale,
  }
}
