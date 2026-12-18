// The demo in dev (nuxi dev): every language from the same scripts, the server's t(), and a catalog's edit there on
// the next request, without a restart.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, it } from 'node:test'

const root = join(import.meta.dirname, '../..')
const demo = join(root, 'demo')
const base = 'http://127.0.0.1:3992'
const page = async (path: string, headers: Record<string, string> = {}) => (await fetch(base + path, { headers })).text()
let server: ReturnType<typeof spawn> | undefined

before(async () => {
  execFileSync('pnpm', ['exec', 'nuxt-module-build', 'build', '--stub'], { cwd: root, stdio: 'pipe' })
  // Its own process group: nuxi starts processes of its own, which go with it.
  server = spawn('pnpm', ['exec', 'nuxi', 'dev', '--port', '3992', '--host', '127.0.0.1'], { cwd: demo, stdio: 'pipe', detached: true })
  // Until the app is ready, Nuxt answers with its loading screen.
  for (let i = 0; i < 600; i++) {
    if ((await page('/').catch(() => '')).includes('<h1>'))
      return
    await new Promise(r => setTimeout(r, 200))
  }
  throw new Error('nuxi dev didn\'t start')
}, { timeout: 180_000 })
after(() => server?.pid && process.kill(-server.pid))

it('renders every language from the same scripts, and translates on the server', async () => {
  assert.match(await page('/'), /<h1>Hello, Ana!<\/h1>/)
  const sl = await page('/sl')
  assert.match(sl, /<h1>Živjo, Ana!<\/h1>/)
  assert.ok(!sl.includes('/_nuxt/sl/'), 'dev has one set of scripts, every language in it')
  const de = await page('/de/so-funktionierts')
  assert.match(de, /<h1>So funktioniert es<\/h1>/)
  assert.match(de, /Auch eine mit der Options API/)
  assert.match(await page('/api/hello', { 'accept-language': 'de' }), /Hallo vom Server/)
})

it('shows an edited translation on the next request', async () => {
  const file = join(demo, 'i18n/locales/sl.json')
  const original = readFileSync(file, 'utf8')
  try {
    writeFileSync(file, original.replace('"Živjo, {name}!"', '"Pozdravljena, {name}!"'))
    let html = ''
    for (let i = 0; i < 50 && !html.includes('Pozdravljena'); i++) {
      await new Promise(r => setTimeout(r, 100))
      html = await page('/sl')
    }
    assert.match(html, /<h1>Pozdravljena, Ana!<\/h1>/)
  }
  finally {
    writeFileSync(file, original)
  }
})
