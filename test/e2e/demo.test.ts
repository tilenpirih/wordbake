// Builds the demo for production, runs it, and asks it for pages in each language: the words on the server, the
// scripts each page is pointed at, what's in those scripts (its own language's words, no other's), where a visitor is
// sent, and what a cache is told. The default strategy (the language in the URL), then no_prefix (in a cookie).
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, it } from 'node:test'

const root = join(import.meta.dirname, '../..')
const demo = join(root, 'demo')
const scripts = (html: string) => [...html.matchAll(/"(\/_nuxt\/[^"]+\.js)"/g)].map(m => m[1]!)
const js = (dir: string) => readdirSync(dir).filter(f => f.endsWith('.js')).map(f => readFileSync(join(dir, f), 'utf8')).join('\n')

/** Builds the demo (`env`: one of its $env variants) and serves it while the tests run. */
function serve(env: string | undefined, output: string, port: number) {
  const base = `http://127.0.0.1:${port}`
  let server: ReturnType<typeof spawn> | undefined
  before(async () => {
    execFileSync('pnpm', ['exec', 'nuxt-module-build', 'build', '--stub'], { cwd: root, stdio: 'pipe' })
    execFileSync('pnpm', ['exec', 'nuxi', 'build', ...(env ? ['--envName', env] : [])], { cwd: demo, stdio: 'pipe' })
    server = spawn(process.execPath, [`${output}/server/index.mjs`], { cwd: demo, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' }, stdio: 'pipe' })
    for (let i = 0; i < 100; i++) {
      if (await fetch(`${base}/api/hello`).then(r => r.ok, () => false))
        return
      await new Promise(r => setTimeout(r, 100))
    }
    throw new Error('the demo didn\'t start')
  }, { timeout: 180_000 })
  after(() => server?.kill())
  return (path: string, headers: Record<string, string> = {}) => fetch(`${base}${path}`, { headers, redirect: 'manual' })
}

describe('the language in the URL (prefix_except_default)', () => {
  const get = serve(undefined, '.output', 3987)
  const assets = join(demo, '.output/public/_nuxt')

  it('renders each language at its own URL and points its pages at that language\'s scripts', async () => {
    const en = await (await get('/')).text()
    assert.match(en, /Hello, Ana!/)
    assert.match(en, /<html[^>]* lang="en" dir="ltr"/)
    assert.ok(!scripts(en).some(s => /\/_nuxt\/(?:sl|de)\//.test(s)), 'English loads the default scripts')

    const sl = await (await get('/sl')).text()
    assert.match(sl, /Živjo, Ana!/)
    assert.match(sl, /V košari je 1 jabolko\./)
    assert.match(sl, /<html[^>]* lang="sl-SI"/)
    const own = scripts(sl).filter(s => s.startsWith('/_nuxt/sl/'))
    assert.ok(own.length, 'Slovenian loads scripts from /_nuxt/sl/')
    assert.ok(scripts(sl).some(s => !s.startsWith('/_nuxt/sl/')), 'the code without words (Vue…) is shared, not copied')
    for (const s of own)
      assert.ok(readdirSync(join(assets, 'sl')).includes(s.split('/').pop()!), `${s} exists`)
    assert.match((await (await get('/de')).text()), /1\.234\.567,5 · 14\. Dezember 2026/, '$n and $d in the page\'s language')
    // A component's scoped styles (BasketCard) name it as the server rendered it.
    const scoped = new Set(readdirSync(assets).filter(f => f.endsWith('.css')).flatMap(f => readFileSync(join(assets, f), 'utf8').match(/h2\[data-v-[0-9a-f]+\]/g) ?? []).map(s => s.slice(3, -1)))
    assert.ok(scoped.size, 'the browser\'s CSS has BasketCard\'s scoped style')
    for (const id of scoped)
      assert.match(sl, new RegExp(`<h2 ${id}`), `${id}: the server's HTML has the id the browser's CSS styles`)
    // An error page is rendered by a request of Nuxt's own (/__nuxt_error): still the page's language and scripts.
    const missing = await get('/sl/no-such-page', { accept: 'text/html' })
    const notFound = await missing.text()
    assert.equal(missing.status, 404)
    assert.match(notFound, /<html[^>]* lang="sl-SI"/)
    assert.ok(scripts(notFound).some(s => s.startsWith('/_nuxt/sl/')), 'a Slovenian 404 loads the Slovenian scripts')
  })

  it('links within the page\'s language, and tells search engines every language\'s URL', async () => {
    const sl = await (await get('/sl/kako-deluje')).text()
    assert.match(sl, /<h1>Kako deluje/)
    assert.match(sl, /Komponenta, napisana z Options API/, 'this.$t() in a component written with the Options API')
    assert.match(sl, /<a href="\/sl"[^>]*>\s*Domov/)
    assert.match(sl, /<link rel="help" href="\/sl">/, 'localePath in a useHead() getter, read after the render')
    assert.match(sl, /<link rel="alternate" hreflang="de" href="http:\/\/127\.0\.0\.1:3987\/de\/so-funktionierts"/, 'each language\'s own path')
    assert.match(sl, /<link rel="alternate" hreflang="x-default" href="http:\/\/127\.0\.0\.1:3987\/how-it-works"/)
    assert.match(sl, /<link rel="canonical" href="http:\/\/127\.0\.0\.1:3987\/sl\/kako-deluje"/)
    assert.equal((await get('/sl/how-it-works', { accept: 'text/html' })).status, 404, 'a page with its own path in Slovenian isn\'t at the English one')
    assert.match(await (await get('/sl')).text(), /<a href="\/sl\/kako-deluje"/, '<nuxt-link-locale to="/how-it-works">')
  })

  it('sends a visitor at / to their language once, and tells a cache that / depends on it', async () => {
    const html = { accept: 'text/html' }
    const first = await get('/', { ...html, 'accept-language': 'sl-SI,sl;q=0.9' })
    assert.equal(first.status, 302)
    assert.equal(first.headers.get('location'), '/sl')
    assert.match(first.headers.get('vary') ?? '', /Accept-Language/)
    const chosen = await get('/', { ...html, 'accept-language': 'sl', 'cookie': 'i18n_redirected=en' })
    assert.equal(chosen.status, 200, 'the cookie remembers English')
    assert.equal((await get('/how-it-works', { ...html, 'accept-language': 'sl' })).status, 200, 'redirectOn: root')
    const page = await get('/sl/kako-deluje', html)
    assert.ok(!page.headers.get('vary')?.includes('Cookie'), 'a page whose URL says its language is the same for everyone')
  })

  it('writes each language\'s words into its own copy of the scripts, and no other language\'s', () => {
    const en = js(assets)
    const sl = js(join(assets, 'sl'))
    const de = js(join(assets, 'de'))
    assert.ok(en.includes('Add an apple') && !en.includes('Dodaj jabolko') && !en.includes('Einen Apfel'))
    assert.ok(sl.includes('Dodaj jabolko') && !sl.includes('Add an apple') && !sl.includes('Einen Apfel'))
    assert.ok(sl.includes('Komponenta, napisana z Options API') && !sl.includes('written with the Options API'))
    assert.ok(de.includes('Einen Apfel hinzufügen') && !de.includes('Dodaj jabolko'))
    assert.ok(![en, sl, de].some(code => code.includes('__WB_')), 'no placeholder left')
  })

  it('answers an API request in the visitor\'s language, and says the answer depends on it', async () => {
    const hello = async (headers: Record<string, string>) => {
      const res = await get('/api/hello', headers)
      return { vary: res.headers.get('vary') ?? '', message: ((await res.json()) as { message: string }).message }
    }
    const de = await hello({ 'accept-language': 'de-AT,de;q=0.9' })
    assert.match(de.message, /^Hallo vom Server/)
    assert.match(de.vary, /Cookie, Accept-Language/)
    assert.match((await hello({ 'accept-language': 'de', 'cookie': 'i18n_redirected=sl' })).message, /^Pozdrav s strežnika/)
    assert.match((await hello({})).message, /^Hello from the server/)
  })

  it('lets the app choose the visitor\'s language (event.context.locale, from a middleware), and ignores one it doesn\'t have', async () => {
    const hello = async (path: string) => ((await (await get(path, { 'accept-language': 'de' })).json()) as { message: string }).message
    assert.match(await hello('/api/hello?lang=sl'), /^Pozdrav s strežnika/)
    assert.match(await hello('/api/hello?lang=en_US'), /^Hallo vom Server/, 'not a locale: the browser\'s language')
    const home = await get('/?lang=sl', { 'accept': 'text/html', 'accept-language': 'de' })
    assert.equal(home.status, 302)
    assert.equal(home.headers.get('location'), '/sl?lang=sl')
  })

  it('has the demo\'s catalogs up to date and translated (wordbake extract --check --strict)', () => {
    execFileSync('pnpm', ['exec', 'wordbake', 'extract', '--check', '--strict'], { cwd: demo, stdio: 'pipe' })
  })
})

describe('the language in a cookie (no_prefix)', () => {
  const get = serve('no-prefix', '.output-no-prefix', 3988)

  it('renders / in the cookie\'s language, else the browser\'s, and tells a cache so', async () => {
    const sl = await get('/', { cookie: 'i18n_redirected=sl', accept: 'text/html' })
    assert.equal(sl.status, 200)
    assert.match(sl.headers.get('vary') ?? '', /Cookie, Accept-Language/)
    const html = await sl.text()
    assert.match(html, /Živjo, Ana!/)
    assert.ok(scripts(html).some(s => s.startsWith('/_nuxt/sl/')))
    assert.match(await (await get('/', { 'accept-language': 'de' })).text(), /Hallo, Ana!/)
    assert.equal((await get('/sl', { accept: 'text/html' })).status, 404, 'no language routes')
  })
})
