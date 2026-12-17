// node bench/run.mjs [content] [language counts…]   (pnpm bench; default 2 6 12 24)
//
// Builds the generated app (generate.mjs) four ways and measures each the same way:
//   plain       the English written in, no translations: the control
//   nuxt-i18n   @nuxtjs/i18n, a file per language loaded for the page's language
//   nuxt-i18n-micro   nuxt-i18n-micro, a file per page and language loaded for the page
//   wordbake    this package
//
// Per build: its time, and the client's files on disk. Per page and language, in Chromium on a 4G-like connection
// (70 ms, 9 Mbit/s), cold, the median of RUNS (3): the JS over the wire (brotli) and unpacked, the catalog requests,
// when the page had hydrated and the CPU its scripts took. The server: CPU per render (from /proc, 600 renders 8 at a
// time) and its JS heap after a full GC, after those renders.
//
// Linux only (/proc), Chromium from playwright or /usr/bin/chromium (CHROMIUM=…). Results: bench/results/.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { chromium } from 'playwright-core'
import { generate, generateContent } from './generate.mjs'

/* eslint-disable antfu/no-top-level-await -- a script, run on its own */

const COUNTS = process.argv.slice(2).map(Number).filter(Boolean)
const counts = COUNTS.length ? COUNTS : [2, 6, 12, 24]
// `content`: the text-heavy site (generate.mjs), its results in results/content/.
const CONTENT = process.argv.includes('content')
const RUNS = Number(process.env.RUNS ?? 3)
const APPS = ['plain', 'nuxt-i18n', 'nuxt-i18n-micro', 'wordbake']
const PAGES = CONTENT ? ['/', '/news/a15'] : ['/', '/p3']
// The page the server renders over and over.
const RENDERED = PAGES.at(CONTENT ? -1 : 0)
const PORT = 4300
const apps = join(import.meta.dirname, 'apps')
const median = xs => xs.toSorted((a, b) => a - b)[xs.length >> 1]
const sleep = ms => new Promise(r => setTimeout(r, ms))

function files(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory())
      out.push(...files(path))
    else out.push({ path, size: statSync(path).size })
  }
  return out
}

function build(app) {
  const start = performance.now()
  const done = spawnSync('pnpm', ['exec', 'nuxi', 'build'], { cwd: join(apps, app), encoding: 'utf8' })
  if (done.status)
    throw new Error(`${app}: build failed\n${done.stdout}\n${done.stderr}`)
  const all = files(join(apps, app, '.output/public'))
  const js = all.filter(f => f.path.endsWith('.js'))
  return {
    seconds: Math.round((performance.now() - start) / 100) / 10,
    jsFiles: js.length,
    jsBytes: js.reduce((n, f) => n + f.size, 0),
    publicBytes: all.reduce((n, f) => n + f.size, 0),
  }
}

async function start(app) {
  const server = spawn(process.execPath, [`--inspect=127.0.0.1:${PORT + 1}`, '.output/server/index.mjs'], {
    cwd: join(apps, app),
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
    stdio: 'ignore',
  })
  for (let i = 0; i < 100; i++) {
    if (await fetch(`http://127.0.0.1:${PORT}/`).then(r => r.ok, () => false))
      return server
    await sleep(100)
  }
  throw new Error(`${app}: the server didn't start`)
}

async function heap() {
  const [{ webSocketDebuggerUrl }] = await (await fetch(`http://127.0.0.1:${PORT + 1}/json/list`)).json()
  const ws = new WebSocket(webSocketDebuggerUrl)
  await new Promise(r => ws.addEventListener('open', r))
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data)
    pending.get(m.id)?.(m.result)
  })
  const send = (method, params = {}) => new Promise((r) => {
    pending.set(++id, r)
    ws.send(JSON.stringify({ id, method, params }))
  })
  for (let i = 0; i < 3; i++)
    await send('HeapProfiler.collectGarbage')
  const { usedSize } = await send('Runtime.getHeapUsage')
  ws.close()
  return usedSize
}

async function serverCost(pid, locales) {
  const cpu = () => {
    const f = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' ')
    return (Number(f[11]) + Number(f[12])) * 10
  }
  const render = async (path, locale, n) => {
    let i = 0
    const before = cpu()
    await Promise.all(Array.from({ length: 8 }, async () => {
      while (i++ < n)
        await fetch(`http://127.0.0.1:${PORT}${path}`, { headers: { cookie: `locale=${locale}` } }).then(r => r.text())
    }))
    return (cpu() - before) / n
  }
  // Warm every language up first: the JIT isn't done after the first hundred.
  for (const locale of locales)
    await render(RENDERED, locale, 400)
  const out = {}
  for (const locale of locales)
    out[locale] = Math.round(await render(RENDERED, locale, 600) * 100) / 100
  return { cpuMs: out, heapBytes: await heap() }
}

