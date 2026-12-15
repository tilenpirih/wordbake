// The films' takes, each one thing done in the demo (demo/) in a few seconds: Playwright drives it, CDP screencast frames
// go into ffmpeg at 60 fps (after Kova's scripts/demo-video/lib.mjs). A drawn cursor shows where clicks land; takes.json
// says where the cursor went, for the film's camera. Also what the films show that isn't a page, all of it real: the
// build's output, what `wordbake extract --check` says, the chunks the build wrote per language, the requests a page
// makes. Into .work/takes/ and .work/data.json.
//   node video/record.mjs [take…]    every take, or those named (the data is captured every time)
// The production demo and a dev server (on a copy of the demo, .work/demo-dev: the dev takes write to its files) both
// run on :3000, one after the other.
import { Buffer } from 'node:buffer'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const ROOT = new URL('..', import.meta.url).pathname
const WORK = new URL('./.work/', import.meta.url).pathname
const OUT = `${WORK}takes/`
const DEV = `${WORK}demo-dev/`
const PORT = 3000
const BASE = `http://localhost:${PORT}`
const FPS = 60
// The demo's column is 44rem: 800 CSS px holds it with a margin, at the films' window shape (1.92:1). Device scale 3:
// recorded at 2400 × 1248, so a camera pushed in on it stays sharp at 1080p.
const VIEWPORT = { width: 800, height: 416 }
const DPR = 3
const [W, H] = [VIEWPORT.width * DPR, VIEWPORT.height * DPR]
const sleep = ms => new Promise(r => setTimeout(r, ms))
const only = process.argv.slice(2)
mkdirSync(OUT, { recursive: true })

// ─── servers ───

