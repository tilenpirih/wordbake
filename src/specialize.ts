import { PLACEHOLDER } from './transform.ts'

// The browser's bundle, once per language, after it is built: each message's id becomes its text, so a page loads its
// own language's words and nothing else (no catalog, no other language, no message compiler), as if written in.
//
// The default language's text goes into the files as they are. Every other language gets a copy, in <dir>/<code>/,
// of the chunks with words in them and of every chunk that points at one of those (up to the entry): the copies
// point at each other as ./X.js and at what's shared as ../X.js, so one page never loads a module under two URLs.
// The server points a page at its language's copy (runtime/server/plugin.ts). A chunk's name is hashed over its ids,
// and an id over its text in every language, so a changed translation is a new file name in every copy.
//
// Data for one language (the bundle's language, Vuetify's labels) goes in as JSON.parse("__WB_J_<name>__"), opaque to
// the minifier, which would otherwise fold a placeholder it can see through.

const DATA = /(["'`])__WB_J_(\w+?)__\1/g
// What a chunk points at in its own folder: imports, dynamic imports and Vite's preload lists alike.
const SIBLING = /(["'`])\.\/([^"'`/\s]+)\1/g

export interface Specialized {
  /** The default language's code for each chunk that had words in it. */
  code: Record<string, string>
  /** Every other language's copies: `<dir>/<code>/<name>` → code. */
  copies: Record<string, string>
  /** The names (in dir) that have a copy per language. */
  localized: string[]
}

/**
 * `chunks`: the client bundle's JS (fileName → code); `assets`: its other files' names. `messages`: id → text per
 * language, in `codes` order; `data`: name → value per language.
 */
export function specialize(chunks: Record<string, string>, assets: string[], messages: Map<string, string[]>, data: Record<string, unknown[]>, codes: string[], defaultLocale: string): Specialized {
  const hasWords = (code: string) => code.includes('__WB_')
  const withWords = Object.keys(chunks).filter(f => hasWords(chunks[f]!))
  // A copy is final code: Vite's preload lists must be in it already (this runs after vite:build-import-analysis).
  const early = withWords.find(f => chunks[f]!.includes('__VITE_PRELOAD__'))
  if (early)
    throw new Error(`wordbake: ${early} still has Vite's preload markers: specialize ran too early`)
  const dir = withWords[0]?.slice(0, withWords[0].lastIndexOf('/'))
  if (dir === undefined)
    return { code: {}, copies: {}, localized: [] }
  const name = (f: string) => f.slice(dir.length + 1)
  const inDir = (f: string) => f.startsWith(`${dir}/`) && !name(f).includes('/')
  for (const f of withWords) {
    if (!inDir(f))
      throw new Error(`wordbake: ${f} has words but isn't in ${dir}/ with the rest`)
  }
  const files = new Set([...Object.keys(chunks), ...assets].filter(inDir).map(name))
  const refs = new Map<string, Set<string>>()
  for (const [f, code] of Object.entries(chunks)) {
    if (inDir(f))
      refs.set(name(f), new Set([...code.matchAll(SIBLING)].map(m => m[2]!).filter(n => files.has(n))))
  }
  // The chunks with words, and whatever points at them, up to the entry.
  const localized = new Set(withWords.map(name))
  for (let grew = true; grew;) {
    grew = false
    for (const [n, to] of refs) {
      if (!localized.has(n) && [...to].some(r => localized.has(r))) {
        localized.add(n)
        grew = true
      }
    }
  }

  const fill = (code: string, i: number) => code
    .replace(PLACEHOLDER, (_, _q, id: string) => {
      const texts = messages.get(id)
      if (!texts)
        throw new Error(`wordbake: no message for id ${id}`)
      return JSON.stringify(texts[i])
    })
    .replace(DATA, (_, _q, key: string) => {
      if (!(key in data))
        throw new Error(`wordbake: no data named ${key}`)
      return JSON.stringify(JSON.stringify(data[key]![i] ?? null))
    })
  const check = (f: string, code: string) => {
    if (hasWords(code))
      throw new Error(`wordbake: ${f} still has a placeholder the minifier changed: ${code.slice(code.indexOf('__WB_') - 40, code.indexOf('__WB_') + 40)}`)
    return code
  }

  const result: Specialized = { code: {}, copies: {}, localized: [...localized].sort() }
  const at = codes.indexOf(defaultLocale)
  for (const f of withWords)
    result.code[f] = check(f, fill(chunks[f]!, at))
  for (const [i, code] of codes.entries()) {
    if (code === defaultLocale)
      continue
    for (const n of result.localized) {
      const f = `${dir}/${code}/${n}`
      const filled = fill(chunks[`${dir}/${n}`]!, i).replace(SIBLING, (m, q: string, to: string) => files.has(to) && !localized.has(to) ? `${q}../${to}${q}` : m)
      result.copies[f] = check(f, filled)
    }
  }
  return result
}
