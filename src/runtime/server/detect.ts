// A request's language: the cookie (setLocale's), then the browser's languages in the order it prefers them (an exact
// tag first, then the language alone: de-AT finds de), then the default.

interface Languages {
  locales: { code: string, language: string }[]
  defaultLocale: string
  cookie: string
}

export function detectLocale(headers: Headers, { locales, defaultLocale, cookie }: Languages): string {
  const chosen = headers.get('cookie')?.split(/;\s*/).find(c => c.startsWith(`${cookie}=`))?.slice(cookie.length + 1)
  const code = chosen && decodeURIComponent(chosen)
  if (code && locales.some(l => l.code === code))
    return code
  const wanted = (headers.get('accept-language') ?? '').split(',').map((part) => {
    const [tag = '', q] = part.trim().toLowerCase().split(';q=')
    return { tag, q: q === undefined ? 1 : Number(q) }
  }).filter(w => w.tag && w.tag !== '*').sort((a, b) => b.q - a.q)
  for (const { tag } of wanted) {
    const match = locales.find(l => l.code.toLowerCase() === tag || l.language.toLowerCase() === tag)
      ?? locales.find(l => l.code.toLowerCase().split('-')[0] === tag.split('-')[0])
    if (match)
      return match.code
  }
  return defaultLocale
}