const bin = name => join(ROOT, 'node_modules/.bin', name)
const env = { ...process.env, NUXT_TELEMETRY_DISABLED: '1' }
let server = null
async function serve(cmd, args, cwd) {
  if (await fetch(BASE).then(() => true, () => false))
    throw new Error(`something already answers on ${BASE}`)
  server = spawn(cmd, args, { cwd, env: { ...env, PORT: String(PORT), HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let log = ''
  server.stdout.on('data', d => log += d)
  server.stderr.on('data', d => log += d)
  for (let i = 0; i < 300; i++) {
    if (await fetch(`http://127.0.0.1:${PORT}/`).then(r => r.ok, () => false))
      return
    await sleep(200)
  }
  throw new Error(`the server didn't start:\n${log}`)
}
async function stop() {
  if (!server)
    return
  process.kill(-server.pid)
  await new Promise(r => server.once('exit', r))
  server = null
}
process.on('exit', () => server && process.kill(-server.pid))

// ─── the browser ───

async function launch() {
  const pw = `${homedir()}/.cache/ms-playwright/`
  const own = chromium.executablePath()
  const newest = readdirSync(pw).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1)
  return chromium.launch({
    executablePath: existsSync(own) ? undefined : `${pw}${newest}/chrome-linux64/chrome`,
    args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=gl', `--force-device-scale-factor=${DPR}`, `--window-size=${VIEWPORT.width},${VIEWPORT.height}`, `--host-resolver-rules=MAP localhost 127.0.0.1`],
  })
}

/** Sizes the page's window so its viewport is exactly VIEWPORT (the window's own bars take some of --window-size). */
async function fitWindow(page) {
  const cdp = await page.context().newCDPSession(page)
  const { windowId, bounds } = await cdp.send('Browser.getWindowForTarget')
  const [w, h] = await page.evaluate(() => [innerWidth, innerHeight])
  if (w !== VIEWPORT.width || h !== VIEWPORT.height)
    await cdp.send('Browser.setWindowBounds', { windowId, bounds: { width: bounds.width + VIEWPORT.width - w, height: bounds.height + VIEWPORT.height - h } })
  await cdp.detach()
  const want = `${VIEWPORT.width}x${VIEWPORT.height}@${DPR}`
  let size
  for (let i = 0; i < 40 && size !== want; i++) {
    size = await page.evaluate(() => `${innerWidth}x${innerHeight}@${devicePixelRatio}`)
    if (size !== want)
      await sleep(50)
  }
  if (size !== want)
    throw new Error(`the page is ${size}, not ${want}`)
}

/** In the page: a drawn cursor (where it was before a reload, from sessionStorage) and a ring where it clicks. */
function overlay(show) {
  if (window.top !== window)
    return
  function install() {
    if (document.getElementById('__demo'))
      return
    const style = document.createElement('style')
    style.textContent = `
      #__demo { position: fixed; inset: 0; pointer-events: none; z-index: 2147483647; }
      #__demo .cursor { position: absolute; left: 0; top: 0; width: 22px; height: 22px; will-change: transform; filter: drop-shadow(0 1px 2px rgba(0,0,0,.35)); }
      #__demo .ripple { position: absolute; width: 30px; height: 30px; margin: -15px 0 0 -15px; border-radius: 50%;
        background: rgba(255, 170, 60, .45); border: 2px solid rgba(240, 130, 20, .95); animation: __ripple .5s ease-out forwards; }
      @keyframes __ripple { from { transform: scale(.3); opacity: 1 } to { transform: scale(1.5); opacity: 0 } }`
    const root = document.createElement('div')
    root.id = '__demo'
    root.innerHTML = show ? '<svg class="cursor" viewBox="0 0 24 24"><path d="M4 2.5v17.2l4.3-4.1 2.9 6.6 3-1.3-2.9-6.5h6z" fill="#fff" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg>' : ''
    document.body.append(style, root)
    const cursor = root.firstChild
    const move = (x, y) => cursor && (cursor.style.transform = `translate(${x - 4}px, ${y - 2.5}px)`)
    const [x, y] = (sessionStorage.getItem('__xy') ?? '600,300').split(',').map(Number)
    move(x, y)
    addEventListener('mousemove', (e) => {
      move(e.clientX, e.clientY)
      sessionStorage.setItem('__xy', `${e.clientX},${e.clientY}`)
    }, true)
    window.__ripple = (x, y) => {
      const ripple = document.createElement('div')
      ripple.className = 'ripple'
      ripple.style.left = `${x}px`
      ripple.style.top = `${y}px`
      root.insertBefore(ripple, cursor)
      setTimeout(() => ripple.remove(), 600)
    }
    addEventListener('mousedown', e => window.__ripple(e.clientX, e.clientY), true)
  }
  if (document.body)
    install()
  else
    document.addEventListener('DOMContentLoaded', install)
}

/** CDP screencast frames into ffmpeg, each repeated until the next arrives: a steady 60 fps. */
async function startRecording(page, file) {
  const cdp = await page.context().newCDPSession(page)
  // 4:4:4: full colour detail (blue links on white lose their edges at 4:2:0). out_range: JPEG frames are full range.
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', 'pipe:0', '-vf', `scale=${W}:${H}:flags=lanczos:out_range=tv,setsar=1`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '8', '-pix_fmt', 'yuv444p', '-r', String(FPS), file], { stdio: ['pipe', 'inherit', 'inherit'] })
  let last = null
  let t0 = null
  let written = 0
  let pausedAt = null
  let firstFrame
  const started = new Promise(resolve => firstFrame = resolve)
  const write = (upTo) => {
    for (; written < upTo; written++)
      ff.stdin.write(last)
  }
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
    const t = metadata.timestamp ?? Date.now() / 1000
    t0 ??= t
    firstFrame()
    if (last && pausedAt == null)
      write(Math.round((t - t0) * FPS))
    last = Buffer.from(data, 'base64')
  })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 100, maxWidth: W, maxHeight: H, everyNthFrame: 1 })
  await Promise.race([started, sleep(2000)])
  return {
    /** Seconds into this clip. */
    now: () => t0 == null ? 0 : (pausedAt ?? Date.now() / 1000) - t0,
    pause() {
      pausedAt = Date.now() / 1000
      if (last)
        write(Math.round((pausedAt - t0) * FPS))
    },
    /** The time paused doesn't count: the clip jumps from the pause to now. */
    resume() {
      t0 += Date.now() / 1000 - pausedAt
      pausedAt = null
    },
    async stop() {
      await cdp.send('Page.stopScreencast').catch(() => {})
      if (last)
        write(Math.round((Date.now() / 1000 - t0) * FPS) + 1)
      ff.stdin.end()
      await new Promise(r => ff.on('close', r))
      await cdp.detach().catch(() => {})
      return written / FPS
    },
  }
}

