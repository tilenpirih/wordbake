import type { Json } from './options.ts'
import { createHash } from 'node:crypto'
import MagicString from 'magic-string'
import { flatten, isTranslated } from './options.ts'
import { link } from './runtime/format.ts'

// t('…') to __t('__WB_<id>__', …) when the app is built, in .vue, .ts and .js alike. The id stands for one message in
// every language, which a component's own <i18n> block or the catalogs give. The browser's production bundle then gets
// the text itself in place of the id, once per language (specialize.ts); the server and dev register the messages
// instead (`register`) and look them up per request.
//
//   t('…') / $t('…')    the component's <i18n> block first, then the catalogs (also $i18n.t('…'))
//   tg('…')             the catalogs only (vue-i18n's global scope)
//   te('…') / $te('…')  whether the page's language has it translated, as a constant
//   tm('…') / $tm('…')  the messages under a key (`list` → list.0, list.1…), as an object or array
//   <i18n-t keypath>    the catalogs, the message itself (placeholders kept for the slots)
//
// A message's text in a language is its own translation, else the first of its fallbacks' (pt-br → pt → default),
// else the key; linked messages (@:other.key) are written in.

export interface Catalogs {
  /** Language codes in order, the default one among them. */
  codes: string[]
  defaultLocale: string
  /** The catalogs per language. */
  shared: Record<string, Record<string, string>>
  /** Per language, the languages a missing translation comes from (options.ts). */
  fallbacks?: Record<string, string[]>
}

