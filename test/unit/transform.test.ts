import assert from 'node:assert/strict'
import { it } from 'node:test'
import { flatten, nest, resolveOptions } from '../../src/options.ts'
import { detectLocale, localeFromPath, pathIn, redirectTarget } from '../../src/runtime/detect.ts'
import { formatCall, link } from '../../src/runtime/format.ts'
import { specialize } from '../../src/specialize.ts'
import { scan, transform } from '../../src/transform.ts'

const catalogs = {
  codes: ['en', 'sl'],
  defaultLocale: 'en',
  shared: { en: { Close: 'Close', Hi: 'Hi' }, sl: { Close: 'Zapri', Hi: 'TODO_TRANSLATION: Hi' } },
}

it('builds t() into an id per message: a component\'s own translation first, the catalogs for <i18n-t>', () => {
  const sfc = `<script setup lang="ts">
// t('in a comment') isn't a key
const a = t('Close')
</script>

<template>
  <b>{{ t('It\\'s {n}', { n: 1 }) }}</b>
  <i18n-t keypath="Close" tag="span" />
</template>

<i18n lang="json">
{ "en": { "Close": "Close" }, "sl": { "Close": "Zapri vrata" } }
</i18n>
`
  const out = transform(sfc, '/x/Door.vue', catalogs, false)!
  assert.deepEqual(Object.values(out.messages), [['Close', 'Zapri vrata'], ['It\'s {n}', 'It\'s {n}'], ['Close', 'Zapri']])
  assert.deepEqual(out.missing, ['It\'s {n}'])
  assert.ok(!out.code.includes('<i18n lang'), 'the block is gone')
  assert.ok(out.code.includes(`// t('in a comment')`), 'comments are left alone')
  assert.match(out.code, /<script setup lang="ts">\nimport \{ __t, __te, __tm, __tr \} from '#wordbake\/runtime'\n/)
  assert.match(out.code, /:keypath="__tr\('__WB_[0-9a-f]{10}__'\)"/)
  assert.match(out.code, /__t\('__WB_[0-9a-f]{10}__', \{ n: 1 \}\)/)
  assert.ok(!/(?<![\w$])t\('(?!in a comment)/.test(out.code), 'no t() left')
})

it('registers the messages on the server and in dev; a plain .ts file gets the imports at its top', () => {
  const ts = transform(`export const x = () => $t('Close')\n`, '/x/a.ts', catalogs, true)!
  assert.match(ts.code, /^import \{ __t, __te, __tm, __tr \} from '#wordbake\/runtime'\nimport 'virtual:wordbake\/[0-9a-f]{10}-[0-9a-f]{10}'\n/)
  assert.equal(transform('const t = 1\n', '/x/b.ts', catalogs, true), null)
  // A template-only component gets a <script setup> for the import.
  assert.match(transform(`<template>{{ t('Hi') }}</template>\n`, '/x/C.vue', catalogs, true)!.code, /^<script setup>\nimport/)
})

it('finds t() only in code: not in comments, strings, regexes, a template\'s text, <style> or an HTML comment', () => {
  const found = (source: string, file = '/x/C.vue') => scan(source, file.endsWith('.vue')).calls.map(c => c.key)
  // A /* in a string or an attribute isn't a comment: what follows it is still found.
  assert.deepEqual(found(`<template>\n<input accept="image/*">\n<p>{{ t('A') }}</p>\n</template>\n<style>\n/* x */\n</style>\n`), ['A'])
  assert.deepEqual(found(`const g = import.meta.glob('./*.json')\nconst a = t('A')\n/** doc */`, '/x/a.ts'), ['A'])
  assert.deepEqual(found(`const u = \`\${base}//x\`; const a = t('A')`, '/x/a.ts'), ['A'])
  assert.deepEqual(found(`const r = /'/g; const s = a / b; const x = t('A') // t('no')\n/* t('no') */`, '/x/a.ts'), ['A'])
  assert.deepEqual(found(`const s = "use t('no') here"; const n = \`a \${t('A')} \${\`b \${t('B')}\`} t('no')\``, '/x/a.ts'), ['A', 'B'])
  // In a template, only {{ }} and directives are code.
  assert.deepEqual(found(`<template>
  <p title="t('no')" :aria-label="t('A')" @click="say(t('B'))">Write t('no') <!-- {{ t('no') }} --> {{ ok ? t('C') : 'see t("no")' }}</p>
  <comp v-slot:item="{ x }" v-bind:title="t('D')" />
</template>
<script setup>
const e = t('E')
</script>
<style>
.a::after { content: "t('no')" }
</style>
`), ['A', 'B', 'C', 'D', 'E'])
  // A {{ or <!-- in the script isn't the template's: the template's code after it is still found.
  assert.deepEqual(found(`<script setup>
const x = \`\${{ a: t('A') }[k]}\`
const c = '<!--'
</script>
<template>
  <b :title="t('B')" /> <!-- {{ t('no') }} --> {{ t('C') }}
</template>
`), ['A', 'B', 'C'])
  // pug has no {{ }}: all of it is code.
  assert.deepEqual(found(`<template lang="pug">\np= t('A')\n</template>\n`), ['A'])
  // Written as text in a template, it stays text: nothing to replace, nothing to break.
  assert.equal(transform(`<template><p>Call t('Hi') in your code.</p></template>\n`, '/x/C.vue', catalogs, false), null)
  assert.equal(transform(`const s = "use t('Hi') here"\n`, '/x/a.ts', catalogs, false), null)
})

it('takes this.$t(), $i18n.t() and nuxtApp.$i18n.t() as t(), and only a key written alone as one', () => {
  const out = (source: string) => transform(source, '/x/a.ts', catalogs, false)?.code.split('\n').slice(1).join('\n').replace(/__WB_\w+__/g, 'ID')
  assert.equal(out(`this.$t('Hi', { n }); vm.$te('Hi'); $i18n.t('Hi'); nuxtApp.$i18n.t('Hi'); useNuxtApp().$i18n.tm('Hi')`), `this.__t('ID', { n }); vm.__te('ID'); __t('ID'); nuxtApp.$i18n.__t('ID'); useNuxtApp().$i18n.__tm('ID')`)
  // Another object's t() isn't ours.
  assert.equal(out(`i18n.t('Hi'); this.t('Hi'); obj.te('Hi')`), undefined)
  assert.equal(out('t(`Hi`)'), `__t('ID')`)
  // A key that's only known at run time is left alone (and warned about), not cut short: 'status.' isn't a key.
  const keys = (source: string) => scan(source, false).calls.map(c => c.key)
  assert.deepEqual(keys(`t('status.' + s); t(\`a\${b}\`); t(key); t('ok', { n }); t(\n  'ok'\n)`), [undefined, undefined, undefined, 'ok', 'ok'])
  assert.equal(out(`t('status.' + s)`), undefined)
})

it('reads a component\'s <i18n> blocks: every language in one, or one per language with locale=""', () => {
  const sfc = `<template>{{ t('Close') }} {{ t('Open') }}</template>
<i18n locale="sl">
{ "Close": "Zapri vrata" }
</i18n>
<i18n lang="json" locale="en">
{ "Close": "Close" }
</i18n>
<i18n>
{ "sl": { "Open": "Odpri vrata" } }
</i18n>
`
  const out = transform(sfc, '/x/Door.vue', catalogs, false)!
  assert.deepEqual(Object.values(out.messages), [['Close', 'Zapri vrata'], ['Open', 'Odpri vrata']])
  assert.ok(!out.code.includes('<i18n'), 'every block is gone')
  assert.throws(() => transform(`<template>{{ t('A') }}</template>\n<i18n lang="yaml">\nen:\n  A: A\n</i18n>\n`, '/x/Y.vue', catalogs, false), /yaml; wordbake reads JSON blocks/)
})

it('takes the default language\'s text from its catalog when it differs from the key, and falls back to it', () => {
  const ids = { codes: ['en', 'sl'], defaultLocale: 'en', shared: { en: { 'nav.home': 'Home' }, sl: { 'nav.home': 'TODO_TRANSLATION: nav.home' } } }
  assert.deepEqual(Object.values(transform(`t('nav.home')`, '/x/a.ts', ids, false)!.messages), [['Home', 'Home']])
})

it('writes the browser\'s bundle once per language: words in, copies pointing at the shared chunks', () => {
  const messages = new Map([['0123456789', ['Stop', 'Ustavi']]])
  const chunks = {
    '_nuxt/entry.js': 'import("./page.js");const d=["./lib.js","./page.css"];const l=JSON.parse("__WB_J_locale__")',
    '_nuxt/page.js': 'import{a}from"./lib.js";a(`__WB_0123456789__`)',
    '_nuxt/lib.js': 'export const a=x=>x',
    '_nuxt/other.js': 'import"./lib.js"',
  }
  const out = specialize(chunks, ['_nuxt/page.css'], messages, { locale: ['en', 'sl'] }, ['en', 'sl'], 'en')
  assert.deepEqual(out.localized, ['entry.js', 'page.js'])
  assert.equal(out.code['_nuxt/page.js'], 'import{a}from"./lib.js";a("Stop")')
  assert.equal(out.copies['_nuxt/sl/page.js'], 'import{a}from"../lib.js";a("Ustavi")')
  assert.equal(out.copies['_nuxt/sl/entry.js'], 'import("./page.js");const d=["../lib.js","../page.css"];const l=JSON.parse("\\"sl\\"")')
  assert.deepEqual(Object.keys(out.copies).sort(), ['_nuxt/sl/entry.js', '_nuxt/sl/page.js'])
  assert.throws(() => specialize({ '_nuxt/a.js': 'f("__WB_ffffffffff__")' }, [], messages, {}, ['en', 'sl'], 'en'), /no message/)
  assert.throws(() => specialize({ '_nuxt/a.js': 'f("__WB_0123456789__",__VITE_PRELOAD__)' }, [], messages, {}, ['en', 'sl'], 'en'), /too early/)
})

it('formats as vue-i18n does: {name}, {\'@\'}, plural forms with {count} by the language\'s rules', () => {
  assert.equal(formatCall('Mention {who} with {\'@\'}', { who: 'ana' }, undefined, 'en'), 'Mention ana with @')
  assert.equal(formatCall('{count} file | {count} files', 1, undefined, 'en'), '1 file')
  assert.equal(formatCall('{count} file | {count} files', { count: 3 }, undefined, 'en'), '3 files')
  assert.equal(formatCall('{count} file | {count} files', { count: '1,000' }, 1000, 'en'), '1,000 files')
  const sl = '{count} datoteka | {count} datoteki | {count} datoteke | {count} datotek'
  assert.deepEqual([1, 2, 3, 5, 101, 0].map(n => formatCall(sl, n, undefined, 'sl')), ['1 datoteka', '2 datoteki', '3 datoteke', '5 datotek', '101 datoteka', '0 datotek'])
  const apples = 'no apples | one apple | {count} apples'
  assert.deepEqual([0, 1, 2].map(n => formatCall(apples, n, undefined, 'en')), ['no apples', 'one apple', '2 apples'], 'vue-i18n\'s zero form')
  assert.deepEqual([0, 1, 2, 5].map(n => formatCall(`nič | ${sl}`, n, undefined, 'sl')), ['nič', '1 datoteka', '2 datoteki', '5 datotek'], 'a zero form in any language')
  assert.equal(formatCall('a | b', undefined, undefined, 'en'), 'a', 'no count reads as one')
  assert.equal(formatCall('{missing}', {}, undefined, 'en'), '{missing}')
  assert.equal(formatCall(`Home {'|'} Site`, undefined, undefined, 'en'), 'Home | Site', 'a | in a literal isn\'t a plural form')
  assert.equal(formatCall(`{n} item {'|'} list | {n} items {'|'} list`, 2, undefined, 'en'), '2 items | list')
})

it('resolves the options: codes or objects, names and directions from Intl, the first one the default', () => {
  const o = resolveOptions({ locales: ['en', { code: 'sl', language: 'sl-SI' }, 'de', 'ar'] })
  assert.deepEqual(o.locales, [
    { code: 'en', name: 'English', language: 'en', dir: 'ltr' },
    { code: 'sl', name: 'Slovenščina', language: 'sl-SI', dir: 'ltr' },
    { code: 'de', name: 'Deutsch', language: 'de', dir: 'ltr' },
    { code: 'ar', name: 'العربية', language: 'ar', dir: 'rtl' },
  ])
  assert.equal(o.defaultLocale, 'en')
  assert.equal(o.strategy, 'prefix_except_default')
  assert.equal(o.detect.cookieKey, 'i18n_redirected')
  assert.throws(() => resolveOptions({ locales: ['en'], defaultLocale: 'sl' }), /isn't one of the locales/)
  // What Intl would throw on at run time, said when the app is built.
  assert.throws(() => resolveOptions({ locales: ['en', 'en_US'] }), /"en_US" isn't a BCP 47 language tag/)
  assert.throws(() => resolveOptions({ locales: ['en', 'de', 'en'] }), /en is listed twice/)
  assert.throws(() => resolveOptions({ locales: ['en', 'de/at'] }), /letters, digits/)
  // A code Intl doesn't know is named by its language.
  assert.deepEqual(resolveOptions({ locales: [{ code: 'en_US', language: 'en-US' }, { code: 'cn', language: 'zh-CN' }] }).locales.map(l => l.name), ['American English', '中文（中国）'])
})

it('falls back as vue-i18n does: the language, its base language, the fallbacks given, then the default', () => {
  const o = resolveOptions({ locales: ['en', 'pt', 'pt-br', 'de', 'de-ch', 'fr'], fallbackLocale: { 'de-ch': ['fr'] } })
  assert.deepEqual(o.fallbacks, { 'en': [], 'pt': ['en'], 'pt-br': ['pt', 'en'], 'de': ['en'], 'de-ch': ['de', 'fr', 'en'], 'fr': ['en'] })
  const catalogs = {
    codes: ['en', 'pt', 'pt-br'],
    defaultLocale: 'en',
    fallbacks: { 'en': [], 'pt': ['en'], 'pt-br': ['pt', 'en'] },
    shared: { 'en': { Hi: 'Hi' }, 'pt': { Hi: 'Olá' }, 'pt-br': { Hi: 'TODO_TRANSLATION: Hi' } },
  }
  assert.deepEqual(Object.values(transform(`t('Hi')`, '/x/a.ts', catalogs, false)!.messages), [['Hi', 'Olá', 'Olá']])
})

it('writes linked messages in (@:key, @.upper:key), in each language', () => {
  const lookup = (k: string) => ({ 'brand': 'Wordbake', 'nav.home': 'Home of @:brand', 'loop': '@:loop' } as Record<string, string>)[k]
  assert.equal(link('@:nav.home. @.upper:brand, @:{\'brand\'}', lookup), 'Home of Wordbake. WORDBAKE, Wordbake')
  assert.equal(link('mail hello{\'@\'}x.com or @:nothing', lookup), 'mail hello{\'@\'}x.com or @:nothing')
  assert.ok(link('@:loop', lookup).includes('@:loop'), 'a loop stops')
  const catalogs = { codes: ['en', 'sl'], defaultLocale: 'en', shared: { en: { brand: 'Wordbake', title: '@:brand demo' }, sl: { brand: 'Wordbake', title: 'Predstavitev @:brand' } } }
  assert.deepEqual(Object.values(transform(`t('title')`, '/x/a.ts', catalogs, false)!.messages), [['Wordbake demo', 'Predstavitev Wordbake']])
})

it('builds te() into whether each language has the key, and tm() into the messages under it', () => {
  const catalogs = { codes: ['en', 'sl'], defaultLocale: 'en', shared: { en: { 'list.0': 'One', 'list.1': 'Two', 'only.en': 'x' }, sl: { 'list.0': 'Ena', 'list.1': 'TODO_TRANSLATION: Two' } } }
  const out = transform(`const a = te('only.en'); const b = $tm('list')`, '/x/a.ts', catalogs, false)!
  assert.deepEqual(Object.values(out.messages), [['1', ''], ['["One","Two"]', '["Ena","Two"]']])
  assert.match(out.code, /^import .*\nconst a = __te\('__WB_\w+__'\); const b = __tm\('__WB_\w+__'\)$/)
  assert.equal(transform(`$i18n.t('only.en')`, '/x/b.ts', catalogs, false)!.code.split('\n')[1], `__t('__WB_${Object.keys(transform(`t('only.en')`, '/x/c.ts', catalogs, false)!.messages)[0]}__')`)
})

it('reads nested catalogs as key paths, and writes each key back where it was', () => {
  const file = { home: { title: 'Home', list: ['a', 'b'] }, flat: 'Flat' }
  assert.deepEqual(flatten(file), { 'home.title': 'Home', 'home.list.0': 'a', 'home.list.1': 'b', 'flat': 'Flat' })
  assert.deepEqual(nest({ 'home.title': 'Domov', 'home.list.0': 'A', 'home.list.1': 'B', 'flat': 'Ravno', 'New one': 'Nov' }, file), { 'New one': 'Nov', 'flat': 'Ravno', 'home': { list: ['A', 'B'], title: 'Domov' } })
})

function routing(strategy: 'no_prefix' | 'prefix_except_default' | 'prefix' | 'prefix_and_default', detect = {}) {
  return {
    locales: [{ code: 'en', language: 'en' }, { code: 'sl', language: 'sl-SI' }, { code: 'pt-br', language: 'pt-BR' }],
    defaultLocale: 'en',
    strategy,
    detect: { browser: true, cookieKey: 'locale', redirectOn: 'root' as const, alwaysRedirect: false, ...detect },
  }
}

it('finds a visitor\'s language: the cookie, then the browser\'s languages, then the fallback, then the default', () => {
  const o = routing('no_prefix')
  const pick = (cookie: string, accept: string) => detectLocale(cookie, accept, o).locale
  assert.equal(pick('a=1; locale=sl', ''), 'sl')
  assert.equal(pick('locale=xx', 'de-AT,de;q=0.9,sl;q=0.8'), 'sl')
  assert.equal(pick('', 'pt-BR'), 'pt-br')
  assert.equal(pick('', 'en;q=0.1, sl-SI;q=0.9'), 'sl')
  assert.equal(pick('', 'fr, *'), 'en')
  assert.equal(detectLocale('', 'fr', { ...o, detect: { ...o.detect, fallbackLocale: 'sl' } }).locale, 'sl')
  assert.equal(detectLocale('locale=sl', 'pt-BR', { ...o, detect: { ...o.detect, browser: false } }).locale, 'sl', 'the cookie still counts with detection off')
  assert.equal(detectLocale('', 'pt-BR', { ...o, detect: { ...o.detect, browser: false } }).locale, 'en')
})

it('knows a page\'s language from its URL, and the same page in another language, per strategy', () => {
  const o = routing('prefix_except_default')
  assert.deepEqual(['/', '/about', '/sl', '/sl/about?x=1', '/en/about', '/slovenia'].map(p => localeFromPath(p, o)), ['en', 'en', 'sl', 'sl', 'en', 'en'])
  assert.equal(localeFromPath('/about', routing('prefix')), undefined)
  assert.equal(localeFromPath('/sl/about', routing('no_prefix')), undefined)
  assert.equal(pathIn('/sl/about?x=1#h', 'en', o), '/about?x=1#h')
  assert.equal(pathIn('/about', 'pt-br', o), '/pt-br/about')
  assert.equal(pathIn('/sl', 'en', o), '/')
  assert.equal(pathIn('/', 'sl', o), '/sl')
  assert.equal(pathIn('/sl/about', 'en', routing('prefix')), '/en/about')
  assert.equal(pathIn('/about', 'en', routing('prefix_and_default')), '/en/about')
})

it('gives a page with a path per language that language\'s path, with its params', () => {
  // As module.ts writes them: static pages first.
  const pages = [
    { 'en': '/activities/new', 'sl': '/aktivnosti/nova', 'pt-br': '/atividades/nova' },
    { 'en': '/activities', 'sl': '/aktivnosti', 'pt-br': '/atividades' },
    { 'en': '/activities/:slug()', 'sl': '/aktivnosti/:slug()', 'pt-br': '/atividades/:slug()' },
    { 'en': '/docs/:path(.*)*', 'sl': '/navodila/:path(.*)*', 'pt-br': '/docs/:path(.*)*' },
    { 'en': '/archive/:year?', 'sl': '/arhiv/:year?', 'pt-br': '/arquivo/:year?' },
  ]
  const o = { ...routing('prefix_except_default'), pages }
  assert.equal(pathIn('/activities/rafting?date=1#top', 'sl', o), '/sl/aktivnosti/rafting?date=1#top')
  assert.equal(pathIn('/sl/aktivnosti/rafting', 'en', o), '/activities/rafting')
  assert.equal(pathIn('/sl/aktivnosti/rafting', 'pt-br', o), '/pt-br/atividades/rafting')
  assert.equal(pathIn('/sl/aktivnosti/', 'en', o), '/activities', 'a trailing slash')
  assert.equal(pathIn('/activities/new', 'sl', o), '/sl/aktivnosti/nova', 'a static page before a dynamic one')
  assert.equal(pathIn('/docs/a/b', 'sl', o), '/sl/navodila/a/b')
  assert.equal(pathIn('/sl/navodila', 'en', o), '/docs', 'an empty catch-all')
  assert.equal(pathIn('/archive/2025', 'sl', o), '/sl/arhiv/2025')
  assert.equal(pathIn('/sl/arhiv', 'en', o), '/archive', 'an optional param left out')
  assert.equal(pathIn('/about', 'sl', o), '/sl/about', 'a page with one path')
  assert.equal(pathIn('/sl/activities', 'en', o), '/activities', 'another language\'s path: only the prefix changes')
  assert.equal(pathIn('/activities.json', 'sl', o), '/sl/activities.json', 'a literal dot is a dot')
  assert.equal(pathIn('/en/activities/x', 'sl', { ...routing('prefix'), pages }), '/sl/aktivnosti/x')
})

it('sends a visitor to their language as @nuxtjs/i18n does: on / once, every path, or always with prefix', () => {
  const to = (path: string, cookie: string, accept: string, o = routing('prefix_except_default')) => redirectTarget(path, detectLocale(cookie, accept, o), o, pathIn)
  assert.equal(to('/', '', 'sl'), '/sl')
  assert.equal(to('/?q=1', '', 'sl'), '/sl?q=1')
  assert.equal(to('/', 'locale=en', 'sl'), undefined, 'the cookie remembers a choice: once')
  assert.equal(to('/', 'locale=sl', 'en', routing('prefix_except_default', { alwaysRedirect: true })), '/sl')
  assert.equal(to('/about', '', 'sl'), undefined, 'redirectOn root')
  assert.equal(to('/about', '', 'sl', routing('prefix_except_default', { redirectOn: 'all' })), '/sl/about')
  assert.equal(to('/sl/about', '', 'en', routing('prefix_except_default', { redirectOn: 'no prefix' })), undefined)
  assert.equal(to('/', '', 'sl', routing('prefix_except_default', { browser: false })), undefined)
  assert.equal(to('/about', '', 'sl', routing('prefix')), '/sl/about', 'prefix: never without one')
  assert.equal(to('/en/about', '', 'sl', routing('prefix')), undefined)
  assert.equal(to('/', '', 'sl', routing('no_prefix')), undefined)
})

it('runs the same functions from their source, as the inline script of a static page does', () => {
  const o = routing('prefix_except_default')
  // eslint-disable-next-line no-new-func
  const script = new Function('cookie', 'accept', 'path', `const o = ${JSON.stringify(o)}
const found = (${detectLocale})(cookie, accept, o)
return (${redirectTarget})(path, found, o, ${pathIn}) ?? (${localeFromPath})(path, o) ?? found.locale`)
  assert.equal(script('', 'sl', '/'), '/sl')
  assert.equal(script('locale=en', 'sl', '/'), 'en')
  assert.equal(script('', 'en', '/sl/about'), 'sl')
})