// ─── a take ───

const takes = existsSync(`${OUT}takes.json`) ? JSON.parse(readFileSync(`${OUT}takes.json`, 'utf8')) : {}

/**
 * One take: a fresh context (cookies given), page `start` loaded and `setup` done before the recording starts, then
 * recorded until `run` returns. `cursor: false` draws none (the take's action happens outside the page).
 */
async function take(browser, name, { start, cookies = [], cursor = true, setup }, run) {
  if (only.length && !only.includes(name))
    return
  const ctx = await browser.newContext({ viewport: null, locale: 'en-US', timezoneId: 'Europe/Ljubljana', colorScheme: 'light' })
  await ctx.addCookies(cookies.map(([cname, value]) => ({ name: cname, value, url: BASE })))
  await ctx.addInitScript(overlay, cursor)
  const page = await ctx.newPage()
  await fitWindow(page)
  page.setDefaultTimeout(20_000)
  const h = helpers(page)
  await h.go(start)
  if (setup)
    await setup(page, h)
  const file = `${OUT}${name}.mp4`
  h.rec = await startRecording(page, file)
  page.on('framenavigated', (f) => {
    if (f === page.mainFrame())
      h.urls.push([+h.rec.now().toFixed(3), new URL(f.url()).pathname])
  })
  h.urls.push([0, new URL(page.url()).pathname])
  try {
    await run(page, h)
  }
  catch (error) {
    await page.screenshot({ path: `${OUT}fail-${name}.png` }).catch(() => {})
    throw error
  }
  finally {
    await sleep(300)
    const duration = await h.rec.stop()
    takes[name] = { file, duration, viewport: VIEWPORT, clicks: h.clicks, cursor: h.cursor, keys: h.keys, urls: h.urls, marks: h.marks }
    writeFileSync(`${OUT}takes.json`, JSON.stringify(takes, null, 1))
    console.log(`  ${name}: ${duration.toFixed(1)} s`)
    await ctx.close()
  }
}

function helpers(page) {
  let mouse = { x: 600, y: 300 }
  const h = {
    rec: null,
    clicks: [],
    keys: [],
    urls: [],
    // Named moments of the take (s): what the film times its lines and panels to.
    marks: {},
    // Where the cursor went: [s, x, y] at every step, for the film's camera.
    cursor: [],
    now: () => +(h.rec?.now() ?? 0).toFixed(3),
    mark: name => h.marks[name] = h.now(),
    pause: (ms = 800) => sleep(ms),
    async hydrated() {
      await page.waitForFunction(() => globalThis.useNuxtApp && !globalThis.useNuxtApp().isHydrating, null, { polling: 'raf', timeout: 30_000 })
    },
    async go(path) {
      await page.goto(BASE + path, { waitUntil: 'load' })
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
      await h.hydrated()
      await sleep(200)
    },
    /** Moves the cursor like a hand would: eased, a few hundred ms. */
    async glide(x, y, { slow = 1 } = {}) {
      const dist = Math.hypot(x - mouse.x, y - mouse.y)
      const steps = Math.max(8, Math.min(30 * slow, Math.round(dist / (14 / slow))))
      for (let i = 1; i <= steps; i++) {
        const k = i / steps
        const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
        const [px, py] = [mouse.x + (x - mouse.x) * e, mouse.y + (y - mouse.y) * e]
        await page.mouse.move(px, py)
        h.cursor.push([h.now(), Math.round(px), Math.round(py)])
        await sleep(12)
      }
      mouse = { x, y }
    },
    /** Points to look at from now (the camera follows the cursor otherwise). */
    async look(locator, dy = 0) {
      const b = await locator.boundingBox()
      h.cursor.push([h.now(), Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2 + dy)])
    },
    async scrollTo(locator, block = 'center') {
      await locator.evaluate((el, block) => el.scrollIntoView({ block, behavior: 'smooth' }), block)
      await sleep(700)
    },
    async click(locator, { pause = 250 } = {}) {
      const box = await locator.boundingBox()
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
      await h.glide(x, y)
      h.clicks.push({ t: h.now(), x: Math.round(x), y: Math.round(y) })
      await sleep(110)
      await locator.click()
      await sleep(pause)
    },
    /** A <select>: its popup is a window of its own, not in the screencast, so the choice is made without it. */
    async choose(locator, value) {
      const box = await locator.boundingBox()
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
      await h.glide(x, y)
      h.clicks.push({ t: h.now(), x: Math.round(x), y: Math.round(y) })
      await page.evaluate(([x, y]) => window.__ripple?.(x, y), [x, y])
      await sleep(350)
      await locator.selectOption(value)
    },
    async type(locator, text, { delay = 110 } = {}) {
      await h.click(locator, { pause: 150 })
      await page.keyboard.press('Control+A')
      h.keys.push({ t: h.now(), d: text.length * delay / 1000 })
      await page.keyboard.type(text, { delay })
    },
  }
  return h
}

