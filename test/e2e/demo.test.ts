// Builds the demo for production, runs it, and asks it for pages in each language: the words on the server, the
// scripts each page is pointed at, and what's in those scripts (its own language's words, no other's).
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, it } from 'node:test'

const root = join(import.meta.dirname, '../..')
const demo = join(root, 'demo')
const assets = join(demo, '.output/public/_nuxt')
const base = 'http://127.0.0.1:3987'
let server: ReturnType<typeof spawn> | undefined

before(async () => {
  execFileSync('pnpm', ['exec', 'nuxt-module-build', 'build', '--stub'], { cwd: root, stdio: 'pipe' })
  execFileSync('pnpm', ['exec', 'nuxi', 'build'], { cwd: demo, stdio: 'pipe' })
  server = spawn(process.execPath, ['.output/server/index.mjs'], { cwd: demo, env: { ...process.env, PORT: '3987', HOST: '127.0.0.1' }, stdio: 'pipe' })
  for (let i = 0; i < 100; i++) {
    if (await fetch(base).then(r => r.ok, () => false))
      return
    await new Promise(r => setTimeout(r, 100))
  }
  throw new Error('the demo didn\'t start')
}, { timeout: 180_000 })
after(() => server?.kill())

const page = (cookie: string) => fetch(`${base}/`, { headers: { cookie } }).then(r => r.text())
const scripts = (html: string) => [...html.matchAll(/"(\/_nuxt\/[^"]+\.js)"/g)].map(m => m[1]!)
const js = (dir: string) => readdirSync(dir).filter(f => f.endsWith('.js')).map(f => readFileSync(join(dir, f), 'utf8')).join('\n')

it('renders each language on the server and points its pages at that language\'s scripts', async () => {
  const en = await page('locale=en')
  assert.match(en, /Hello, Ana!/)
  assert.match(en, /<html[^>]* lang="en"/)
  assert.ok(!scripts(en).some(s => /\/_nuxt\/(?:sl|de)\//.test(s)), 'English loads the default scripts')

  const sl = await page('locale=sl')
  assert.match(sl, /Živjo, Ana!/)
  assert.match(sl, /V košari je 1 jabolko\./)
  assert.match(sl, /<html[^>]* lang="sl-SI"/)
  const own = scripts(sl).filter(s => s.startsWith('/_nuxt/sl/'))
  assert.ok(own.length, 'Slovenian loads scripts from /_nuxt/sl/')
  assert.ok(scripts(sl).some(s => !s.startsWith('/_nuxt/sl/')), 'the code without words (Vue…) is shared, not copied')
  for (const s of own)
    assert.ok(readdirSync(join(assets, 'sl')).includes(s.split('/').pop()!), `${s} exists`)
})

it('writes each language\'s words into its own copy of the scripts, and no other language\'s', () => {
  const en = js(assets)
  const sl = js(join(assets, 'sl'))
  const de = js(join(assets, 'de'))
  assert.ok(en.includes('Add an apple') && !en.includes('Dodaj jabolko') && !en.includes('Einen Apfel'))
  assert.ok(sl.includes('Dodaj jabolko') && !sl.includes('Add an apple') && !sl.includes('Einen Apfel'))
  assert.ok(de.includes('Einen Apfel hinzufügen') && !de.includes('Dodaj jabolko'))
  assert.ok(![en, sl, de].some(code => code.includes('__WB_')), 'no placeholder left')
})

it('answers in the language of the request on the server, the browser\'s when there\'s no cookie', async () => {
  const hello = (headers: Record<string, string>) => fetch(`${base}/api/hello`, { headers }).then(r => r.json()) as Promise<{ message: string }>
  assert.match((await hello({ 'accept-language': 'de-AT,de;q=0.9' })).message, /^Hallo vom Server/)
  assert.match((await hello({ 'accept-language': 'de', 'cookie': 'locale=sl' })).message, /^Pozdrav s strežnika/)
  assert.match((await hello({})).message, /^Hello from the server/)
})

it('has the demo\'s catalogs up to date (wordbake extract --check)', () => {
  execFileSync('pnpm', ['exec', 'wordbake', 'extract', '--check'], { cwd: demo, stdio: 'pipe' })
})
