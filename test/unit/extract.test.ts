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
