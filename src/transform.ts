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
//   t('…') / $t('…')    the component's <i18n> block first, then the catalogs (also $i18n.t('…'), this.$t('…'),
//                       nuxtApp.$i18n.t('…'))
//   te('…') / $te('…')  whether the page's language has it translated, as a constant
//   tm('…') / $tm('…')  the messages under a key (`list` → list.0, list.1…), as an object or array
//   <i18n-t keypath>    the catalogs, the message itself (placeholders kept for the slots)
//
// A message's text in a language is its own translation, else the first of its fallbacks' (pt-br → pt → default),
// else the key; linked messages (@:other.key) are written in.
//
// A call counts only where it's code: not in a comment, a string or a regex, and in a .vue file not in the template's
// text (`<p>Write t('…')</p>` stays as it is), only in its {{ }}, its directives and its <script>.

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
// t( te( tm( bare; $t( $te( $tm( and $i18n.t( … also as a method (this.$t(, nuxtApp.$i18n.t().
const CALL = /(?<![\w$])(?:\$i18n\.(te|tm|t)|\$(te|tm|t)|(?<!\.)(te|tm|t))\(\s*/g
// The key, written in the call: a quoted string, or a template literal without ${}, alone ('a' + b isn't one).
const LITERAL = /(['"])((?:\\.|(?!\1)[^\\\n])*)\1(?=\s*[,)])|`((?:\\[\s\S]|[^\\`$]|\$(?!\{))*)`(?=\s*[,)])/y
const I18N_T_TAG = /<(?:I18nT|i18n-t)\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi
const KEYPATH = /(?<![:\w-])keypath\s*=\s*(['"])((?:\\.|(?!\1).)*?)\1/
// A top-level block starts its line: `<i18n>` in a comment or a string isn't one.
export const I18N_BLOCK = /^<i18n(?![\w-])([^>]*)>([\s\S]*?)^<\/i18n>\s*/gim
const SCRIPT = /<script\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi
const BLOCK = /<(script|style)\b(?:"[^"]*"|'[^']*'|[^>"'])*>([\s\S]*?)<\/\1\s*>/gi
const EXPRESSION = /\{\{([\s\S]*?)\}\}|(?<=\s)(?:v-|[:@#.])[^\s=>"'/]*\s*=\s*(?:"([^"]*)"|'([^']*)')/g
const IDENT = /[\w$]/
// After these a `/` starts a regex; after a name or a number it divides.
const KEYWORDS = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await'])

export const PLACEHOLDER = /(["'`])__WB_([0-9a-f]{10})__\1/g
export const placeholder = (id: string) => `__WB_${id}__`

/** A string literal's body as the runtime sees it: 'it\'s' is it's. */
export const unescape = (raw: string) => raw.replace(/\\(.)/g, (_, c: string) => (c === 'n' ? '\n' : c === 't' ? '\t' : c))

export function messageId(texts: string[]) {
  return createHash('sha256').update(JSON.stringify(texts)).digest('hex').slice(0, 10)
}

/**
 * Marks with 1 in `mask` what of source[from, to) is code: not a comment, nor the inside of a string, a template
 * literal's text or a regex. A lexer, not a parser: a regex right after `)` (`if (a) /x/`) reads as a division.
 */
function markCode(src: string, from: number, to: number, mask: Uint8Array) {
  const holes: number[] = [] // the brace depth each open ${ of a template literal closes at
  let depth = 0
  let regex = true
  let i = from
  // From inside a template literal to its closing ` (after it: a division) or its next ${ (after it: an expression).
  const template = () => {
    for (; i < to && src[i] !== '`'; i++) {
      if (src[i] === '\\') {
        i++
      }
      else if (src[i] === '$' && src[i + 1] === '{') {
        holes.push(depth)
        i += 2
        regex = true
        return
      }
    }
    i++
    regex = false
  }
  while (i < to) {
    const c = src[i]!
    if (c === '/' && src[i + 1] === '/') {
      const end = src.indexOf('\n', i)
      i = end < 0 || end > to ? to : end
    }
    else if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2)
      i = end < 0 || end + 2 > to ? to : end + 2
    }
    else if (c === '\'' || c === '"') {
      for (i++; i < to && src[i] !== c && src[i] !== '\n'; i++) {
        if (src[i] === '\\')
          i++
      }
      i++
      regex = false
    }
    else if (c === '`' || (c === '}' && holes.at(-1) === depth)) {
      if (c === '}')
        holes.pop()
      i++
      template()
    }
    else if (c === '/' && regex) {
      // To the regex's closing / (one in a [set] doesn't close it), or the line's end.
      let j = i + 1
      for (let set = false; j < to && src[j] !== '\n' && (set || src[j] !== '/'); j++) {
        if (src[j] === '\\')
          j++
        else if (src[j] === '[' || src[j] === ']')
          set = src[j] === '['
      }
      i = j + 1
      regex = false
    }
    else {
      mask[i] = 1
      if (c === '{')
        depth++
      else if (c === '}')
        depth--
      if (IDENT.test(c)) {
        if (!IDENT.test(src[i + 1] ?? '')) {
          let start = i
          while (start > from && IDENT.test(src[start - 1]!))
            start--
          regex = KEYWORDS.has(src.slice(start, i + 1))
        }
      }
      else if (!/\s/.test(c)) {
        // After `}` and `<` too: JSX's `/>` and `</p>`, more often than a regex starting a statement.
        regex = !')]}<'.includes(c)
      }
      i++
    }
  }
}

/**
 * The matches of `re` (global) that start in the template's markup. One that starts elsewhere (a `{{` or `<!--` in a
 * <script>) is passed over from its first character only: what it would have spanned, up to a `}}` or `-->` in the
 * template, is searched again.
 */
function* inMarkup(source: string, re: RegExp, mask: Uint8Array) {
  re.lastIndex = 0
  for (let m = re.exec(source); m; m = re.exec(source)) {
    if (mask[m.index] === 2)
      yield m
    else
      re.lastIndex = m.index + 1
  }
}

/**
 * What of `source` is code (1) and, in a .vue file, the template's markup (2): its tags and text, outside comments.
 * The code in a .vue file is its <script> blocks, and in its template what's in {{ }} and in directives' values.
 */
function codeMask(source: string, isVue: boolean) {
  const mask = new Uint8Array(source.length)
  if (!isVue) {
    markCode(source, 0, source.length, mask)
    return mask
  }
  mask.fill(2)
  for (const m of source.matchAll(I18N_BLOCK))
    mask.fill(0, m.index, m.index + m[0].length)
  for (const m of source.matchAll(BLOCK)) {
    mask.fill(0, m.index, m.index + m[0].length)
    if (m[1]!.toLowerCase() === 'script') {
      const start = m.index + m[0].indexOf('>') + 1
      markCode(source, start, start + m[2]!.length, mask)
    }
  }
  for (const m of inMarkup(source, /<!--[\s\S]*?(?:-->|$)/g, mask))
    mask.fill(0, m.index, m.index + m[0].length)
  // A template in another language (pug) has no {{ }} to tell its code by: all of it is read as code.
  const template = /^<template\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/m.exec(source)
  if (template && /\blang\s*=\s*["']?(?!html\b)\w/.test(template[1]!)) {
    const start = template.index + template[0].length
    const end = Math.max(start, source.lastIndexOf('</template>'))
    mask.fill(0, start, end)
    markCode(source, start, end, mask)
  }
  for (const m of inMarkup(source, EXPRESSION, mask)) {
    const inner = m[1] ?? m[2] ?? m[3]!
    const start = m.index + m[0].length - inner.length - (m[1] === undefined ? 1 : 2)
    mask.fill(0, start, start + inner.length)
    markCode(source, start, start + inner.length, mask)
  }
  return mask
}

export interface Call {
  /** What it asks for: a message, whether one is translated, or the messages under a key. */
  name: 't' | 'te' | 'tm'
  /** The key, or undefined when it isn't written in the call (`t(name)`, `t('a.' + b)`). */
  key?: string
  /** What the build replaces, `t('key'` of `t('key', { n })`: from the name (with what it drops), to the key's end. */
  from: number
  to: number
}

/** Every t(), te() and tm() in `source`, and every <i18n-t> with a literal keypath (`from`, `to`: the attribute). */
export function scan(source: string, isVue: boolean): { calls: Call[], keypaths: { key: string, from: number, to: number }[] } {
  const calls: Call[] = []
  const keypaths: { key: string, from: number, to: number }[] = []
  if (!/t[em]?\(|<i18n-?t/i.test(source))
    return { calls, keypaths }
  const mask = codeMask(source, isVue)
  for (const m of source.matchAll(CALL)) {
    if (mask[m.index] !== 1)
      continue
    // A method keeps its object: this.$t('a' → this.__t('<id>'. Alone, $i18n.t('a' → __t('<id>'.
    const from = source[m.index - 1] === '.' && m[1] ? m.index + '$i18n.'.length : m.index
    const at = m.index + m[0].length
    if (source[at] === ')')
      continue
    LITERAL.lastIndex = at
    const literal = LITERAL.exec(source)
    const key = literal ? unescape(literal[2] ?? literal[3]!) : undefined
    calls.push({ name: (m[1] ?? m[2] ?? m[3]) as Call['name'], key, from, to: literal ? LITERAL.lastIndex : at })
  }
  if (isVue) {
    for (const tag of source.matchAll(I18N_T_TAG)) {
      const k = KEYPATH.exec(tag[0])
      if (k && mask[tag.index] === 2)
        keypaths.push({ key: unescape(k[2]!), from: tag.index + k.index, to: tag.index + k.index + k[0].length })
    }
  }
  return { calls, keypaths }
}

/**
 * A component's <i18n> blocks as written (nested or flat), merged, or null; throws rather than let a broken one go
 * unnoticed. A block is every language's (`{ "en": {…}, "de": {…} }`), or one language's with `locale="de"`.
 */
export function parseRawBlock(source: string, file: string): Record<string, Json> | null {
  let out: Record<string, Record<string, Json>> | null = null
  for (const [, attrs, body] of source.matchAll(I18N_BLOCK)) {
    const lang = /\blang\s*=\s*["']?([\w-]+)/.exec(attrs!)?.[1]
    if (lang && lang !== 'json')
      throw new Error(`${file}: its <i18n> block is ${lang}; wordbake reads JSON blocks (lang="json") only`)
    let messages: Record<string, Json>
    try {
      messages = JSON.parse(body!)
    }
    catch (error) {
      throw new Error(`${file}: its <i18n> block isn't valid JSON (${(error as Error).message})`)
    }
    const locale = /\blocale\s*=\s*["']([^"']+)["']/.exec(attrs!)?.[1]
    for (const [code, own] of Object.entries(locale ? { [locale]: messages } : messages))
      (out ??= {})[code] = { ...out[code], ...own as Record<string, Json> }
  }
  return out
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
  const blocks = isVue ? [...source.matchAll(I18N_BLOCK)] : []
  const { calls, keypaths } = scan(source, isVue)
  if (!calls.length && !keypaths.length && !blocks.length)
    return null
  const s = new MagicString(source)
  const local = (blocks.length && parseBlock(source, file)) || {}
  for (const b of blocks)
    s.remove(b.index, b.index + b[0].length)
  const messages: Record<string, string[]> = {}
  const missing = new Set<string>()
  const translated = (code: string, key: string, own: boolean) => [own ? local[code]?.[key] : undefined, shared[code]?.[key]].find(isTranslated)
  const raw = (code: string, key: string, own: boolean) => [code, ...fallbacks[code]!].map(c => translated(c, key, own)).find(v => v !== undefined)
  // The default language's text is the key unless a catalog says otherwise.
  const text = (code: string, key: string, own: boolean) => link(raw(code, key, own) ?? key, k => raw(code, k, own))
  const has = (key: string, own: boolean) => codes.some(code => (own && Object.hasOwn(local[code] ?? {}, key)) || Object.hasOwn(shared[code] ?? {}, key))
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
  for (const { name, key, from, to } of calls) {
    if (key === undefined)
      continue
    const [fn, id] = name === 'te' ? ['__te', existsFor(key, isVue)] : name === 'tm' ? ['__tm', treeFor(key, isVue)] : ['__t', idFor(key, isVue)]
    // `t('Stop'` → `__t('__WB_…__'`: the rest of the call (params, count) stays as written.
    s.overwrite(from, to, `${fn}('${placeholder(id)}'`)
  }
  for (const { key, from, to } of keypaths)
    s.overwrite(from, to, `:keypath="__tr('${placeholder(idFor(key, false))}')"`)
  if (!Object.keys(messages).length)
    return blocks.length ? { code: s.toString(), map: mapOf(s, file, isVue), messages, missing: [] } : null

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
  return { code: s.toString(), map: mapOf(s, file, isVue), messages, missing: [...missing] }
}

/**
 * The transform's sourcemap. A .vue file's <script> is compiled from what this returns, by @vitejs/plugin-vue, as a
 * module of its own whose map points at that code under the file's name: the file's map has to point at the same, or
 * the build finds one file with two contents and stops ("Multiple conflicting contents for sourcemap source"), as it
 * does for a component with a plain <script> and a template.
 */
function mapOf(s: MagicString, file: string, isVue: boolean) {
  return isVue ? new MagicString(s.toString()).generateMap({ hires: true, source: file, includeContent: true }) : s.generateMap({ hires: true, source: file })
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
