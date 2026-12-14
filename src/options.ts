import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// What the module and the CLI (wordbake extract) both read: the options in nuxt.config, resolved, and the catalogs.

export interface LocaleOption {
  /** The code in cookies and file names: `sl`, `pt-br`. */
  code: string
  /** As the language switcher shows it; the language's own name for itself by default (`Slovenščina`). */
  name?: string
  /** The BCP 47 tag for `<html lang>` and `Intl` (plural rules); the code by default. */
  language?: string
}

export interface ModuleOptions {
  /** The languages, as codes or objects. The first one is the default unless `defaultLocale` says otherwise. */
  locales?: (string | LocaleOption)[]
  /** The language the keys are written in, and the one a visitor gets when nothing else says. */
  defaultLocale?: string
  /** The catalogs' folder, from the project's root (and each layer's): `<dir>/<code>.json`. */
  dir?: string
  /** The cookie that keeps a visitor's choice (setLocale writes it). */
  cookie?: string
  /** In `nuxi dev`, add a key you've just written to the catalogs, to be translated there. */
  autoExtract?: boolean
}

export interface Locale { code: string, name: string, language: string }

export interface Resolved {
  locales: Locale[]
  codes: string[]
  defaultLocale: string
  dir: string
  cookie: string
  autoExtract: boolean
}

/** A value a person has translated: there, not empty, and not what extract leaves for them. */
export const TODO = 'TODO_TRANSLATION: '
export const isTranslated = (value: unknown): value is string => typeof value === 'string' && value !== '' && !value.startsWith(TODO)

function nameOf(code: string) {
  try {
    const name = new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code
    return name.charAt(0).toLocaleUpperCase(code) + name.slice(1)
  }
  catch {
    return code
  }
}

export function resolveOptions(options: ModuleOptions = {}): Resolved {
  const locales = (options.locales?.length ? options.locales : ['en']).map((l): Locale => {
    const o = typeof l === 'string' ? { code: l } : l
    return { code: o.code, name: o.name ?? nameOf(o.code), language: o.language ?? o.code }
  })
  const codes = locales.map(l => l.code)
  const defaultLocale = options.defaultLocale ?? codes[0]!
  if (!codes.includes(defaultLocale))
    throw new Error(`wordbake: defaultLocale "${defaultLocale}" isn't one of the locales (${codes.join(', ')})`)
  return {
    locales,
    codes,
    defaultLocale,
    dir: options.dir ?? 'i18n/locales',
    cookie: options.cookie ?? 'locale',
    autoExtract: options.autoExtract ?? true,
  }
}

export function readJson(file: string): Record<string, string> {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      return {}
    throw new Error(`wordbake: ${file} isn't valid JSON (${(error as Error).message})`)
  }
}

/**
 * The catalogs per language, merged over the project and its layers (`roots`, the project's first): the first
 * translation of a key wins, so a layer's translation isn't hidden by the project's untranslated copy of it.
 */
export function readCatalogs(roots: string[], options: Resolved): Record<string, Record<string, string>> {
  return Object.fromEntries(options.codes.map((code) => {
    const merged: Record<string, string> = {}
    for (const root of roots) {
      for (const [key, value] of Object.entries(readJson(join(root, options.dir, `${code}.json`)))) {
        if (!(key in merged) || (!isTranslated(merged[key]) && isTranslated(value)))
          merged[key] = value
      }
    }
    return [code, merged]
  }))
}

/** A catalog as wordbake writes it: keys sorted, two spaces. */
export function serializeCatalog(messages: Record<string, string>) {
  return `${JSON.stringify(Object.fromEntries(Object.keys(messages).sort().map(k => [k, messages[k]])), null, 2)}\n`
}