export const RUNTIME = '#wordbake/runtime'
const LITERAL = String.raw`\(\s*(['"])((?:\\.|(?!\2).)*?)\2`
const CALL = new RegExp(String.raw`(?<![\w$.])(?:\$i18n\.)?(\$te|\$tm|\$t|tg|te|tm|t)${LITERAL}`, 'g')
export const DYNAMIC = /(?<![\w$.])(?:\$i18n\.)?(?:\$te|\$tm|\$t|tg|te|tm|t)\(\s*(?!['")\s])/
const I18N_T_TAG = /<(?:I18nT|i18n-t)\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi
const KEYPATH = /(?<![:\w-])keypath\s*=\s*(['"])((?:\\.|(?!\1).)*?)\1/
// A top-level block starts its line: `<i18n>` in a comment or a string isn't one.
export const I18N_BLOCK = /^<i18n(?![\w-])[^>]*>([\s\S]*?)^<\/i18n>\s*/im
const COMMENT = /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<![:'"`\\])\/\/[^\n]*/g
const SCRIPT = /<script\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi

export const PLACEHOLDER = /(["'`])__WB_([0-9a-f]{10})__\1/g
export const placeholder = (id: string) => `__WB_${id}__`

/** A string literal's body as the runtime sees it: 'it\'s' is it's. */
export const unescape = (raw: string) => raw.replace(/\\(.)/g, (_, c: string) => (c === 'n' ? '\n' : c === 't' ? '\t' : c))

export function messageId(texts: string[]) {
  return createHash('sha256').update(JSON.stringify(texts)).digest('hex').slice(0, 10)
}

/** The code to look for keys in: no <i18n> block (its values aren't usages), no comments. */
export function scannable(source: string) {
  return source
    .replace(new RegExp(I18N_BLOCK.source, 'gim'), '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1')
}

/** A component's <i18n> block as written (nested or flat), or null; throws rather than let a broken one go unnoticed. */
export function parseRawBlock(source: string, file: string): Record<string, Json> | null {
  const block = I18N_BLOCK.exec(source)
  if (!block)
    return null
  try {
    return JSON.parse(block[1]!)
  }
  catch (error) {
    throw new Error(`${file}: its <i18n> block isn't valid JSON (${(error as Error).message})`)
  }
}

/** A component's <i18n> block, each language's keys flat (`nav.home`). */
export function parseBlock(source: string, file: string): Record<string, Record<string, string>> | null {
  const raw = parseRawBlock(source, file)
  return raw && Object.fromEntries(Object.entries(raw).map(([code, messages]) => [code, flatten(messages)]))
}

export interface Transformed {
  code: string
  map: ReturnType<MagicString['generateMap']>
  /** id → text per language, in `codes` order. */
  messages: Record<string, string[]>
  /** Keys neither the component's block nor any catalog has. */
  missing: string[]
}

/**
 * The file with every literal key replaced, and the messages it uses; null when it has none. `register`: add the
 * import that hands them to the runtime (the server, dev), `virtual:wordbake/<file id>-<content id>`.
 */
export function transform(source: string, file: string, catalogs: Catalogs, register: boolean): Transformed | null {
  const { codes, shared } = catalogs
  const fallbacks = catalogs.fallbacks ?? Object.fromEntries(codes.map(c => [c, c === catalogs.defaultLocale ? [] : [catalogs.defaultLocale]]))
  const isVue = file.endsWith('.vue')
  if (!/t[em]?\(/.test(source) && !(isVue && /<i18n/i.test(source)))
    return null
  const s = new MagicString(source)
  const block = isVue ? I18N_BLOCK.exec(source) : null
  const local = block ? parseBlock(source, file)! : {}
  if (block)
    s.remove(block.index, block.index + block[0].length)
  const messages: Record<string, string[]> = {}
  const missing = new Set<string>()
  const translated = (code: string, key: string, own: boolean) => [own ? local[code]?.[key] : undefined, shared[code]?.[key]].find(isTranslated)
  const raw = (code: string, key: string, own: boolean) => [code, ...fallbacks[code]!].map(c => translated(c, key, own)).find(v => v !== undefined)
  // The default language's text is the key unless a catalog says otherwise.
  const text = (code: string, key: string, own: boolean) => link(raw(code, key, own) ?? key, k => raw(code, k, own))
  const has = (key: string, own: boolean) => codes.some(code => (own && local[code] && key in local[code]) || key in (shared[code] ?? {}))
  const idOf = (texts: string[]) => {
    const id = messageId(texts)
    messages[id] = texts
    return id
  }
  const idFor = (key: string, own: boolean) => {
    if (!has(key, own))
      missing.add(key)
    return idOf(codes.map(code => text(code, key, own)))
  }
  // te(): '1' where the language has its own translation, '' where it hasn't.
  const existsFor = (key: string, own: boolean) => idOf(codes.map(code => translated(code, key, own) === undefined ? '' : '1'))
  // tm(): every key under `key`, as the object (or array) they make, as JSON.
  const treeFor = (key: string, own: boolean) => {
    const leaves = new Set<string>()
    for (const source of [...(own ? Object.values(local) : []), ...Object.values(shared)]) {
      for (const k of Object.keys(source ?? {})) {
        if (k.startsWith(`${key}.`))
          leaves.add(k.slice(key.length + 1))
      }
    }
    return idOf(codes.map(code => JSON.stringify(tree([...leaves].sort().map(l => [l, text(code, `${key}.${l}`, own)])))))
  }
  // Not in the block, nor in a comment (`// what t('…') becomes`).
  const skipped: [number, number][] = [...source.matchAll(COMMENT)].map(m => [m.index, m.index + m[0].length])
  if (block)
    skipped.push([block.index, block.index + block[0].length])
  const inBlock = (at: number) => skipped.some(([from, to]) => at >= from && at < to)

  for (const m of source.matchAll(CALL)) {
    if (inBlock(m.index))
      continue
    const name = m[1]!.replace('$', '')
    const key = unescape(m[3]!)
    const own = name !== 'tg' && isVue
    const [fn, id] = name === 'te' ? ['__te', existsFor(key, own)] : name === 'tm' ? ['__tm', treeFor(key, own)] : ['__t', idFor(key, own)]
    // `t('Stop'` → `__t('__WB_…__'`: the rest of the call (params, count) stays as written.
    s.overwrite(m.index, m.index + m[0].length, `${fn}('${placeholder(id)}'`)
  }
  if (isVue) {
    for (const tag of source.matchAll(I18N_T_TAG)) {
      const k = KEYPATH.exec(tag[0])
      if (!k || inBlock(tag.index))
        continue
      const at = tag.index + k.index
      s.overwrite(at, at + k[0].length, `:keypath="__tr('${placeholder(idFor(unescape(k[2]!), false))}')"`)
    }
  }
  if (!Object.keys(messages).length)
    return block ? { code: s.toString(), map: s.generateMap({ hires: true, source: file }), messages, missing: [] } : null

  const imports = [`import { __t, __te, __tm, __tr } from '${RUNTIME}'`]
  if (register)
    imports.push(`import '${registrationId(file, messages)}'`)
  const lines = `\n${imports.join('\n')}\n`
  if (!isVue) {
    s.prepend(lines.trimStart())
  }
  else {
    // <script setup>'s imports reach its template and, hoisted, a plain <script> too. A component with only a plain
    // <script> gets them there, its template finds __t on globalProperties (runtime/plugin.ts).
    const scripts = [...source.matchAll(SCRIPT)]
    const setup = scripts.find(m => /\bsetup\b/.test(m[0])) ?? scripts[0]
    if (setup) {
      s.appendLeft(setup.index + setup[0].length, lines)
    }
    else {
      s.prepend(`<script setup>${lines}</script>\n`)
    }
  }
  return { code: s.toString(), map: s.generateMap({ hires: true, source: file }), messages, missing: [...missing] }
}

/** `[['0', 'a'], ['1', 'b']]` → `['a', 'b']`; `[['x.y', 'a']]` → `{ x: { y: 'a' } }`. */
function tree(entries: [string, string][]): Json {
  const out: Record<string, any> = {}
  for (const [path, value] of entries) {
    const segs = path.split('.')
    let node = out
    for (const seg of segs.slice(0, -1))
      node = node[seg] ??= {}
    node[segs.at(-1)!] = value
  }
  const arrays = (v: any): Json => {
    if (typeof v !== 'object')
      return v
    const keys = Object.keys(v)
    const list = keys.length && keys.every((k, i) => k === String(i))
    return list ? keys.map(k => arrays(v[k])) : Object.fromEntries(keys.map(k => [k, arrays(v[k])]))
  }
  return arrays(out)
}

/**
 * The module that registers a file's messages on the server and in dev. Named by its content too, so an edited
 * translation is a new import and dev loads it again.
 */
export function registrationId(file: string, messages: Record<string, string[]>) {
  return `virtual:wordbake/${messageId([file])}-${messageId(Object.keys(messages))}`
}

/** The registration module's code: this file's messages, handed to the runtime as it loads. */
export function registration(messages: Record<string, string[]>) {
  const entries = Object.fromEntries(Object.entries(messages).map(([id, texts]) => [placeholder(id), texts]))
  return `import { __register } from '${RUNTIME}'\n__register(${JSON.stringify(entries)})\n`
}
