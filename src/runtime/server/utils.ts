import { AsyncLocalStorage } from 'node:async_hooks'
import { catalogs, defaultLocale, locales } from '#wordbake/server'
import { formatCall } from '../format'

// t() for server code (API routes, emails, jobs): the catalogs, looked up when called, in the language of the request
// being answered, or of the job withLocale() runs. Keys are found by `wordbake extract` here as in the app.

const TODO = 'TODO_TRANSLATION: '
const codes = locales.map(l => l.code)
const jobLocale = new AsyncLocalStorage<string>()

/** The language of the job or request being answered; the default outside both. */
export function getLocale(): string {
  const job = jobLocale.getStore()
  if (job)
    return job
  // The request's, through Nitro's async context (plugin.ts sets the getter).
  return (globalThis as any)[Symbol.for('wordbake:locale')]?.() ?? defaultLocale
}

/** Runs `fn` in `locale` (an email to someone else, a background job for one person). */
export function withLocale<T>(locale: string | null | undefined, fn: () => T): T {
  return jobLocale.run(locale && codes.includes(locale) ? locale : defaultLocale, fn)
}

const usable = (value: string | undefined) => value && !value.startsWith(TODO) ? value : undefined

/** `key` in the request's language, as the app's t(): `{name}` from params, `one | many` by a count. */
export function t(key: string, params?: Record<string, unknown> | number, count?: number): string {
  const locale = getLocale()
  const all = catalogs()
  return formatCall(usable(all[locale]?.[key]) ?? usable(all[defaultLocale]?.[key]) ?? key, params, count, locale)
}