// ─── the data the films show ───

const data = existsSync(`${WORK}data.json`) ? JSON.parse(readFileSync(`${WORK}data.json`, 'utf8')) : {}
const save = () => writeFileSync(`${WORK}data.json`, JSON.stringify(data, null, 1))
// eslint-disable-next-line no-control-regex
const plain = s => s.replace(/\x1B\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '')

function build() {
  spawnSync('pnpm', ['stub'], { cwd: ROOT, env, stdio: 'ignore' })
  const done = spawnSync(bin('nuxi'), ['build', 'demo'], { cwd: ROOT, env: { ...env, FORCE_COLOR: '0' }, encoding: 'utf8' })
  if (done.status)
    throw new Error(`the demo's build failed:\n${done.stdout}${done.stderr}`)
  data.build = plain(done.stdout + done.stderr).split('\n').filter(l => l.trim())

  // What the build made of one line of index.vue: the server's id for it, and each language's copy of its chunk.
  const source = readFileSync(`${ROOT}demo/app/pages/index.vue`, 'utf8')
  const serverDir = `${ROOT}demo/.output/server/chunks/build/`
  const page = readdirSync(serverDir).find(f => f.startsWith('pages-') && readFileSync(serverDir + f, 'utf8').includes('"Hello, {name}!"'))
  const id = readFileSync(serverDir + page, 'utf8').match(/__t\)\("(__WB_[0-9a-f]+__)", \{ name:/)[1]
  const pub = `${ROOT}demo/.output/public/_nuxt/`
  const chunk = readdirSync(pub).find(f => f.endsWith('.js') && readFileSync(pub + f, 'utf8').includes('"Hello, {name}!"'))
  const copies = Object.fromEntries(['', 'de/', 'sl/'].map((dir) => {
    const js = readFileSync(`${pub}${dir}${chunk}`, 'utf8')
    const at = js.indexOf('n(`h1`')
    return [dir.replace('/', '') || 'en', { file: `/_nuxt/${dir}${chunk}`, bytes: js.length, snippet: js.slice(at, js.indexOf(',1)', at) + 3) }]
  }))
  const shared = readdirSync(pub).filter(f => f.endsWith('.js'))
  data.bake = {
    source: source.split('\n').findIndex(l => l.includes('Hello, {name}!')) + 1,
    sourceLine: source.split('\n').find(l => l.includes('Hello, {name}!')).trim(),
    id,
    copies,
    chunks: { all: shared.length, perLanguage: readdirSync(`${pub}sl/`).length, sharedBytes: Math.max(...shared.map(f => readFileSync(pub + f).length)) },
  }
  save()
}

/** Every request a page makes, fresh, in the language of a cookie: path, kind, bytes, when (ms). */
async function requests(browser, path, locale) {
  const ctx = await browser.newContext({ locale: 'en-US' })
  if (locale)
    await ctx.addCookies([{ name: 'i18n_redirected', value: locale, url: BASE }])
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  const seen = new Map()
  let t0
  cdp.on('Network.requestWillBeSent', (e) => {
    t0 ??= e.timestamp
    seen.set(e.requestId, { path: new URL(e.request.url).pathname, type: e.type, start: Math.round((e.timestamp - t0) * 1000) })
  })
  cdp.on('Network.loadingFinished', (e) => {
    const r = seen.get(e.requestId)
    if (r)
      Object.assign(r, { bytes: e.encodedDataLength, end: Math.round((e.timestamp - t0) * 1000) })
  })
  await page.goto(BASE + path)
  await page.waitForLoadState('networkidle')
  const out = [...seen.values()].filter(r => !r.path.startsWith('/__'))
  await ctx.close()
  return out
}

function devCopy() {
  rmSync(DEV, { recursive: true, force: true })
  mkdirSync(`${DEV}node_modules/@pinia`, { recursive: true })
  spawnSync('sh', ['-c', `tar -C "${ROOT}demo" --exclude='./.nuxt*' --exclude='./.output*' --exclude=./node_modules --exclude=./dist -cf - . | tar -C "${DEV}" -xf -`])
  for (const m of ['nuxt', 'vue', 'pinia', 'wordbake', '@pinia/nuxt'])
    symlinkSync(realpathSync(`${ROOT}demo/node_modules/${m}`), `${DEV}node_modules/${m}`)
}

/** A file's text with `line` put after the first line that has `after` in it. */
function insertAfter(file, after, line) {
  const lines = readFileSync(file, 'utf8').split('\n')
  lines.splice(lines.findIndex(l => l.includes(after)) + 1, 0, line)
  writeFileSync(file, lines.join('\n'))
}
async function until(test, ms = 10_000) {
  for (let i = 0; i < ms / 50; i++) {
    if (await test())
      return true
    await sleep(50)
  }
  throw new Error(`waited ${ms} ms for ${test}`)
}

// ─── the takes ───

const browser = await launch()
const sl = [['i18n_redirected', 'sl']]
const de = [['i18n_redirected', 'de']]
const select = page => page.locator('header select')
try {
  console.log('the production demo')
  build()
  await serve(process.execPath, ['demo/.output/server/index.mjs'], ROOT)
  data.requests = { en: await requests(browser, '/'), sl: await requests(browser, '/sl', 'sl'), de: await requests(browser, '/de', 'de') }
  // What the server sends a Slovenian page: its <html lang> and the importmap that points it at its scripts.
  const sent = await (await fetch(`${BASE}/sl`, { headers: { cookie: 'i18n_redirected=sl' } })).text()
  data.html = { html: sent.match(/<html[^>]*>/)[0], importmap: sent.match(/<script type="importmap">[^<]*<\/script>/)[0] }
  save()

  // English, then Slovenian, then German: the whole page in each.
  await take(browser, 'switch', { start: '/' }, async (page, h) => {
    await h.pause(900)
    await h.choose(select(page), 'sl')
    await page.waitForURL(/\/sl$/)
    await h.hydrated()
    h.mark('sl')
    await h.pause(2000)
    await h.choose(select(page), 'de')
    await page.waitForURL(/\/de$/)
    await h.hydrated()
    h.mark('de')
    await h.pause(2000)
  })

  // Slovenian has four plural forms: one, two, a few, many. An apple at a time, through them all.
  await take(browser, 'plurals', { start: '/sl', cookies: sl, setup: async (page, h) => {
    await page.locator('.card').first().evaluate(e => e.scrollIntoView({ block: 'center' }))
    await h.pause(300)
  } }, async (page, h) => {
    await h.pause(800)
    for (let i = 0; i < 4; i++) {
      await h.click(page.getByRole('button', { name: 'Dodaj jabolko' }), { pause: 80 })
      h.mark(`apples${i + 2}`)
      await h.pause(i === 3 ? 1600 : 1000)
    }
  })

  // A name typed in German.
  await take(browser, 'name', { start: '/de', cookies: de }, async (page, h) => {
    await h.pause(700)
    await h.type(page.locator('main input'), 'Nuxt')
    h.mark('typed')
    await h.pause(1600)
  })

  // The Slovenian page from top to bottom: a sentence with a link in it, numbers and dates, the server's words, and
  // where its scripts came from.
  await take(browser, 'tour-sl', { start: '/sl', cookies: sl, cursor: false }, async (page, h) => {
    await h.pause(1000)
    for (const [sel, mark] of [['.card:nth-of-type(3)', 'link'], ['.card:nth-of-type(4)', 'numbers'], ['footer', 'footer']]) {
      await page.locator(sel).first().evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'smooth' }))
      await h.pause(600)
      h.mark(mark)
      await h.pause(1600)
    }
  })

  // The link in the sentence: the next page, in Slovenian, without a reload.
  await take(browser, 'link', { start: '/sl', cookies: sl, setup: async (page) => {
    await page.locator('.card').nth(2).evaluate(e => e.scrollIntoView({ block: 'center' }))
    await sleep(300)
  } }, async (page, h) => {
    await h.pause(700)
    await h.click(page.getByRole('link', { name: 'kako deluje' }).last(), { pause: 0 })
    await page.waitForURL(/how-it-works/)
    h.mark('there')
    await h.pause(2200)
  })
  await stop()

  // ─── in dev ───

  console.log('the dev server')
  devCopy()
  await serve(bin('nuxi'), ['dev', '--port', String(PORT), '--host', '127.0.0.1'], DEV)
  const LINE = '    <p>{{ t(\'Fresh from the oven.\') }}</p>'
  const SL = 'Sveže iz pečice.'
  data.dev = { ...data.dev, file: 'app/pages/index.vue', after: '<p>{{ greeting }}</p>', line: LINE.trim(), source: readFileSync(`${DEV}app/pages/index.vue`, 'utf8') }

  // A new t() in index.vue, saved: on the page at once, and in every catalog.
  await take(browser, 'dev-add', { start: '/', cursor: false }, async (page, h) => {
    // Time before the save for the film to type the line.
    await h.pause(2600)
    h.mark('saved')
    insertAfter(`${DEV}app/pages/index.vue`, data.dev.after, LINE)
    await page.getByText('Fresh from the oven.').waitFor()
    h.mark('shown')
    await until(() => readFileSync(`${DEV}i18n/locales/sl.json`, 'utf8').includes('Fresh from the oven.'))
    h.mark('catalogs')
    await h.pause(1800)
  })
  if (!only.length || only.includes('dev-add')) {
    data.dev.catalogs = Object.fromEntries(['en', 'sl', 'de'].map(c => [c, readFileSync(`${DEV}i18n/locales/${c}.json`, 'utf8')]))
    save()
  }

  // Its Slovenian, written into sl.json: the Slovenian page has it on its next load.
  if (!only.length || only.includes('dev-translate')) {
    if (!readFileSync(`${DEV}app/pages/index.vue`, 'utf8').includes('Fresh from the oven'))
      insertAfter(`${DEV}app/pages/index.vue`, data.dev.after, LINE)
    const extract = () => spawnSync(`${ROOT}demo/node_modules/.bin/wordbake`, ['extract', '--check'], { cwd: DEV, env: { ...env, FORCE_COLOR: '0' }, encoding: 'utf8' })
    const before = extract()
    data.dev.check = { status: before.status, out: plain(before.stdout + before.stderr) }
    await take(browser, 'dev-translate', { start: '/sl', cookies: sl, cursor: false }, async (page, h) => {
      await h.pause(2600)
      h.mark('saved')
      const file = `${DEV}i18n/locales/sl.json`
      writeFileSync(file, readFileSync(file, 'utf8').replace('"TODO_TRANSLATION: Fresh from the oven."', JSON.stringify(SL)))
      // Vite reloads the page for a changed catalog; if it hasn't in two seconds, a reload does.
      await page.getByText(SL).waitFor({ timeout: 2500 }).catch(async () => {
        h.mark('reload')
        await page.reload()
        await page.getByText(SL).waitFor()
      })
      h.mark('shown')
      await h.pause(1800)
    })
    data.dev.translated = readFileSync(`${DEV}i18n/locales/sl.json`, 'utf8')
    const de = `${DEV}i18n/locales/de.json`
    writeFileSync(de, readFileSync(de, 'utf8').replace('"TODO_TRANSLATION: Fresh from the oven."', JSON.stringify('Frisch aus dem Ofen.')))
    const after = extract()
    data.dev.checkAfter = { status: after.status, out: plain(after.stdout + after.stderr) }
    save()
  }
  await stop()
}
finally {
  await browser.close()
  await stop()
}
