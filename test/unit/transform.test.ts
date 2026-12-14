import assert from 'node:assert/strict'
import { it } from 'node:test'
import { resolveOptions } from '../../src/options.ts'
import { formatCall } from '../../src/runtime/format.ts'
import { detectLocale } from '../../src/runtime/server/detect.ts'
import { specialize } from '../../src/specialize.ts'
import { transform } from '../../src/transform.ts'

const catalogs = {
  codes: ['en', 'sl'],
  defaultLocale: 'en',
  shared: { en: { Close: 'Close', Hi: 'Hi' }, sl: { Close: 'Zapri', Hi: 'TODO_TRANSLATION: Hi' } },
}

it('builds t() into an id per message: a component\'s own translation first, the catalogs for tg() and <i18n-t>', () => {
  const sfc = `<script setup lang="ts">
// t('in a comment') isn't a key
const a = t('Close')
</script>

<template>
  <b>{{ tg('Close') }} {{ t('It\\'s {n}', { n: 1 }) }}</b>
  <i18n-t keypath="Hi" tag="span" />
</template>

<i18n lang="json">
{ "en": { "Close": "Close" }, "sl": { "Close": "Zapri vrata" } }
</i18n>
`
  const out = transform(sfc, '/x/Door.vue', catalogs, false)!
  assert.deepEqual(Object.values(out.messages), [['Close', 'Zapri vrata'], ['Close', 'Zapri'], ['It\'s {n}', 'It\'s {n}'], ['Hi', 'Hi']])
  assert.deepEqual(out.missing, ['It\'s {n}'])
  assert.ok(!out.code.includes('<i18n lang'), 'the block is gone')
  assert.ok(out.code.includes(`// t('in a comment')`), 'comments are left alone')
  assert.match(out.code, /<script setup lang="ts">\nimport \{ __t, __tr \} from '#wordbake\/runtime'\n/)
  assert.match(out.code, /:keypath="__tr\('__WB_[0-9a-f]{10}__'\)"/)
  assert.match(out.code, /__t\('__WB_[0-9a-f]{10}__', \{ n: 1 \}\)/)
  assert.ok(!/(?<![\w$])(?:t|tg)\('(?!in a comment)/.test(out.code), 'no t() left')
})

it('registers the messages on the server and in dev; a plain .ts file gets the imports at its top', () => {
  const ts = transform(`export const x = () => $t('Close')\n`, '/x/a.ts', catalogs, true)!
  assert.match(ts.code, /^import \{ __t, __tr \} from '#wordbake\/runtime'\nimport 'virtual:wordbake\/[0-9a-f]{10}-[0-9a-f]{10}'\n/)
  assert.equal(transform('const t = 1\n', '/x/b.ts', catalogs, true), null)
  // A template-only component gets a <script setup> for the import.
  assert.match(transform(`<template>{{ t('Hi') }}</template>\n`, '/x/C.vue', catalogs, true)!.code, /^<script setup>\nimport/)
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
  assert.equal(formatCall('a | b', undefined, undefined, 'en'), 'a', 'no count reads as one')
  assert.equal(formatCall('{missing}', {}, undefined, 'en'), '{missing}')
})

it('picks a request\'s language: the cookie, then the browser\'s languages, then the default', () => {
  const languages = { locales: [{ code: 'en', language: 'en' }, { code: 'sl', language: 'sl-SI' }, { code: 'pt-br', language: 'pt-BR' }], defaultLocale: 'en', cookie: 'locale' }
  const pick = (h: Record<string, string>) => detectLocale(new Headers(h), languages)
  assert.equal(pick({ cookie: 'a=1; locale=sl' }), 'sl')
  assert.equal(pick({ 'cookie': 'locale=xx', 'accept-language': 'de-AT,de;q=0.9,sl;q=0.8' }), 'sl')
  assert.equal(pick({ 'accept-language': 'pt-BR' }), 'pt-br')
  assert.equal(pick({ 'accept-language': 'en;q=0.1, sl-SI;q=0.9' }), 'sl')
  assert.equal(pick({ 'accept-language': 'fr, *' }), 'en')
  assert.equal(pick({}), 'en')
})

it('resolves the options: codes or objects, names in their own language, the first one the default', () => {
  const o = resolveOptions({ locales: ['en', { code: 'sl', language: 'sl-SI' }, 'de'] })
  assert.deepEqual(o.locales, [{ code: 'en', name: 'English', language: 'en' }, { code: 'sl', name: 'Slovenščina', language: 'sl-SI' }, { code: 'de', name: 'Deutsch', language: 'de' }])
  assert.equal(o.defaultLocale, 'en')
  assert.throws(() => resolveOptions({ locales: ['en'], defaultLocale: 'sl' }), /isn't one of the locales/)
})
