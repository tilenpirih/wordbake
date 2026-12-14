import type { NitroApp } from 'nitropack/types'
import { defineNitroPlugin, useEvent, useRuntimeConfig } from '#imports'
import { cookie, defaultLocale, locales, localized } from '#wordbake/server'
import { detectLocale } from './detect'

// Each request's language (detect.ts), and a page in another language than the default loading its scripts from
// that language's copy (/_nuxt/<code>/X.js, written by the build: src/specialize.ts).

// Typed by hand: in a pnpm project Nuxt's #imports types for Nitro point at a path TypeScript can't resolve.
export default defineNitroPlugin((nitroApp: NitroApp) => {
  // A server middleware of the app's own may set event.context.locale after this (a signed-in person's choice).
  nitroApp.hooks.hook('request', (event) => {
    event.context.locale ??= detectLocale(event.headers, { locales, defaultLocale, cookie })
  })
  // The request's language for t() anywhere in the render, a useHead() getter read after it included.
  ;(globalThis as any)[Symbol.for('wordbake:locale')] = () => {
    try {
      return useEvent().context.locale as string | undefined
    }
    catch {
      return undefined
    }
  }
  if (!localized.files.length)
    return
  const files = new Set(localized.files)
  const { app } = useRuntimeConfig()
  const prefix = `${(app.cdnURL || app.baseURL).replace(/\/$/, '')}/${app.buildAssetsDir.replace(/^\/|\/$/g, '')}/`
  const assets = new RegExp(`"${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([\\w.-]+\\.js)"`, 'g')
  let warned = false
  nitroApp.hooks.hook('render:html', (html, { event }) => {
    const locale = event.context.locale
    if (!locale || !localized.locales.includes(locale))
      return
    // Attributes and the import map only: the page's text can't have a bare `"` in them (escaped as &quot; or \").
    let pointed = 0
    const point = (part: string) => part.replace(assets, (match, name: string) => files.has(name) && ++pointed ? `"${prefix}${locale}/${name}"` : match)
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
