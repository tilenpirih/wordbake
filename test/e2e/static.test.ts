// The demo written ahead of time (nuxi generate), as an SSR site (twice: / a page, and / only a redirect) and as an SPA, served from plain files as a static
// host serves them (unknown paths get 200.html), and opened in Chromium: nothing on the server picks a language, the
// pages' own script does. Needs Chromium (playwright's, /usr/bin/chromium, or CHROMIUM=…); skipped without it.
import type { Browser } from 'playwright-core'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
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

/** Generates the demo (`env`) and serves its files as a static host would while the tests run. */
function generate(env: string, port: number) {
  const dir = join(demo, `.output-${env}/public`)
  const server = createServer(async (req, res) => {
    const file = async (p: string): Promise<string | null> => stat(p).then(s => s.isDirectory() ? file(join(p, 'index.html')) : p, () => null)
    const found = await file(join(dir, decodeURIComponent(new URL(req.url!, 'http://x').pathname))) ?? await file(join(dir, '200.html'))
    res.setHeader('content-type', (found && TYPES[extname(found)]) ?? 'application/octet-stream')
    res.end(found ? await readFile(found) : '')
  })
  before(() => {
    execFileSync('pnpm', ['exec', 'nuxi', 'generate', '--envName', env], { cwd: demo, stdio: 'pipe' })
    server.listen(port)
  }, { timeout: 180_000 })
  after(() => server.close())
  return `http://127.0.0.1:${port}`
}

/** Opens `path` as a browser that prefers `language`: where it ends up, the heading, its errors. */
async function visit(base: string, path: string, language: string) {
  const context = await browser!.newContext({ locale: language })
  const page = await context.newPage()
  const errors: string[] = []
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(base + path, { waitUntil: 'networkidle' })
  return { page, errors, at: () => new URL(page.url()).pathname, h1: () => page.textContent('h1') }
}

const KINDS = { static: 'every page prerendered', prefix: 'every page prerendered, all prefixed', spa: 'an SPA\'s shell' }

for (const [env, port] of [['static', 3989], ['prefix', 3991], ['spa', 3990]] as const) {
  describe(`generated: ${KINDS[env]}`, () => {
    const base = generate(env, port)

    it('sends a visitor at / to their language, in the browser', { skip: !executable && 'no Chromium' }, async () => {
      assert.ok(existsSync(join(demo, `.output-${env}/public/index.html`)), 'a page at /, not the host\'s fallback')
      const v = await visit(base, '/', 'sl-SI')
      assert.equal(v.at(), '/sl')
      assert.equal(await v.h1(), 'Živjo, Ana!')
      assert.deepEqual(v.errors, [])
    })

    it('opens any language\'s page directly, navigates within it, and switches to another', { skip: !executable && 'no Chromium' }, async () => {
      const v = await visit(base, '/de', 'en-US')
      assert.equal(await v.h1(), 'Hallo, Ana!')
      await v.page.click('nav a:nth-child(2)')
      await v.page.waitForURL('**/de/how-it-works')
      assert.equal(await v.h1(), 'So funktioniert es')
      await v.page.selectOption('select', 'sl')
      await v.page.waitForURL('**/sl/how-it-works')
      await v.page.waitForLoadState('networkidle')
      assert.equal(await v.h1(), 'Kako deluje')
      assert.deepEqual(v.errors, [])
    })
  })
}
