// The films' waterfall: what the benchmark's page (bench/README.md) requests, and when, with @nuxtjs/i18n and with
// wordbake. The same app as BENCHMARKS.md's (24 languages, page / in the last of them), the same 4G-like connection,
// each load in a new context; of RUNS loads the one with the median hydration. Into .work/waterfall.json.
//   node video/measure.mjs
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { generate } from '../bench/generate.mjs'

const RUNS = Number(process.env.RUNS ?? 7)
const PORT = 4300
const apps = new URL('../bench/apps/', import.meta.url).pathname
const sleep = ms => new Promise(r => setTimeout(r, ms))

const { codes, keys } = generate(24)
const locale = codes.at(-1)
const pw = `${homedir()}/.cache/ms-playwright/`
const newest = readdirSync(pw).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1)
const browser = await chromium.launch({ executablePath: existsSync(chromium.executablePath()) ? undefined : `${pw}${newest}/chrome-linux64/chrome` })

async function load() {
  const ctx = await browser.newContext()
  await ctx.addCookies([{ name: 'locale', value: locale, url: `http://127.0.0.1:${PORT}` }])
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 70, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 })
  const seen = new Map()
  let t0
  cdp.on('Network.requestWillBeSent', (e) => {
    t0 ??= e.timestamp
    seen.set(e.requestId, { path: new URL(e.request.url).pathname, type: e.type, start: (e.timestamp - t0) * 1000 })
  })
  cdp.on('Network.loadingFinished', (e) => {
    const r = seen.get(e.requestId)
    if (r)
      Object.assign(r, { bytes: e.encodedDataLength, end: (e.timestamp - t0) * 1000 })
  })
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'commit' })
  await page.waitForFunction(() => globalThis.useNuxtApp && !globalThis.useNuxtApp().isHydrating, null, { polling: 'raf', timeout: 60_000 })
  // From the navigation's start, as the benchmark counts it; the requests are from the document's request, ~the same.
  const hydrated = await page.evaluate(() => performance.now())
  await page.waitForLoadState('networkidle')
  await ctx.close()
  const requests = [...seen.values()].filter(r => r.end != null).map(r => ({ ...r, start: Math.round(r.start), end: Math.round(r.end) }))
  return { hydrated: Math.round(hydrated), requests }
}

const out = { date: new Date().toISOString().slice(0, 10), locale, languages: codes.length, keys, runs: RUNS, apps: {} }
for (const app of ['nuxt-i18n', 'wordbake']) {
  const built = spawnSync('pnpm', ['exec', 'nuxi', 'build'], { cwd: join(apps, app), encoding: 'utf8' })
  if (built.status)
    throw new Error(`${app}: build failed\n${built.stdout}${built.stderr}`)
  const server = spawn(process.execPath, ['.output/server/index.mjs'], { cwd: join(apps, app), env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' }, stdio: 'ignore' })
  for (let i = 0; i < 100 && !(await fetch(`http://127.0.0.1:${PORT}/`).then(r => r.ok, () => false)); i++)
    await sleep(100)
  try {
    await load()
    const loads = []
    for (let i = 0; i < RUNS; i++)
      loads.push(await load())
    loads.sort((a, b) => a.hydrated - b.hydrated)
    out.apps[app] = { ...loads[RUNS >> 1], all: loads.map(l => l.hydrated) }
    console.log(app, out.apps[app].all.join(' '), 'ms;', out.apps[app].requests.length, 'requests')
  }
  finally {
    server.kill()
    await new Promise(r => server.once('exit', r))
  }
}
await browser.close()
writeFileSync(new URL('./.work/waterfall.json', import.meta.url), `${JSON.stringify(out, null, 1)}\n`)
