// The demo written ahead of time (nuxi generate), as an SSR site (twice: / a page, and / only a redirect, under
// /base/) and as an SPA, served from plain files as a static host serves them (unknown paths get 200.html), and opened
// in Chromium: nothing on the server picks a language, the pages' own script does. Needs Chromium (playwright's,
// /usr/bin/chromium, or CHROMIUM=…); skipped without it.
import type { Browser } from 'playwright-core'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { chromium } from 'playwright-core'

const root = join(import.meta.dirname, '../..')
const demo = join(root, 'demo')
const own = chromium.executablePath()
const executable = process.env.CHROMIUM ?? (existsSync(own) ? own : existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
let browser: Browser | undefined

before(async () => {
  if (executable)
    browser = await chromium.launch({ executablePath: executable })
  execFileSync('pnpm', ['exec', 'nuxt-module-build', 'build', '--stub'], { cwd: root, stdio: 'pipe' })
})
after(() => browser?.close())

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' }

/** Generates the demo (`env`) and serves its files at `base` as a static host would while the tests run. */
function generate(env: string, port: number, base: string) {
  const dir = join(demo, `.output-${env}/public`)
  const server = createServer(async (req, res) => {
    const file = async (p: string): Promise<string | null> => stat(p).then(s => s.isDirectory() ? file(join(p, 'index.html')) : p, () => null)
    const path = decodeURIComponent(new URL(req.url!, 'http://x').pathname)
    const found = path.startsWith(base) ? await file(join(dir, path.slice(base.length))) ?? await file(join(dir, '200.html')) : null
    res.setHeader('content-type', (found && TYPES[extname(found)]) ?? 'application/octet-stream')
    res.end(found ? await readFile(found) : '')
  })
  before(() => {
    execFileSync('pnpm', ['exec', 'nuxi', 'generate', '--envName', env], { cwd: demo, stdio: 'pipe' })
    server.listen(port)
  }, { timeout: 180_000 })
  after(() => server.close())
  return `http://127.0.0.1:${port}${base.replace(/\/$/, '')}`
}

/** Opens `path` as a browser that prefers `language`: where it ends up, the heading, its errors, the scripts it loaded. */
async function visit(origin: string, path: string, language: string) {
  const context = await browser!.newContext({ locale: language })
  const page = await context.newPage()
  const errors: string[] = []
  const scripts: string[] = []
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => r.url().endsWith('.js') && scripts.push(new URL(r.url()).pathname))
  await page.goto(origin + path, { waitUntil: 'networkidle' })
  return { page, errors, scripts, at: () => new URL(page.url()).pathname, h1: () => page.textContent('h1') }
}

const KINDS = { static: 'every page prerendered', prefix: 'every page prerendered, all prefixed, under /base/', spa: 'an SPA\'s shell' }

for (const [env, port, base] of [['static', 3989, '/'], ['prefix', 3991, '/base/'], ['spa', 3990, '/']] as const) {
  describe(`generated: ${KINDS[env]}`, () => {
    const origin = generate(env, port, base)

    it('sends a visitor at / to their language, in the browser', { skip: !executable && 'no Chromium' }, async () => {
      assert.ok(existsSync(join(demo, `.output-${env}/public/index.html`)), 'a page at /, not the host\'s fallback')
      const v = await visit(origin, '/', 'sl-SI')
      assert.equal(v.at(), `${base}sl`)
      assert.equal(await v.h1(), 'Živjo, Ana!')
      assert.deepEqual(v.errors, [])
    })

    it('opens any language\'s page directly, navigates within it, and switches to another', { skip: !executable && 'no Chromium' }, async () => {
      const v = await visit(origin, '/de', 'en-US')
      assert.equal(await v.h1(), 'Hallo, Ana!')
      await v.page.click('nav a:nth-child(2)')
      await v.page.waitForURL('**/de/so-funktionierts')
      assert.equal(await v.h1(), 'So funktioniert es')
      assert.match(await v.page.textContent('#options-api') ?? '', /^\s*Auch eine mit der Options API/)
      await v.page.selectOption('select', 'sl')
      await v.page.waitForURL('**/sl/kako-deluje')
      await v.page.waitForLoadState('networkidle')
      assert.equal(await v.h1(), 'Kako deluje')
      assert.match(await v.page.textContent('#options-api') ?? '', /^\s*Komponenta, napisana z Options API/)
      assert.deepEqual(v.errors, [])
      // A chunk with words in it came from the page's language's folder only, never the default language's as well.
      const { files } = JSON.parse(readFileSync(join(demo, `.nuxt-${env}/wordbake-localized.json`), 'utf8')) as { files: string[] }
      const own = v.scripts.filter(s => files.includes(s.split('/').pop()!))
      assert.ok(own.length, 'it loaded chunks with words in them')
      assert.deepEqual(own.filter(s => !/\/_nuxt\/(?:de|sl)\//.test(s)), [])
    })
  })
}
