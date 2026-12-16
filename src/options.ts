import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// What the module and the CLI (wordbake extract) both read: the options in nuxt.config, resolved, and the catalogs.
// The names are @nuxtjs/i18n's where it has the same thing, so its config moves over as it is.

export interface LocaleOption {
  /** The code in URLs, cookies and file names: `sl`, `pt-br`. */
  code: string
  /** As the language switcher shows it; the language's own name for itself by default (`Slovenščina`). */
  name?: string
  /** The BCP 47 tag for `<html lang>`, hreflang and `Intl` (plural rules); the code by default. */
  language?: string
  /** `<html dir>`: the language's own direction by default (`rtl` for Arabic, Hebrew, Persian…). */
  dir?: 'ltr' | 'rtl' | 'auto'
}

export interface DetectBrowserLanguage {
  /** Remember the visitor's language in a cookie: a redirect then happens once, not on every visit. */
  useCookie?: boolean
  cookieKey?: string
  cookieDomain?: string
  cookieSecure?: boolean
  /** SameSite=None; Secure, for a site shown in another site's iframe. */
  cookieCrossOrigin?: boolean
  /** With a prefix strategy, which paths send a visitor to their language: `/` only, every path, or unprefixed ones. */
  redirectOn?: 'root' | 'all' | 'no prefix'
  /** Redirect to the remembered language on every visit, not only the first. */
  alwaysRedirect?: boolean
  /** The language when the browser asks for none of ours; the default language otherwise. */
  fallbackLocale?: string
}

export type Strategy = 'no_prefix' | 'prefix_except_default' | 'prefix' | 'prefix_and_default'
export type Formats<T> = Record<string, Record<string, T>>

export interface ModuleOptions {
  /** The languages, as codes or objects. The first one is the default unless `defaultLocale` says otherwise. */
  locales?: (string | LocaleOption)[]
  /** The language the keys are written in, and the one a visitor gets when nothing else says. */
  defaultLocale?: string
  /**
   * Where a page's language is: in its URL (`/de/about`; every language but the default by default), or only in a
   * cookie and the browser's languages (`no_prefix`).
   */
  strategy?: Strategy
  /** Finding a visitor's language from the browser and remembering it; `false`: the URL or the default only. */
  detectBrowserLanguage?: DetectBrowserLanguage | false
  /** The site's origin (`https://example.com`), for the absolute URLs of useLocaleHead (hreflang, canonical). */
  baseUrl?: string
  /** vue-i18n's: the languages to take a missing translation from before the default (`{ 'de-ch': ['de'] }`). */
  fallbackLocale?: string | string[] | Record<string, string[]>
  /** vue-i18n's named formats for n()/$n, per language: `{ en: { currency: { style: 'currency', currency: 'USD' } } }`. */
  numberFormats?: Formats<Intl.NumberFormatOptions>
  /** vue-i18n's named formats for d()/$d, per language. */
  datetimeFormats?: Formats<Intl.DateTimeFormatOptions>
  /** The catalogs' folder, from the project's root (and each layer's): `<dir>/<code>.json`. */
  dir?: string
  /** In `nuxi dev`, add a key you've just written to the catalogs, to be translated there. */
  autoExtract?: boolean
}

export interface Locale { code: string, name: string, language: string, dir: 'ltr' | 'rtl' | 'auto' }

export interface Detect {
  /** Whether the browser's languages are looked at (and a redirect made). */
  browser: boolean
  useCookie: boolean
  cookieKey: string
  cookieDomain?: string
  cookieSecure: boolean
  cookieCrossOrigin: boolean
  redirectOn: 'root' | 'all' | 'no prefix'
  alwaysRedirect: boolean
  fallbackLocale?: string
}

export interface Resolved {
  locales: Locale[]
  codes: string[]
  defaultLocale: string
  strategy: Strategy
  detect: Detect
  baseUrl: string
  /** Per language, where a missing translation comes from, in order, the default language last. */
  fallbacks: Record<string, string[]>
  numberFormats: Formats<Intl.NumberFormatOptions>
  datetimeFormats: Formats<Intl.DateTimeFormatOptions>
  dir: string
  autoExtract: boolean
}

/** A value a person has translated: there, not empty, and not what extract leaves for them. */
export const TODO = 'TODO_TRANSLATION: '
export const isTranslated = (value: unknown): value is string => typeof value === 'string' && value !== '' && !value.startsWith(TODO)

/** The language's name in itself (`Slovenščina`), or undefined for a tag Intl doesn't know. */
function nameOf(tag: string) {
  try {
    const name = new Intl.DisplayNames([tag], { type: 'language', fallback: 'none' }).of(tag)
    return name && name.charAt(0).toLocaleUpperCase(tag) + name.slice(1)
  }
  catch {}
}

function dirOf(language: string): 'ltr' | 'rtl' {
  try {
    // getTextInfo() since V8 13, the textInfo getter before it.
    const l = new Intl.Locale(language) as Intl.Locale & { getTextInfo?: () => { direction?: string }, textInfo?: { direction?: string } }
    return (l.getTextInfo?.() ?? l.textInfo)?.direction === 'rtl' ? 'rtl' : 'ltr'
  }
  catch {
    return 'ltr'
  }
}

