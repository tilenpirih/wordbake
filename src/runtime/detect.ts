// Which language a request, a URL or a visitor is in. Shared by the server, the app, and the inline script of pages
// written ahead of time (prerendered, or an SPA's shell on a static host), which runs these very functions' source:
// so they use nothing from outside themselves, and call each other only through `o`'s helpers or by name.

export interface Routing {
  locales: { code: string, language: string }[]
  defaultLocale: string
  strategy: 'no_prefix' | 'prefix_except_default' | 'prefix' | 'prefix_and_default'
  detect: { browser: boolean, cookieKey: string, redirectOn: 'root' | 'all' | 'no prefix', alwaysRedirect: boolean, fallbackLocale?: string }
  /** The pages whose path differs per language (definePageMeta `i18n.paths`): per language, its path without the prefix. */
  pages?: Record<string, string>[]
}

export interface Found {
  /** The language the cookie remembers, if it's one of ours. */
  cookie?: string
  /** The first of the browser's languages we have (an exact tag first, then the language alone: de-AT finds de). */
  browser?: string
  /** The cookie's, else the browser's, else the fallback, else the default. */
  locale: string
}

/** A visitor's language, from the Cookie and Accept-Language headers (document.cookie, navigator.languages). */
export function detectLocale(cookieHeader: string | null | undefined, acceptLanguage: string | null | undefined, o: Routing): Found {
  const codes = o.locales.map(l => l.code)
  let cookie: string | undefined
  for (const part of (cookieHeader || '').split(/;\s*/)) {
    if (part.startsWith(`${o.detect.cookieKey}=`)) {
      try {
        cookie = decodeURIComponent(part.slice(o.detect.cookieKey.length + 1))
      }
      catch {}
    }
  }
  if (cookie !== undefined && !codes.includes(cookie))
    cookie = undefined
  let browser: string | undefined
  if (o.detect.browser) {
    const wanted = (acceptLanguage || '').split(',').map((part) => {
      const [tag = '', q] = part.trim().toLowerCase().split(';q=')
      return { tag, q: q === undefined ? 1 : Number(q) }
    }).filter(w => w.tag && w.tag !== '*').sort((a, b) => b.q - a.q)
    for (const { tag } of wanted) {
      const match = o.locales.find(l => l.code.toLowerCase() === tag || l.language.toLowerCase() === tag)
        ?? o.locales.find(l => l.code.toLowerCase().split('-')[0] === tag.split('-')[0])
      if (match) {
        browser = match.code
        break
      }
    }
  }
  return { cookie, browser, locale: cookie ?? browser ?? o.detect.fallbackLocale ?? o.defaultLocale }
}

/**
 * A request's language as the app chose it (`event.context.locale`, set in a server middleware) if it's one of ours,
 * else as the server found it (the URL's, else the visitor's). A value from a query or a header can be anything.
 */
export function requestLocale(context: Record<string, any>, o: Pick<Routing, 'locales'>): string | undefined {
  const chosen = context.locale
  return typeof chosen === 'string' && o.locales.some(l => l.code === chosen) ? chosen : context.wordbake?.url ?? context.wordbake?.locale
}

/** The language a path's prefix names (`/de/about` → de), or undefined: no prefix, or none for its strategy. */
export function prefixOf(path: string, o: Routing): string | undefined {
  const seg = path.split(/[/?#]/)[1] ?? ''
  if (o.strategy !== 'no_prefix' && o.locales.some(l => l.code === seg) && (o.strategy !== 'prefix_except_default' || seg !== o.defaultLocale))
    return seg
}

/** The language of the page at `path`: its prefix's, else the default's; undefined for no_prefix, and for an unprefixed path with prefix. */
export function localeFromPath(path: string, o: Routing): string | undefined {
  if (o.strategy === 'no_prefix')
    return
  const seg = path.split(/[/?#]/)[1] ?? ''
  if (o.locales.some(l => l.code === seg) && (o.strategy !== 'prefix_except_default' || seg !== o.defaultLocale))
    return seg
  return o.strategy === 'prefix' ? undefined : o.defaultLocale
}

/**
 * `path` in `code`'s URL: `/de/about?x` → `/sl/about?x`, or `/about?x` for a default language without a prefix. A page
 * with a path per language gets that language's: `/de/ueber-uns/:slug` → `/sl/o-nas/:slug`, with the same params.
 */
export function pathIn(path: string, code: string, o: Routing): string {
  if (o.strategy === 'no_prefix')
    return path
  const at = path.search(/[?#]/)
  const [pathname, rest] = at < 0 ? [path, ''] : [path.slice(0, at), path.slice(at)]
  const seg = pathname.split('/')[1] ?? ''
  const has = o.locales.some(l => l.code === seg) && (o.strategy !== 'prefix_except_default' || seg !== o.defaultLocale)
  let page = has ? pathname.slice(seg.length + 1) || '/' : pathname || '/'
  // A route's path as vue-router writes it (`/blog/:slug()`, `:rest(.*)*`, `:id?`): each param, and the rest literal.
  const param = /(\/?):(\w+)(\([^)]*\))?([?*+])?|[.*+?^${}()|[\]\\]/g
  for (const paths of o.pages ?? []) {
    const from = paths[has ? seg : o.defaultLocale]
    const to = paths[code]
    if (!from || !to)
      continue
    const names: string[] = []
    const re = new RegExp(`^${from.replace(param, (m, slash, name, regex, mod) => {
      if (!name)
        return `\\${m}`
      names.push(name)
      const value = mod === '*' || mod === '+' || regex?.includes('.*') ? '(.*)' : '([^/]+)'
      return mod === '?' || mod === '*' ? `(?:${slash && '\\/'}${value})?` : (slash && '\\/') + value
    })}\\/?$`)
    const found = re.exec(page)
    if (found) {
      page = to.replace(param, (m, slash, name) => name ? (found[names.indexOf(name) + 1] ? slash + found[names.indexOf(name) + 1] : '') : m) || '/'
      break
    }
  }
  const add = o.strategy !== 'prefix_except_default' || code !== o.defaultLocale
  return (add ? `/${code}${page === '/' ? '' : page}` : page) + rest
}

/**
 * Where a visitor at `path` should go instead, as @nuxtjs/i18n decides it, or undefined. With `prefix`, a path
 * without one always goes to theirs. Otherwise, with browser detection on, the paths `redirectOn` names send a
 * visitor whose language isn't the page's to theirs: once (until the cookie remembers it), or always.
 */
export function redirectTarget(path: string, found: Found, o: Routing, to: (path: string, code: string, o: Routing) => string): string | undefined {
  if (o.strategy === 'no_prefix')
    return
  const seg = path.split(/[/?#]/)[1] ?? ''
  const has = o.locales.some(l => l.code === seg) && (o.strategy !== 'prefix_except_default' || seg !== o.defaultLocale)
  if (!has && o.strategy === 'prefix')
    return to(path, found.locale, o)
  if (!o.detect.browser)
    return
  const routed = has ? seg : o.defaultLocale
  const on = o.detect.redirectOn === 'all' || (o.detect.redirectOn === 'no prefix' ? !has : path.split(/[?#]/)[0] === '/')
  if (on && (!found.cookie || o.detect.alwaysRedirect) && found.locale !== routed)
    return to(path, found.locale, o)
}
