import type { H3Event } from 'h3'
import { AsyncLocalStorage } from 'node:async_hooks'
import { catalogs, defaultLocale, fallbacks, locales, strategy } from '#wordbake/server'
import { requestLocale } from '../detect'
import { formatCall, link } from '../format'

// t() for server code (API routes, emails, jobs): the catalogs, looked up when called, in the language of the request
// being answered, or of the job withLocale() runs. Keys are found by `wordbake extract` here as in the app.

const TODO = 'TODO_TRANSLATION: '
const codes = locales.map(l => l.code)
const jobLocale = new AsyncLocalStorage<string>()

/** Where Nuxt renders an error page, as a request of its own. */
export const ERROR_PAGE = '/__nuxt_error'

/** The path of a request without the app's baseURL and query: `/de/about`. */
export function requestPath(event: { path?: string }, baseURL: string) {
  const full = event.path || '/'
  const path = full.split('?')[0]!
  const own = path.startsWith(baseURL) ? `/${path.slice(baseURL.length)}` : path
  // Nuxt renders an error page with a request of its own, /__nuxt_error?url=<the page's path>: the page's language and
  // scripts are the page's.
  if (own === ERROR_PAGE)
    return (new URLSearchParams(full.slice(full.indexOf('?') + 1)).get('url') || '/').split(/[?#]/)[0]!
  return own
}

/** The response differs by the visitor's cookie and languages: a cache must keep one per language. */
export function vary(event: { node?: { res?: { headersSent?: boolean, getHeader: (n: string) => unknown, setHeader: (n: string, v: string) => void } } }) {
  const res = event.node?.res
  if (!res || res.headersSent)
    return
  const current = String(res.getHeader('vary') ?? '')
  if (!/accept-language/i.test(current))
    res.setHeader('vary', current ? `${current}, Cookie, Accept-Language` : 'Cookie, Accept-Language')
}

function requestEvent(): H3Event | undefined {
  try {
    return (globalThis as any)[Symbol.for('wordbake:event')]?.()
  }
  catch {}
}

/** The language of the job or request being answered; the default outside both. */
export function getLocale(): string {
  const job = jobLocale.getStore()
  if (job)
    return job
  // The request's, through Nitro's async context (plugin.ts sets the getter). Not from its URL: it's the visitor's.
  const event = requestEvent()
  if (event && strategy !== 'no_prefix' && !event.context.wordbake?.url)
    vary(event)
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
  const raw = (k: string) => [locale, ...(fallbacks[locale] ?? [])].map(c => usable(all[c]?.[k])).find(Boolean)
  return formatCall(link(raw(key) ?? key, raw), params, count, locales.find(l => l.code === locale)?.language ?? locale)
}

/** @nuxtjs/i18n's: a t() for `event`'s language (any server code's t() already answers in it). */
export async function useTranslation(event?: H3Event) {
  const locale = event && requestLocale(event.context, { locales })
  return (key: string, params?: Record<string, unknown> | number, count?: number) => locale ? withLocale(locale, () => t(key, params, count)) : t(key, params, count)
}
