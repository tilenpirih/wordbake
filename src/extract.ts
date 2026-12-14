import type { Resolved } from './options.ts'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { isTranslated, readCatalogs, readJson, serializeCatalog, TODO } from './options.ts'
import { DYNAMIC, I18N_BLOCK, parseBlock, scannable, unescape } from './transform.ts'

// `wordbake extract`: every key the code uses, in the catalogs (<dir>/<code>.json), and nothing else.
//
// - A new key gets its text as the default language's value and `TODO_TRANSLATION: <key>` in the others (shown in
//   the default language meanwhile); a value someone wrote is never touched.
// - A key nothing uses any more is dropped (keys must be string literals to be seen: t(name) is a warning).
// - A component's own <i18n> block keeps the keys it translates for itself (`Close` a dialog, not a door), gets the
//   languages it's missing, and loses the keys the component no longer uses.

const SKIP = new Set(['node_modules', 'dist', '.output', '.nuxt', '.git', '.data', '.cache'])
const EXTENSIONS = new Set(['.vue', '.ts', '.js', '.mjs', '.mts', '.tsx', '.jsx'])
const LITERAL = String.raw`\(\s*(['"])((?:\\.|(?!\2).)*?)\2`
const OWN = new RegExp(String.raw`(?<![\w$.])(\$t|t)${LITERAL}`, 'g')
const SHARED = new RegExp(String.raw`(?<![\w$.])(tg)${LITERAL}`, 'g')
const KEYPATH = /(?<![:\w-])keypath\s*=\s*(['"])((?:\\.|(?!\1).)*?)\1/g

export interface Change { file: string, content: string }
export interface Report {
  changes: Change[]
  /** Every key in the catalogs. */
  keys: number
  /** Values still to translate, per language. */
  todo: Record<string, number>
  warnings: string[]
}

/** Every source file under `dirs`, sorted. */
export function sourceFiles(dirs: string[]) {
  const found: string[] = []
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (!SKIP.has(entry.name) && !entry.name.startsWith('.'))
          walk(path)
      }
      else if (EXTENSIONS.has(extname(entry.name)) && !entry.name.endsWith('.d.ts')) {
        found.push(path)
      }
    }
  }
  for (const dir of new Set(dirs)) {
    if (existsSync(dir))
      walk(dir)
  }
  return [...new Set(found)].sort()
}

const keysOf = (source: string, regex: RegExp, group: number) => [...source.matchAll(regex)].map(m => unescape(m[group]!))

/** A block as extract writes it: languages in order, keys sorted, two spaces. */
function serializeBlock(block: Record<string, Record<string, string>>, codes: string[]) {
  const sorted = Object.fromEntries(codes.map(code => [code, Object.fromEntries(Object.keys(block[code] ?? {}).sort().map(k => [k, block[code]![k]!]))]))
  return `<i18n lang="json">\n${JSON.stringify(sorted, null, 2)}\n</i18n>\n`
}

/**
 * What the catalogs (and blocks) should hold for the code under `dirs`. `roots`: the project's root first, then its
 * layers' (whose catalogs are read, never written: a key a layer has is left to it).
 */
export function extract(roots: string[], dirs: string[], options: Resolved): Report {
  const { codes, defaultLocale } = options
  const [root] = roots as [string]
  const report: Report = { changes: [], keys: 0, todo: {}, warnings: [] }
  const inCatalog = new Set<string>()
  const value = (code: string, key: string, kept?: string) => kept || (code === defaultLocale ? key : TODO + key)

  for (const file of sourceFiles(dirs)) {
    const source = readFileSync(file, 'utf8')
    const scan = scannable(source)
    if (DYNAMIC.test(scan))
      report.warnings.push(`${relative(root, file)}: t() with a key that isn't a string literal can't be extracted`)
    const own = keysOf(scan, OWN, 3)
    const shared = [...keysOf(scan, SHARED, 3), ...(file.endsWith('.vue') ? keysOf(scan, KEYPATH, 2) : [])]
    const block = file.endsWith('.vue') ? parseBlock(source, file) : null
    if (!block) {
      [...own, ...shared].forEach(k => inCatalog.add(k))
      continue
    }
    // The keys this component translates itself stay in its block; the rest go to the catalogs.
    const mine = new Set(own.filter(k => codes.some(code => block[code] && k in block[code])))
    own.filter(k => !mine.has(k)).forEach(k => inCatalog.add(k))
    shared.forEach(k => inCatalog.add(k))
    const tidy = Object.fromEntries(codes.map(code => [code, Object.fromEntries([...mine].map(k => [k, value(code, k, block[code]?.[k])]))]))
    const next = mine.size
      ? source.replace(I18N_BLOCK, m => serializeBlock(tidy, codes).trimEnd() + m.slice(m.trimEnd().length))
      : source.replace(I18N_BLOCK, '').replace(/\n{3,}/g, '\n\n')
    if (next !== source)
      report.changes.push({ file, content: next })
    for (const code of codes)
      report.todo[code] = (report.todo[code] ?? 0) + [...mine].filter(k => code !== defaultLocale && !isTranslated(tidy[code]![k])).length
  }

  // A key one of the layers has is theirs.
  const layers = readCatalogs(roots.slice(1), options)
  const keys = [...inCatalog].filter(k => !codes.some(code => k in layers[code]!)).sort()
  report.keys = keys.length
  for (const code of codes) {
    const file = join(root, options.dir, `${code}.json`)
    const current = readJson(file)
    const next = Object.fromEntries(keys.map(k => [k, value(code, k, current[k])]))
    const content = serializeCatalog(next)
    if (content !== (existsSync(file) ? readFileSync(file, 'utf8') : null))
      report.changes.push({ file, content })
    if (code !== defaultLocale)
      report.todo[code] = (report.todo[code] ?? 0) + keys.filter(k => !isTranslated(next[k])).length
  }
  return report
}