export function resolveOptions(options: ModuleOptions = {}): Resolved {
  const locales = (options.locales?.length ? options.locales : ['en']).map((l): Locale => {
    const o = typeof l === 'string' ? { code: l } : l
    // The code goes in URLs, route names, a cookie and a file name; the language to Intl, which throws on a bad one.
    if (typeof o.code !== 'string' || !/^[\w-]+$/.test(o.code))
      throw new Error(`wordbake: the locale code ${JSON.stringify(o.code)} should be letters, digits, - and _ only (de, pt-br)`)
    const language = o.language ?? o.code
    try {
      Intl.getCanonicalLocales(language)
    }
    catch {
      throw new Error(`wordbake: "${language}" isn't a BCP 47 language tag: give locale ${o.code} one, { code: ${JSON.stringify(o.code)}, language: 'en-US' }`)
    }
    return { code: o.code, name: o.name ?? nameOf(o.code) ?? nameOf(language) ?? o.code, language, dir: o.dir ?? dirOf(language) }
  })
  const codes = locales.map(l => l.code)
  const twice = codes.find((c, i) => codes.indexOf(c) !== i)
  if (twice)
    throw new Error(`wordbake: the locale ${twice} is listed twice`)
  const defaultLocale = options.defaultLocale ?? codes[0]!
  const known = (what: string, code: string | undefined) => {
    if (code !== undefined && !codes.includes(code))
      throw new Error(`wordbake: ${what} "${code}" isn't one of the locales (${codes.join(', ')})`)
  }
  known('defaultLocale', defaultLocale)
  const d = options.detectBrowserLanguage
  const detect: Detect = {
    browser: d !== false,
    useCookie: d !== false && (d?.useCookie ?? true),
    cookieKey: (d && d.cookieKey) || 'i18n_redirected',
    cookieDomain: (d && d.cookieDomain) || undefined,
    cookieSecure: !!(d && d.cookieSecure),
    cookieCrossOrigin: !!(d && d.cookieCrossOrigin),
    redirectOn: (d && d.redirectOn) || 'root',
    alwaysRedirect: !!(d && d.alwaysRedirect),
    fallbackLocale: (d && d.fallbackLocale) || undefined,
  }
  known('detectBrowserLanguage.fallbackLocale', detect.fallbackLocale)

  // vue-i18n's order: the language itself, its base language (pt-br → pt), the fallbacks given, the default.
  const f = options.fallbackLocale
  const fallbacks = Object.fromEntries(codes.map((code) => {
    const chain: string[] = []
    const given = typeof f === 'string' ? [f] : Array.isArray(f) ? f : f ? [...(f[code] ?? []), ...(f.default ?? [])] : []
    for (const c of [code.split('-')[0]!, ...given, defaultLocale]) {
      if (c !== code && codes.includes(c) && !chain.includes(c))
        chain.push(c)
    }
    return [code, chain]
  }))

  return {
    locales,
    codes,
    defaultLocale,
    strategy: options.strategy ?? 'prefix_except_default',
    detect,
    baseUrl: (options.baseUrl ?? '').replace(/\/$/, ''),
    fallbacks,
    numberFormats: options.numberFormats ?? {},
    datetimeFormats: options.datetimeFormats ?? {},
    dir: options.dir ?? 'i18n/locales',
    autoExtract: options.autoExtract ?? true,
  }
}

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

/** A catalog file as it's written: nested or flat. Missing reads as empty. */
export function readJson(file: string): Json {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      return {}
    throw new Error(`wordbake: ${file} isn't valid JSON (${(error as Error).message})`)
  }
}

/** `{ home: { title: 'Hi' }, list: ['a'] }` → `{ 'home.title': 'Hi', 'list.0': 'a' }`, as vue-i18n reads a key path. */
export function flatten(value: Json, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  if (typeof value === 'string') {
    out[prefix] = value
  }
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value))
      flatten(v, prefix ? `${prefix}.${k}` : k, out)
  }
  return out
}

/**
 * `messages` laid out as the files had them: a key where its own file had it (nested or flat), else where another
 * language's file has it, else at the top as it is. Keys sorted, so the files diff well.
 */
export function nest(messages: Record<string, string>, ...originals: Json[]): Json {
  const paths = new Map<string, (string | number)[]>()
  const walk = (v: Json, path: (string | number)[]) => {
    if (typeof v === 'string') {
      if (!paths.has(path.join('.')))
        paths.set(path.join('.'), path)
    }
    else if (v && typeof v === 'object') {
      Object.entries(v).forEach(([k, c]) => walk(c, [...path, Array.isArray(v) ? Number(k) : k]))
    }
  }
  originals.forEach(o => walk(o ?? {}, []))
  const out: Record<string, any> = {}
  for (const key of Object.keys(messages).sort()) {
    const path = paths.get(key) ?? [key]
    let node = out
    for (const [i, seg] of path.slice(0, -1).entries())
      node = node[seg] ??= typeof path[i + 1] === 'number' ? [] : {}
    node[path.at(-1)!] = messages[key]
  }
  return out
}

/**
 * The catalogs per language, merged over the project and its layers (`roots`, the project's first): the first
 * translation of a key wins, so a layer's translation isn't hidden by the project's untranslated copy of it.
 */
export function readCatalogs(roots: string[], options: Resolved): Record<string, Record<string, string>> {
  return Object.fromEntries(options.codes.map((code) => {
    const merged: Record<string, string> = {}
    for (const root of roots) {
      for (const [key, value] of Object.entries(flatten(readJson(join(root, options.dir, `${code}.json`))))) {
        if (!(key in merged) || (!isTranslated(merged[key]) && isTranslated(value)))
          merged[key] = value
      }
    }
    return [code, merged]
  }))
}

/** A catalog as wordbake writes it: laid out as the files were (see nest), two spaces. */
export function serializeCatalog(messages: Record<string, string>, ...originals: Json[]) {
  return `${JSON.stringify(nest(messages, ...originals), null, 2)}\n`
}
