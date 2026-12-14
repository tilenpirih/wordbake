#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import process from 'node:process'
import { loadNuxtConfig } from '@nuxt/kit'
import { extract } from './extract.ts'
import { resolveOptions } from './options.ts'

const HELP = `wordbake extract [--check] [--cwd <dir>]

  Puts every key the code uses (t('…'), $t('…'), <i18n-t keypath="…">) into the catalogs, <dir>/<code>.json as
  nuxt.config's wordbake.dir says (i18n/locales by default), and drops the ones nothing uses any more. A new key's
  value is the key itself in the default language and "TODO_TRANSLATION: <key>" in the others, to translate there.

  --check   write nothing; exit 1 if anything would change (for CI)
  --cwd     the Nuxt project (default: this folder)
`

const args = process.argv.slice(2)
const [command] = args
if (command !== 'extract') {
  console.log(HELP)
  process.exit(command && !['help', '--help', '-h'].includes(command) ? 1 : 0)
}
const check = args.includes('--check')
const at = args.indexOf('--cwd')
const cwd = resolve(at >= 0 ? args[at + 1]! : '.')

const config = await loadNuxtConfig({ cwd })
const options = resolveOptions((config as { wordbake?: object }).wordbake)
const root = config.rootDir
const roots = config._layers.map(l => l.config.rootDir)
const dirs = [config.srcDir, config.serverDir, join(root, 'shared'), join(root, 'layers')]
const report = extract(roots, dirs, options)

for (const warning of report.warnings)
  console.warn(`  warn     ${warning}`)
for (const { file, content } of report.changes) {
  if (!check) {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }
  console.log(`  ${check ? 'differs ' : 'updated '} ${relative(root, file)}`)
}
const todo = Object.entries(report.todo).filter(([, n]) => n).map(([code, n]) => `${code} ${n}`)
console.log(`\n${check ? 'Checked' : 'Done'}: ${report.keys} key(s) in ${options.dir}/${report.changes.length ? `, ${report.changes.length} file(s) ${check ? 'out of date' : 'changed'}` : ''}. ${todo.length ? `To translate (TODO_TRANSLATION): ${todo.join(', ')}.` : 'Everything is translated.'}`)
if (check && report.changes.length) {
  console.log('Run wordbake extract.')
  process.exit(1)
}
