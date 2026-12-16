import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, it } from 'node:test'

const cli = join(import.meta.dirname, '../../src/cli.ts')
const dir = mkdtempSync(join(tmpdir(), 'wordbake-cli-'))
after(() => rmSync(dir, { recursive: true, force: true }))
const run = (...args: string[]) => spawnSync(process.execPath, [cli, ...args, '--cwd', dir], { encoding: 'utf8' }).status
const catalog = (code: string) => join(dir, 'i18n/locales', `${code}.json`)

it('reads the options given in modules, writes nothing for --help, and fails --strict while anything is untranslated', () => {
  mkdirSync(join(dir, 'app'))
  writeFileSync(join(dir, 'nuxt.config.ts'), `export default { modules: [['wordbake', { locales: ['en', 'sl'] }]] }\n`)
  writeFileSync(join(dir, 'app/app.vue'), `<template>{{ t('Hello') }}</template>\n`)

  assert.equal(run('extract', '--help'), 0)
  assert.ok(!existsSync(catalog('en')), '--help changes nothing')
  assert.equal(run('extract', '--check'), 1, 'out of date')
  assert.equal(run('extract'), 0)
  assert.deepEqual(JSON.parse(readFileSync(catalog('sl'), 'utf8')), { Hello: 'TODO_TRANSLATION: Hello' }, 'sl, from the inline options')
  assert.equal(run('extract', '--check'), 0, 'up to date, if not translated')
  assert.equal(run('extract', '--check', '--strict'), 1, 'not translated')
  writeFileSync(catalog('sl'), `${JSON.stringify({ Hello: 'Živjo' }, null, 2)}\n`)
  assert.equal(run('extract', '--check', '--strict'), 0)
})
