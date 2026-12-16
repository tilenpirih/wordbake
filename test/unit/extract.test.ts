import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, it } from 'node:test'
import { extract } from '../../src/extract.ts'
import { resolveOptions } from '../../src/options.ts'

const root = mkdtempSync(join(tmpdir(), 'wordbake-extract-'))
after(() => rmSync(root, { recursive: true, force: true }))
function write(file: string, content: string) {
  mkdirSync(dirname(join(root, file)), { recursive: true })
  writeFileSync(join(root, file), content)
}
const options = resolveOptions({ locales: ['en', 'sl'] })

it('puts every key in the catalogs, keeps what was translated, drops what nothing uses, and leaves a component its own', () => {
  write('app/pages/index.vue', `<template>
  <p>{{ t('Hello, {name}!', { name }) }} {{ t('Close') }}</p>
  <i18n-t keypath="Read {docs}." tag="p" />
</template>

<i18n lang="json">
{ "en": { "Close": "Close", "Gone": "Gone" }, "sl": { "Close": "Zapri vrata" } }
</i18n>
`)
  write('app/stores/a.ts', `// t('not this one')\nexport const label = () => t('Close')\nexport const dynamic = (k: string) => t(k)\n`)
  write('server/api/x.ts', `export default () => t('From the server')\n`)
  write('i18n/locales/sl.json', JSON.stringify({ 'Close': 'Zapri', 'Unused': 'Neuporabljeno', 'Hello, {name}!': 'Živjo, {name}!' }))

  const report = extract([root], [join(root, 'app'), join(root, 'server')], options)
  assert.deepEqual(report.warnings, ['app/stores/a.ts: t() with a key that isn\'t a string literal can\'t be extracted'])
  const out = Object.fromEntries(report.changes.map(c => [c.file.slice(root.length + 1), c.content]))
  assert.deepEqual(Object.keys(out).sort(), ['app/pages/index.vue', 'i18n/locales/en.json', 'i18n/locales/sl.json'])
  assert.deepEqual(JSON.parse(out['i18n/locales/sl.json']!), {
    'Close': 'Zapri',
    'From the server': 'TODO_TRANSLATION: From the server',
    'Hello, {name}!': 'Živjo, {name}!',
    'Read {docs}.': 'TODO_TRANSLATION: Read {docs}.',
  })
  assert.deepEqual(Object.keys(JSON.parse(out['i18n/locales/en.json']!)), ['Close', 'From the server', 'Hello, {name}!', 'Read {docs}.'])
  // The component keeps "Close" (its own translation), gets the language it lacked, and loses "Gone".
  assert.ok(out['app/pages/index.vue']!.endsWith(`<i18n lang="json">
{
  "en": {
    "Close": "Close"
  },
  "sl": {
    "Close": "Zapri vrata"
  }
}
</i18n>
`))
  assert.deepEqual(report.todo, { en: 0, sl: 2 })

  // Written, it's settled: nothing changes the second time.
  for (const [file, content] of Object.entries(out))
    write(file, content)
  assert.deepEqual(extract([root], [join(root, 'app'), join(root, 'server')], options).changes, [])
  assert.equal(readFileSync(join(root, 'i18n/locales/sl.json'), 'utf8').split('\n')[1], '  "Close": "Zapri",')
})

it('keeps a nested catalog nested, and keeps what te(), tm() and linked messages use without adding them', () => {
  const nested = mkdtempSync(join(tmpdir(), 'wordbake-nested-'))
  after(() => rmSync(nested, { recursive: true, force: true }))
  const put = (file: string, content: string) => {
    mkdirSync(dirname(join(nested, file)), { recursive: true })
    writeFileSync(join(nested, file), content)
  }
  put('app/pages/index.vue', `<template>{{ t('home.title') }} {{ te('home.badge') ? t('New') : '' }} <li v-for="f in tm('features')">{{ rt(f) }}</li></template>\n`)
  put('i18n/locales/en.json', JSON.stringify({ brand: 'Kova', home: { title: 'Welcome to @:brand', badge: 'Beta', old: 'Gone' }, features: ['Fast', 'Small'] }))
  put('i18n/locales/sl.json', JSON.stringify({ brand: 'Kova', home: { title: 'Dobrodošli v @:brand' }, features: ['Hiter'] }))
  const out = Object.fromEntries(extract([nested], [join(nested, 'app')], options).changes.map(c => [c.file.slice(nested.length + 1), JSON.parse(c.content)]))
  assert.deepEqual(out['i18n/locales/en.json'], { New: 'New', brand: 'Kova', features: ['Fast', 'Small'], home: { badge: 'Beta', title: 'Welcome to @:brand' } })
  // What Slovenian lacks goes where English has it.
  assert.deepEqual(out['i18n/locales/sl.json'], {
    New: 'TODO_TRANSLATION: New',
    brand: 'Kova',
    features: ['Hiter', 'TODO_TRANSLATION: features.1'],
    home: { badge: 'TODO_TRANSLATION: home.badge', title: 'Dobrodošli v @:brand' },
  })
})

it('keeps what the code uses wherever it is written, takes no part of a key for a key, and joins a block per language into one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wordbake-more-'))
  after(() => rmSync(dir, { recursive: true, force: true }))
  const put = (file: string, content: string) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), content)
  }
  // `image/*` isn't a comment: the translation of what comes after it isn't dropped.
  put('app/components/Upload.vue', `<template>\n  <input accept="image/*">\n  <p>{{ t('Drop a picture') }}</p>\n  <p>Write t('Not a key') here.</p>\n</template>\n\n<style>\n/* the picker */\n</style>\n`)
  put('app/components/Legacy.vue', `<script>\nexport default { computed: { label() { return this.$t('From the options API') } } }\n</script>\n`)
  put('app/utils/status.ts', `export const statusLabel = (s: string) => t('status.' + s)\n`)
  put('app/components/Door.vue', `<template>{{ t('Close') }}</template>\n\n<i18n locale="en">\n{ "Close": "Close" }\n</i18n>\n\n<i18n locale="sl">\n{ "Close": "Zapri vrata" }\n</i18n>\n`)
  put('i18n/locales/sl.json', JSON.stringify({ 'Drop a picture': 'Spusti sliko' }))
  const report = extract([dir], [join(dir, 'app')], options)
  assert.deepEqual(report.warnings, ['app/utils/status.ts: t() with a key that isn\'t a string literal can\'t be extracted'])
  const out = Object.fromEntries(report.changes.map(c => [c.file.slice(dir.length + 1), c.content]))
  assert.deepEqual(JSON.parse(out['i18n/locales/sl.json']!), { 'Drop a picture': 'Spusti sliko', 'From the options API': 'TODO_TRANSLATION: From the options API' })
  assert.equal(out['app/components/Door.vue'], `<template>{{ t('Close') }}</template>\n\n<i18n lang="json">\n{\n  "en": {\n    "Close": "Close"\n  },\n  "sl": {\n    "Close": "Zapri vrata"\n  }\n}\n</i18n>\n`)
})
