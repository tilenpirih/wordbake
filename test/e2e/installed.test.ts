// wordbake as an app gets it from npm: the packed tarball in a project's node_modules, in dev and built. The demo links
// the repo itself (workspace:*), which no path of node_modules leads to, so it can't see what Nuxt and Nitro do
// differently with a package: dev once left the server runtime external, where `#wordbake/server` didn't resolve.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, before, describe, it } from 'node:test'

const root = join(import.meta.dirname, '../..')
// In the repo, so Nuxt, Vue and wordbake's own dependencies come from its node_modules, as they would from an app's.
const app = join(root, 'test/.installed')
const nuxi = join(root, 'node_modules/.bin/nuxi')

const files: Record<string, string> = {
  'package.json': JSON.stringify({ name: 'installed', type: 'module', private: true }),
  'nuxt.config.ts': `export default defineNuxtConfig({ modules: ['wordbake'], wordbake: { locales: ['en', 'sl'] }, devtools: { enabled: false }, compatibilityDate: '2026-12-01' })\n`,
  'app/app.vue': `<template><h1>{{ t('Hello, {name}!', { name: 'Ana' }) }}</h1></template>\n`,
  'server/api/hello.get.ts': `export default defineEventHandler(() => ({ message: t('Hello from the server') }))\n`,
  'i18n/locales/en.json': JSON.stringify({ 'Hello, {name}!': 'Hello, {name}!', 'Hello from the server': 'Hello from the server' }),
  'i18n/locales/sl.json': JSON.stringify({ 'Hello, {name}!': 'Živjo, {name}!', 'Hello from the server': 'Pozdrav s strežnika' }),
}

before(() => {
  rmSync(app, { recursive: true, force: true })
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(app, path)), { recursive: true })
    writeFileSync(join(app, path), content)
  }
  // What npm publishes, unpacked where npm would put it. Built first, as prepack would: its log would end up in the JSON.
  execFileSync('pnpm', ['build'], { cwd: root, stdio: 'pipe' })
  const packed = mkdtempSync(join(tmpdir(), 'wordbake-pack-'))
  const [{ filename }] = JSON.parse(execFileSync('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', packed], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }))
  const into = join(app, 'node_modules/wordbake')
  mkdirSync(into, { recursive: true })
  execFileSync('tar', ['-xzf', join(packed, filename), '-C', into, '--strip-components=1'])
  rmSync(packed, { recursive: true, force: true })
}, { timeout: 120_000 })
after(() => rmSync(app, { recursive: true, force: true }))

/** Runs `command` in the app's own process group until it answers at `base`, and stops it after the suite. */
function serve(command: string[], base: string, env: Record<string, string> = {}) {
  let server: ReturnType<typeof spawn> | undefined
  before(async () => {
    server = spawn(command[0]!, command.slice(1), { cwd: app, stdio: 'pipe', detached: true, env: { ...process.env, ...env } })
    // Until the app is ready, Nuxt's dev answers with its loading screen; an error page means it broke.
    for (let i = 0; i < 600; i++) {
      const res = await fetch(base).catch(() => null)
      const html = res ? await res.text() : ''
      if (res?.status === 500)
        throw new Error(`${base} answered 500: ${html.match(/"message":\s*"([^"]+)"/)?.[1] ?? html.slice(0, 300)}`)
      if (html.includes('<h1>'))
        return
      await new Promise(r => setTimeout(r, 200))
    }
    throw new Error(`${command.join(' ')} didn't start`)
  }, { timeout: 180_000 })
  after(() => server?.pid && process.kill(-server.pid))
}

async function translates(base: string) {
  const sl = { 'accept-language': 'sl' }
  assert.match(await (await fetch(base)).text(), /<h1>Hello, Ana!<\/h1>/)
  assert.match(await (await fetch(`${base}/sl`)).text(), /<h1>Živjo, Ana!<\/h1>/)
  assert.deepEqual(await (await fetch(`${base}/api/hello`, { headers: sl })).json(), { message: 'Pozdrav s strežnika' })
}

describe('nuxi dev', { concurrency: false }, () => {
  const base = 'http://127.0.0.1:3993'
  serve([nuxi, 'dev', '--port', '3993', '--host', '127.0.0.1'], base)
  it('renders every language and translates on the server', () => translates(base))
})

describe('nuxi build', { concurrency: false }, () => {
  const base = 'http://127.0.0.1:3994'
  before(() => execFileSync(nuxi, ['build'], { cwd: app, stdio: 'pipe' }), { timeout: 180_000 })
  serve([process.execPath, '.output/server/index.mjs'], base, { PORT: '3994', HOST: '127.0.0.1' })
  it('renders every language and translates on the server', () => translates(base))
})
