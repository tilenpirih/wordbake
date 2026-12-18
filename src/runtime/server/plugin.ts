import type { NitroApp } from 'nitropack/types'
import { defineNitroPlugin, useEvent, useRuntimeConfig } from '#imports'
import { defaultLocale, detect, locales, localized, pages, strategy } from '#wordbake/server'
import { detectLocale, localeFromPath, pathIn, prefixOf, redirectTarget, requestLocale } from '../detect'
import { requestPath, vary } from './utils'

// Each request's language, and a page in another language than the default loading its scripts from that language's
// copy (/_nuxt/<code>/X.js, written by the build: src/specialize.ts).
//
// A page written ahead of time (prerendered, or an SPA's shell on a static host) has nobody to choose for its visitor:
// it gets a small inline script that does in the browser what the server does (detect.ts, run from its source).

const routing = { locales, defaultLocale, strategy, detect, pages }
const json = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c')

// Typed by hand: in a pnpm project Nuxt's #imports types for Nitro point at a path TypeScript can't resolve.
export default defineNitroPlugin((nitroApp: NitroApp) => {
  const { app } = useRuntimeConfig()
  const assetsDir = `/${app.buildAssetsDir.replace(/^\/|\/$/g, '')}/`

  // The URL's language, else the visitor's. A server middleware of the app's own may set event.context.locale after
  // this (a signed-in person's choice); a page's URL still decides the page's (plugin.ts).
  nitroApp.hooks.hook('request', (event) => {
    const path = requestPath(event, app.baseURL)
    const found = detectLocale(event.headers.get('cookie'), event.headers.get('accept-language'), routing)
    const url = prefixOf(path, routing)
    event.context.wordbake = { ...found, url }
    event.context.locale ??= url ?? found.locale
    // A response chosen by the cookie or the browser differs by them: a cache must keep one per language.
    if (strategy === 'no_prefix' && !path.startsWith(assetsDir))
      vary(event)
  })
  // The request, and its language for t() anywhere in the render (a useHead() getter read after it included).
  ;(globalThis as any)[Symbol.for('wordbake:event')] = () => useEvent()
  ;(globalThis as any)[Symbol.for('wordbake:locale')] = () => {
    try {
      return requestLocale(useEvent().context, routing)
    }
    catch {
      return undefined
    }
  }

  const files = new Set(localized.files)
  const prefix = `${(app.cdnURL || app.baseURL).replace(/\/$/, '')}${assetsDir}`
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const assets = new RegExp(`"${escaped}([\\w.-]+\\.js)"`, 'g')
  const own = (name: string) => files.has(name)
  let warned = false

  nitroApp.hooks.hook('render:html', (html, { event }) => {
    const path = requestPath(event, app.baseURL)
    const locale = localeFromPath(path, routing) ?? requestLocale(event.context, routing) ?? defaultLocale
    const shell = html.bodyAppend.join('').includes('data-ssr="false"')
    const ahead = import.meta.prerender

    // An SPA's shell on a static host: which language's scripts it loads is for its visitor's browser to say.
    if (ahead && shell && files.size) {
      const tags: string[] = []
      const head = html.head.join('').replace(/<script type="importmap">[\s\S]*?<\/script>|<link rel="modulepreload"[^>]*>|<script type="module"[^>]*><\/script>/g, (tag) => {
        tags.push(tag)
        return tags.length === 1 ? '<!--wordbake-->' : ''
      })
      const names = [...files].map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
      const write = `const tags = ${json(tags.join(''))}; document.write(locale === o.defaultLocale ? tags : tags.replace(new RegExp(${json(`(["'])${escaped}(${names})\\1`)}, 'g'), '$1' + ${json(prefix)} + locale + '/$2$1'))`
      // A function, not a string: in a replacement string `$&`, `$'` and $` are patterns, and the script's source has them.
      html.head = [head.replace('<!--wordbake-->', () => boot(app.baseURL, write))]
      return
    }
    // A prerendered page where a visitor may be sent to their language: the browser decides it, as the server would.
    if (ahead && !shell && mayRedirect(path))
      html.head.unshift(boot(app.baseURL, ''))

    if (!files.size || !localized.locales.includes(locale))
      return
    // Attributes and the import map only: the page's text can't have a bare `"` in them (escaped as &quot; or \").
    let pointed = 0
    const point = (part: string) => part.replace(assets, (match, name: string) => own(name) && ++pointed ? `"${prefix}${locale}/${name}"` : match)
    html.head = html.head.map(point)
    html.bodyPrepend = html.bodyPrepend.map(point)
    html.bodyAppend = html.bodyAppend.map(point)
    // Nuxt writes the entry's tags another way now: the page would run the default language's scripts.
    if (!pointed && !warned) {
      warned = true
      console.warn(`wordbake: found no script of ${prefix} to point at /${locale}/ in a page`)
    }
  })
})

/** Whether a visitor at `path` may be sent elsewhere (redirect.ts decides it on a live server). */
export function mayRedirect(path: string) {
  if (strategy === 'no_prefix')
    return false
  if (strategy === 'prefix' && !prefixOf(path, routing))
    return true
  return detect.browser && (detect.redirectOn === 'all' || (detect.redirectOn === 'no prefix' ? !prefixOf(path, routing) : path === '/'))
}

/**
 * The inline script of a page written ahead of time: sends the visitor to their language's page if they should go
 * (as redirect.ts would), else runs `then` with `locale`, the page's language.
 */
export function boot(baseURL: string, then: string) {
  return `<script>(() => {
const o = ${json(routing)}, base = ${json(baseURL)}
const found = (${detectLocale})(document.cookie, navigator.languages.join(','), o)
const path = '/' + location.pathname.slice(base.length)
const to = (${redirectTarget})(path, found, o, ${pathIn})
if (to) return location.replace(base.replace(/\\/$/, '') + to + location.search + location.hash)
const locale = (${localeFromPath})(path, o) ?? found.locale
${then}
})()</script>`
}
