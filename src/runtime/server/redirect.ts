import { defineEventHandler, sendRedirect, useRuntimeConfig } from '#imports'
import { defaultLocale, detect, locales, pages, strategy } from '#wordbake/server'
import { pathIn, prefixOf, redirectTarget, requestLocale } from '../detect'
import { boot, mayRedirect } from './plugin'
import { ERROR_PAGE, requestPath, vary } from './utils'

// With a prefix strategy, a visitor sent to their language's page, as @nuxtjs/i18n sends them (detect.ts decides):
// on `/` (redirectOn: 'root'), every path, or the unprefixed ones; with `prefix`, every path without one.
//
// Only page loads: a browser asks for a page with Accept: text/html (and Sec-Fetch-Dest: document), and `/` is
// always one. An API route has no language in its path and isn't sent anywhere.

const routing = { locales, defaultLocale, strategy, detect, pages }

export default defineEventHandler((event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD')
    return
  const { app } = useRuntimeConfig()
  // An error page, rendered for a request that came this far already: never sent elsewhere.
  if (event.path.startsWith(app.baseURL.replace(/\/$/, '') + ERROR_PAGE))
    return
  const path = requestPath(event, app.baseURL)
  const page = path === '/' || event.headers.get('sec-fetch-dest') === 'document' || /text\/html/.test(event.headers.get('accept') ?? '')
  if (!page || path.startsWith(`/${app.buildAssetsDir.replace(/^\/|\/$/g, '')}/`))
    return
  // Written ahead of time, `/` has no page with `prefix`: one whose script sends each visitor to theirs.
  if (import.meta.prerender) {
    if (strategy === 'prefix' && path === '/') {
      const fallback = app.baseURL.replace(/\/$/, '') + pathIn('/', defaultLocale, routing)
      return `<!DOCTYPE html><html><head>${boot(app.baseURL, `location.replace(${JSON.stringify(fallback)})`)}<noscript><meta http-equiv="refresh" content="0; url=${fallback}"></noscript></head></html>`
    }
    return
  }
  const found = event.context.wordbake
  if (!found)
    return
  // Whether the visitor's cookie or languages could send them elsewhere from here: then a cache must tell them apart.
  if (mayRedirect(path))
    vary(event)
  // The app's own middleware may have chosen the visitor's language (event.context.locale) for a path without one.
  const chosen = prefixOf(path, routing) ? found : { ...found, locale: requestLocale(event.context, routing) ?? found.locale }
  const to = redirectTarget(path, chosen, routing, pathIn)
  if (to) {
    const query = event.path.includes('?') ? event.path.slice(event.path.indexOf('?')) : ''
    return sendRedirect(event, app.baseURL.replace(/\/$/, '') + to + query, 302)
  }
})