async function client(browser, locales) {
  const out = {}
  for (const locale of locales) {
    for (const path of PAGES) {
      const runs = []
      for (let r = 0; r < RUNS; r++) {
        const ctx = await browser.newContext()
        await ctx.addCookies([{ name: 'locale', value: locale, url: `http://127.0.0.1:${PORT}` }])
        const page = await ctx.newPage()
        const cdp = await ctx.newCDPSession(page)
        await cdp.send('Performance.enable')
        await cdp.send('Network.enable')
        await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 70, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 })
        const seen = { js: 0, jsWire: 0, jsCount: 0, catalogs: 0, catalogWire: 0, errors: 0, firstError: '' }
        const kind = new Map()
        cdp.on('Network.responseReceived', (e) => {
          const url = e.response.url
          const k = url.endsWith('.js') ? 'js' : (url.includes('/_i18n/') || url.includes('/_locales/') || url.includes('messages.json')) ? 'catalog' : null
          if (k) {
            kind.set(e.requestId, k)
            seen[k === 'js' ? 'jsCount' : 'catalogs']++
          }
        })
        cdp.on('Network.dataReceived', (e) => {
          if (kind.get(e.requestId) === 'js')
            seen.js += e.dataLength
        })
        cdp.on('Network.loadingFinished', (e) => {
          const k = kind.get(e.requestId)
          if (k)
            seen[`${k}Wire`] += e.encodedDataLength
        })
        page.on('console', (m) => {
          if (['error', 'warning'].includes(m.type()) && !seen.errors++)
            seen.firstError = m.text().slice(0, 200)
        })
        await page.goto(`http://127.0.0.1:${PORT}${path}`, { waitUntil: 'commit' })
        await page.waitForFunction(() => globalThis.useNuxtApp && !globalThis.useNuxtApp().isHydrating, null, { polling: 'raf', timeout: 60_000 })
        const hydrated = await page.evaluate(() => performance.now())
        await page.waitForLoadState('networkidle')
        const metrics = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]))
        runs.push({ ...seen, hydrated, script: metrics.ScriptDuration * 1000, heap: metrics.JSHeapUsedSize })
        await ctx.close()
      }
      const pick = k => median(runs.map(r => r[k]))
      out[`${locale} ${path}`] = Object.fromEntries(['jsWire', 'js', 'jsCount', 'catalogs', 'catalogWire', 'hydrated', 'script', 'heap', 'errors'].map(k => [k, Math.round(pick(k) * 10) / 10]))
      if (runs[0].firstError)
        out[`${locale} ${path}`].firstError = runs[0].firstError
    }
  }
  return out
}

const own = chromium.executablePath()
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? (existsSync(own) ? undefined : '/usr/bin/chromium') })
const results = {
  date: new Date().toISOString().slice(0, 10),
  machine: { cpu: cpus()[0]?.model, cores: cpus().length, node: process.version, chromium: browser.version() },
  runs: {},
}
const resultsDir = join(import.meta.dirname, 'results', CONTENT ? 'content' : '')
mkdirSync(resultsDir, { recursive: true })
for (const count of counts) {
  const { codes, keys } = (CONTENT ? generateContent : generate)(count)
  const locales = [codes[0], codes.at(-1)]
  for (const app of APPS) {
    if (app === 'plain' && count !== counts[0])
      continue
    console.log(`\n${count} languages, ${keys} keys: ${app}`)
    const built = build(app)
    console.log('  build', JSON.stringify(built))
    const server = await start(app)
    try {
      const pages = await client(browser, app === 'plain' ? ['en'] : locales)
      for (const [k, v] of Object.entries(pages))
        console.log(`  ${k.padEnd(8)} wire ${(v.jsWire / 1024).toFixed(1)} KB, js ${(v.js / 1024).toFixed(1)} KB (${v.jsCount}), catalogs ${v.catalogs} (${(v.catalogWire / 1024).toFixed(1)} KB), hydrated ${v.hydrated} ms, script ${v.script} ms${v.errors ? `, ${v.errors} errors: ${v.firstError}` : ''}`)
      const cost = await serverCost(server.pid, app === 'plain' ? ['en'] : locales)
      console.log('  server', JSON.stringify(cost))
      results.runs[`${count} ${app}`] = { count, app, keys, locales, build: built, pages, server: cost }
    }
    finally {
      server.kill()
      await new Promise(r => server.once('exit', r))
    }
  }
  writeFileSync(join(resultsDir, 'results.json'), `${JSON.stringify(results, null, 2)}\n`)
}
await browser.close()

// The tables in bench/results/README.md.
const kb = b => `${(b / 1024).toFixed(1)} KB`
const mb = b => `${(b / 1024 / 1024).toFixed(1)} MB`
const rows = Object.values(results.runs)
const lines = [
  `# Benchmark results`,
  ``,
  `${results.date}: ${results.machine.cpu} (${results.machine.cores} threads), Node ${results.machine.node}, Chromium ${results.machine.chromium}. Generated ${CONTENT ? 'text-heavy site' : 'app'}: ${rows[0]?.keys} keys, ${PAGES.join(' and ')} measured, the server rendering ${RENDERED} (bench/README.md). Medians of ${RUNS}.`,
  ``,
  `## A page in the browser (4G-like: 70 ms, 9 Mbit/s)`,
  ``,
  `| languages | app | page | JS over the wire (br) | JS unpacked | catalog requests | hydrated | script CPU |`,
  `|---|---|---|---|---|---|---|---|`,
  ...rows.flatMap(r => Object.entries(r.pages).map(([k, v]) => `| ${r.app === 'plain' ? '–' : r.count} | ${r.app} | ${k} | ${kb(v.jsWire + v.catalogWire)} | ${kb(v.js)} | ${v.catalogs ? `${v.catalogs} (${kb(v.catalogWire)})` : '–'} | ${v.hydrated} ms | ${v.script} ms |`)),
  ``,
  `## The server`,
  ``,
  `| languages | app | CPU per render (first / last language) | JS heap after GC | build | client files (all, with .br) | client JS |`,
  `|---|---|---|---|---|---|---|`,
  ...rows.map(r => `| ${r.app === 'plain' ? '–' : r.count} | ${r.app} | ${Object.values(r.server.cpuMs).map(ms => `${ms} ms`).join(' / ')} | ${mb(r.server.heapBytes)} | ${r.build.seconds} s | ${mb(r.build.publicBytes)} | ${mb(r.build.jsBytes)} (${r.build.jsFiles} files) |`),
  ``,
]
writeFileSync(join(resultsDir, 'README.md'), lines.join('\n'))
console.log(`\nbench/results/README.md`)
