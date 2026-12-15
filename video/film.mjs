// The films, after Kova's scripts/demo-video/trailer.mjs: an HTML composition (GSAP on one paused timeline) that
// HyperFrames renders frame by frame. This file is what every cut shares: the music edited by bars, the takes
// record.mjs recorded, the panels drawn from real data (data.json, waterfall.json, BENCHMARKS.md's numbers), the
// composition and its render. A cut (cuts/*.mjs) is the film itself, beat by beat.
//   node video/film.mjs                    → .work/out/wordbake-trailer.mp4 (1080p; RES=4k or 720p adds -4k or -720p to the name; 60 fps)
//   CUT=explainer node video/film.mjs      → another cut
//   node video/film.mjs snapshot --at 17   → any other hyperframes command, on the same project
//   node video/film.mjs check              → contrast, layout and reading time, as each line is fully in
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { CLI, hyperframes, installCli, prepareVoice, RES, speak, track, WORK } from './sound.mjs'

installCli()
const CUT = process.env.CUT ?? 'trailer'
const OUT = `${WORK}out/`
const HF = `${WORK}film-${CUT}/`
const VIDEO = `${OUT}wordbake-${CUT}${RES === '1080p' ? '' : `-${RES}`}.mp4`
const SFX = `${CLI}node_modules/hyperframes/dist/skills/media-use/audio/assets/sfx/`
const sfxLength = JSON.parse(readFileSync(`${SFX}manifest.json`, 'utf8'))
mkdirSync(OUT, { recursive: true })

const takes = JSON.parse(readFileSync(`${WORK}takes/takes.json`, 'utf8'))
const data = JSON.parse(readFileSync(`${WORK}data.json`, 'utf8'))
const waterfall = JSON.parse(readFileSync(`${WORK}waterfall.json`, 'utf8'))

// ─── what the film is made of ───

const html = []
const js = []
const css = []
const sfx = []
const voice = []
const files = new Set()
let n = 0
const id = p => `${p}${n++}`
const readAt = [] // when each line of text is fully in, for check
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const words = s => s.split(' ').map(w => `<span class="w">${esc(w)}</span>`).join(' ')

// The cut's clock: beats of its music (tempo() sets them); a cut without a beat counts in seconds (60 BPM).
let BEAT = 1
const T = q => +(q * BEAT).toFixed(3)
const fx = (name, q, volume = 0.3, from = 0) => sfx.push({ name, at: T(q), volume, from })
/** Shown from beat a to b, hidden before and after. */
const on = (sel, a, b) => js.push(`on('${sel}', ${T(a)}, ${T(b)})`)
const rise = (sel, q, { y = 50, x = 0, d = 0.55, delay = 0 } = {}) => js.push(`tl.fromTo('${sel}', { opacity: 0, x: ${x}, y: ${y} }, { opacity: 1, x: 0, y: 0, duration: ${d}, ease: 'expo.out' }, ${(T(q) + delay).toFixed(3)})`)

/** A layer shown from beat a to b. */
function layer(a, b, inner, cls = '') {
  const lid = id('y')
  html.push(`<div id="${lid}" class="layer ${cls}">${inner}</div>`)
  on(`#${lid}`, a, b)
  return lid
}
const place = (x, y, inner, extra = '') => `<div class="at" style="left:${x}px;top:${y}px;${extra}">${inner}</div>`

// ─── the takes ───

/** A framing of a take's page (its viewport, CSS px) in a box w × h: [x, y] at the box's centre, zoom 1 = just covering it. */
function frame(take, [x, y, zoom = 1], w, h) {
  const { width: pw, height: ph } = take.viewport
  const s = Math.max(w / pw, h / ph) * zoom
  return { x: +Math.min(0, Math.max(w - pw * s, w / 2 - x * s)).toFixed(1), y: +Math.min(0, Math.max(h - ph * s, h / 2 - y * s)).toFixed(1), scale: +s.toFixed(4) }
}

/**
 * A take from beat a to b in a box w × h. By default the whole page, held still (zoom [1, 1]: the box has the page's
 * proportions, so there is nothing to pan). With a `zoom`, the camera on the cursor (Screen Studio's way): centred on
 * it, smoothed as a hand would steer it, in close for each click (from `lead` s before it, `hold` s after) and while typing, back out over
 * `back` s to show what the click did; never past the page's edges. `focus` [x, y]: a fixed point instead; `aim`
 * [[t, x, y]…]: points to look at, among the cursor's; `to` [x, y, zoom]: a slow move from `focus` to it instead. Each
 * click has a click's sound. Returns the box's html.
 */
function follow(a, b, { take: name, after = 0, rate = 1, zoom = [1, 1], lead = 0.55, hold = 0.35, back = 0.9, w, h, focus, to, aim = [], sound = 0.3 }) {
  const [t0, t1] = [T(a), T(b)]
  const take = takes[name]
  if (!take)
    throw new Error(`no take ${name}`)
  if (after + (t1 - t0) * rate > take.duration + 0.01)
    console.warn(`${name}: runs past its end (${(after + (t1 - t0) * rate).toFixed(2)} of ${take.duration.toFixed(2)} s)`)
  const path = [...take.cursor, ...aim].sort((p, q) => p[0] - q[0])
  if (!path.length)
    path.push([0, take.viewport.width / 2, take.viewport.height / 2])
  const at = (t) => {
    if (focus)
      return focus
    const i = path.findIndex(p => p[0] > t)
    if (i === -1)
      return path.at(-1).slice(1)
    if (i === 0)
      return path[0].slice(1)
    const [p, q] = [path[i - 1], path[i]]
    const k = (t - p[0]) / Math.max(1e-6, q[0] - p[0])
    return [p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]
  }
  const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)
  const busy = [...take.clicks.map(c => [c.t, c.t]), ...take.keys.map(k => [k.t, k.t + k.d])]
  const closeness = t => Math.max(0, ...busy.map(([s, e]) => t < s ? smooth(1 - (s - t) / lead) : t <= e + hold ? 1 : smooth(1 - (t - e - hold) / back)))
  const STEP = 1 / 30
  const keys = []
  if (to) {
    // A slow, eased move from focus to `to`: no cursor to follow.
    for (let t = 0; t <= t1 - t0 + 1e-6; t += STEP) {
      const k = smooth(t / (t1 - t0))
      keys.push(frame(take, [0, 1, 2].map(i => (focus[i] ?? 1) + ((to[i] ?? 1) - (focus[i] ?? 1)) * k), w, h))
    }
  }
  else {
    let pos = null
    for (let t = -1; t <= t1 - t0 + 1e-6; t += STEP) {
      const m = after + Math.max(t, -1) * rate
      const [tx, ty] = at(m)
      // A focus's own zoom, if it has one, holds.
      const [z0, z1] = focus?.[2] ? [focus[2], focus[2]] : zoom
      const tz = z0 + (z1 - z0) * closeness(m)
      pos = pos ? pos.map((v, i) => v + ([tx, ty, tz][i] - v) * (1 - Math.exp(-STEP / (i === 2 ? 0.16 : 0.22)))) : [tx, ty, tz]
      if (t >= -1e-6)
        keys.push(frame(take, pos, w, h))
    }
  }
  files.add(take.file)
  const sid = id('s')
  const local = t => +(t0 + (t - after) / rate).toFixed(3)
  const { width: pw, height: ph } = take.viewport
  js.push(`tl.set('#${sid} .cam', ${JSON.stringify(keys[0])}, ${t0})`, `tl.to('#${sid} .cam', { keyframes: ${JSON.stringify(keys.slice(1).map(k => ({ ...k, duration: STEP })))}, ease: 'none' }, ${t0})`)
  if (sound) {
    for (const c of take.clicks.filter(c => local(c.t) >= t0 && local(c.t) < t1 - 0.05))
      sfx.push({ name: 'click', at: local(c.t) - 0.02, volume: sound, from: 0 })
  }
  return `<div id="${sid}" class="view" style="width:${w}px;height:${h}px"><div class="cam" style="width:${pw}px;height:${ph}px"><video id="${id('v')}" src="clips/${basename(take.file)}" data-start="${t0}" data-duration="${(t1 - t0).toFixed(3)}" data-media-start="${after.toFixed(3)}" data-playback-rate="${rate}" muted playsinline></video></div></div>`
}
/** Seconds into a take of its mark `name`, plus `d`. */
function mark(take, name, d = 0) {
  const t = takes[take]?.marks[name]
  if (t == null)
    throw new Error(`no mark ${name} in ${take}`)
  return t + d
}

// ─── panels ───

/** A browser window round `inner` (w × h), its address in the bar. */
const win = (inner, url, cls = '') => `<div class="win ${cls}"><div class="chrome"><i></i><i></i><i></i><span class="url">${url}</span></div>${inner}</div>`
/** The address bar's text: host dim, path bright, a language's folder in amber. */
const address = (path, host = 'localhost:3000') => `<span class="host">${host}</span>${esc(path).replace(/^\/(sl|de)(?=\/|$)/, '/<b>$1</b>')}`

/** Vue and TS for the code panels: tags, strings, t( and the rest, as spans. */
function highlight(line) {
  const parts = []
  const re = /(<\/?[\w-]+|\/?>)|('(?:\\.|[^'])*'|"(?:\\.|[^"])*")|(\b(?:\$t|t|__t)(?=\())|(\{\{|\}\})|(\/\/.*$)|(\b(?:export|default|const|import|from)\b)/g
  let last = 0
  for (const m of line.matchAll(re)) {
    parts.push(esc(line.slice(last, m.index)))
    const cls = m[1] ? 'tag' : m[2] ? 'str' : m[3] ? 'fn' : m[4] ? 'mus' : m[5] ? 'com' : 'kw'
    parts.push(`<span class="${cls}">${esc(m[0])}</span>`)
    last = m.index + m[0].length
  }
  parts.push(esc(line.slice(last)))
  return parts.join('')
}
/** An editor: a file's tab and its lines, numbered from `first`; `mark` the line numbers lit; each line's own id. */
function code(file, lines, { first = 1, lit = [], w = 1100, size = 30, cls = '', ids = [] } = {}) {
  const rows = lines.map((l, i) => `<div class="ln ${lit.includes(first + i) ? 'lit' : ''}" ${ids[i] ? `id="${ids[i]}"` : ''}><span class="no">${first + i}</span><span class="tx">${typeof l === 'string' ? highlight(l) : l.html}</span></div>`).join('')
  return `<div class="code ${cls}" style="width:${w}px;font-size:${size}px"><div class="tab"><span>${esc(file)}</span></div><div class="lines">${rows}</div></div>`
}
/** A terminal: a command and its output lines (html); each line its own id for a cut to time. */
function terminal(rows, { w = 1100, size = 28, cls = '', title = 'zsh' } = {}) {
  return `<div class="term ${cls}" style="width:${w}px;font-size:${size}px"><div class="bar"><i></i><i></i><i></i><span data-layout-ignore>${esc(title)}</span></div><div class="out">${rows.map(([rid, h]) => `<div class="row" id="${rid}">${h}</div>`).join('')}</div></div>`
}

/** Lines appearing one after another, from beat q, `gap` beats apart (typed: the command's characters in steps). */
function reveal(rows, q, gap = 0.5) {
  rows.forEach((rid, i) => js.push(`tl.fromTo('#${rid}', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.25, ease: 'power2.out' }, ${T(q + i * gap)})`))
}
/** Text typed into an element (its text drawn by clip-path in `steps`), from beat q over d s. */
function typed(sel, q, d) {
  js.push(`tl.fromTo('${sel}', { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: ${d}, ease: 'steps(${Math.max(4, Math.round(d * 22))})' }, ${T(q)})`)
}

// ─── type ───

/** Big type from beat a to b, each [beat, html] part on its beat, word by word; `cls` places it. */
function type(a, b, parts, cls = '') {
  const tid = id('t')
  html.push(`<div id="${tid}" class="type ${cls}"><div class="box">${parts.map(([, text], i) => `<div class="line p${i}">${text}</div>`).join('')}</div></div>`)
  on(`#${tid}`, a, b)
  parts.forEach(([at], i) => js.push(`words('#${tid} .p${i} .w', ${T(at) - 0.04})`))
  readAt.push(Math.min(T(parts.at(-1)[0]) + 0.6, T(b) - 0.05))
  return tid
}
/** A line under the window from beat a to b: `lead` in amber, then the rest. */
function say(a, b, lead, text, cls = '') {
  const cid = id('c')
  html.push(`<div id="${cid}" class="say ${cls}"><span>${lead ? `<span class="w accent">${esc(lead)}</span> ` : ''}${words(text)}</span></div>`)
  on(`#${cid}`, a, b)
  js.push(`words('#${cid} .w', ${T(a) + 0.06})`)
  readAt.push(Math.min(T(a) + 1, T(b) - 0.05))
  return cid
}
/** wordbake's name, letter by letter, from beat a: "word" then "bake", in amber. */
function wordmark(a, b, what, { cls = '', extra = '' } = {}) {
  const wid = id('k')
  const letters = [...'word'].map(c => `<span class="c">${c}</span>`).join('') + [...'bake'].map(c => `<span class="c b">${c}</span>`).join('')
  html.push(`<div id="${wid}" class="wordmark ${cls}"><div class="name">${letters}</div>${what ? `<div class="what">${words(what)}</div>` : ''}${extra}</div>`)
  on(`#${wid}`, a, b)
  js.push(`tl.fromTo('#${wid} .c', { opacity: 0, y: 40, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.4, ease: 'expo.out', stagger: 0.05 }, ${T(a) + 0.05})`)
  if (what)
    js.push(`words('#${wid} .what .w', ${T(a) + 0.55})`)
  return wid
}

// ─── the numbers ───

// BENCHMARKS.md (2026-12-14): the generated app, 864 keys in 24 languages, page / in the last of them (pseudo-
// Lithuanian), 4G-like, medians of 3; and the text-heavy site's article page.
const BENCH = {
  wire: { label: 'JS and catalog over the wire', src: 'BENCHMARKS.md: a generated Nuxt app, 864 keys in 24 languages, page / in the last of them, 4G-like, medians of 3', unit: 'KB', plain: 83, i18n: 209, wordbake: 102 },
  hydrated: { label: 'Hydrated', src: 'BENCHMARKS.md: a generated Nuxt app, 864 keys in 24 languages, page / in the last of them, 4G-like, medians of 3', unit: 'ms', plain: 231, i18n: 436, wordbake: 243 },
  server: { label: 'Server CPU per render', src: 'BENCHMARKS.md: a generated Nuxt app, 864 keys in 24 languages, its server rendering page / in the last of them, 600 renders', unit: 'ms', dec: 2, plain: 0.68, i18n: 1.47, wordbake: 0.73 },
  article: { label: 'A text-heavy page, over the wire', src: 'BENCHMARKS.md: a text-heavy site, 30 articles of ~650 words, 514 keys in 24 languages, an article page, 4G-like, medians of 3', unit: 'KB', plain: 67, i18n: 224, wordbake: 72 },
  disk: { label: 'Client files on disk', src: 'BENCHMARKS.md: the generated app\'s .output/public/_nuxt, 24 languages, with its .br and .gz copies', unit: 'MB', dec: 1, plain: 0.4, i18n: 0.6, wordbake: 4.6 },
}

// ─── the composition ───

const api = {
  T,
  fx,
  on,
  id,
  esc,
  words,
  rise,
  layer,
  place,
  html,
  js,
  css,
  readAt,
  takes,
  data,
  waterfall,
  BENCH,
  follow,
  mark,
  win,
  address,
  highlight,
  code,
  terminal,
  reveal,
  typed,
  type,
  say,
  wordmark,
  tempo: (bpm) => { BEAT = 60 / bpm },
  get BEAT() { return BEAT },
  /** A line of narration at beat q: its WAV laid in, and how long it lasts (s). */
  async speak(q, text, volume = 1) {
    const line = await speak(text)
    voice.push({ file: line.file, at: T(q), duration: line.duration, volume, text })
    return line.duration
  },
}
const film = await import(`./cuts/${CUT}.mjs`)
if (film.narrated)
  prepareVoice()
const { music, end } = await film.default(api)
// Up from black at the start, down to it at the end.
js.push(`tl.fromTo('#fade', { opacity: 0 }, { opacity: 1, duration: 0.7, ease: 'power1.in', immediateRender: false }, ${(end - 0.7).toFixed(3)})`)

/** The track edited by bars: [from, to] bars of the source (to null: its end), joined with a few ms of fade. */
function editMusic({ title, bpm, beat0, edit, gain = 0 }) {
  const src = track(title)
  const out = `${HF}music.wav`
  const bar = 240 / bpm
  const parts = edit.map(([a, b], i) => {
    const s = Math.max(0, beat0 + a * bar - 0.01)
    const e = b === null ? null : beat0 + (b + 1) * bar - 0.01
    return `[0:a]atrim=start=${s.toFixed(3)}${e ? `:end=${e.toFixed(3)}` : ''},asetpts=PTS-STARTPTS,afade=t=in:d=0.004${e ? `,afade=t=out:st=${(e - s - 0.006).toFixed(3)}:d=0.006` : ''}[p${i}]`
  })
  const filter = `${parts.join(';')};${edit.map((_, i) => `[p${i}]`).join('')}concat=n=${edit.length}:v=0:a=1,volume=${gain}dB[m]`
  run('ffmpeg', ['-v', 'error', '-y', '-i', src.file, '-filter_complex', filter, '-map', '[m]', '-ar', '48000', out])
  return src.credit
}

const SCRIPT = `
const tl = gsap.timeline({ paused: true })
// Shown from a to b; hidden by CSS before, so a cold seek to any frame lands right.
const on = (sel, a, b) => { tl.set(sel, { autoAlpha: 1 }, a); tl.set(sel, { autoAlpha: 0 }, b) }
const words = (sel, at) => tl.fromTo(sel, { opacity: 0, y: 8, filter: 'blur(6px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.22, ease: 'power2.out', stagger: 0.06 }, at)
// A number counting up to \`to\` in an element, from \`at\`.
const count = (sel, to, dec, unit, at) => { const el = document.querySelector(sel); const o = { v: 0 }; tl.fromTo(o, { v: 0 }, { v: to, duration: 0.7, ease: 'expo.out', onUpdate: () => { el.textContent = o.v.toFixed(dec) + unit } }, at) }
${js.join('\n')}
window.__timelines = window.__timelines || {}
window.__timelines.main = tl
`

const CSS = `
:root { --ink: #0c0b0a; --amber: #ffb547; --ember: #ff7a3d; --steel: #8b93a7; --paper: #f4efe6; }
body { margin: 0; background: var(--ink); }
#root { position: relative; width: 1920px; height: 1080px; overflow: hidden; background: var(--ink); color: #fff; font-family: Inter, sans-serif; }
#stage { position: absolute; inset: 0; }
/* One ground for the whole film: near-black, warm, lit from the top; an ember glow drifting slowly; a fine grid of dots. */
#ground { position: absolute; inset: 0; z-index: 0; overflow: hidden; background: radial-gradient(120% 90% at 50% 0%, #2a1d13 0%, #120f0d 60%, #0c0b0a 100%); }
#ground .glow { position: absolute; inset: -300px; background: radial-gradient(640px 640px at 480px 360px, rgba(255,150,60,.20), transparent), radial-gradient(700px 700px at 2050px 1350px, rgba(255,120,50,.14), transparent); }
#ground::after { content: ''; position: absolute; inset: 0; background: radial-gradient(rgba(255,255,255,.045) 1px, transparent 1.5px) 0 0 / 28px 28px, radial-gradient(rgba(255,255,255,.06) 1.5px, transparent 2.2px) 0 0 / 84px 84px; }

.layer, .type, .wordmark, .say { position: absolute; inset: 0; visibility: hidden; opacity: 0; }
.layer { z-index: 2; }
.at { position: absolute; }
.w { display: inline-block; }
.accent { color: var(--amber); }

.view { position: relative; overflow: hidden; background: #f6f7f9; }
.view .cam { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.view video { display: block; width: 100%; height: 100%; }

.win { border-radius: 16px; overflow: hidden; background: #fff; box-shadow: 0 50px 120px -30px rgba(0,0,0,.7), 0 0 0 1px rgba(255,255,255,.14); }
.chrome { height: 46px; display: flex; align-items: center; gap: 8px; padding: 0 16px; background: #eceef3; border-bottom: 1px solid #dde1e8; }
.chrome i { width: 12px; height: 12px; border-radius: 50%; }
.chrome i:nth-child(1) { background: #ff5f57; } .chrome i:nth-child(2) { background: #febc2e; } .chrome i:nth-child(3) { background: #28c840; }
.chrome .url { margin: 0 auto; min-width: 40%; padding: 5px 18px; border-radius: 8px; background: #fff; color: #1d2433; font-size: 23px; font-weight: 600; text-align: center; white-space: nowrap; }
.chrome .url .host { color: #8a92a3; font-weight: 500; }
.chrome .url .u { display: none; }
.chrome .url b { color: #d9480f; }

.say { z-index: 6; top: auto; bottom: 40px; text-align: center; }
.say > span { font-size: 46px; font-weight: 700; letter-spacing: -.01em; color: #fff; text-shadow: 0 2px 18px rgba(0,0,0,.5); }
.say .mono, .type .mono { font-family: 'JetBrains Mono', monospace; font-weight: 700; letter-spacing: -.02em; }

.type { z-index: 5; display: flex; padding: 0 140px; }
.type .box { align-self: center; }
.type .line { font-size: 104px; font-weight: 900; letter-spacing: -.045em; line-height: 1.04; text-shadow: 0 6px 40px rgba(0,0,0,.45); }
.type .line + .line { margin-top: 10px; }
.type.mid { justify-content: center; text-align: center; }
.type.top { align-items: flex-start; padding-top: 90px; }
.type.top .box { align-self: flex-start; }
.type.small .line { font-size: 72px; }
.kicker { font-size: 28px; font-weight: 700; letter-spacing: .22em; text-transform: uppercase; color: var(--amber); }

.wordmark { z-index: 6; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
.wordmark .name { font-size: 220px; font-weight: 900; letter-spacing: -.06em; line-height: 1; }
.wordmark .c { display: inline-block; }
.wordmark .c.b { color: var(--amber); }
.wordmark .what { margin-top: 26px; font-size: 46px; font-weight: 700; color: #e9dfd2; }

.code { border-radius: 16px; overflow: hidden; background: #17140f; box-shadow: 0 40px 100px -30px rgba(0,0,0,.75), 0 0 0 1px rgba(255,220,180,.12); font-family: 'JetBrains Mono', monospace; color: #e8e1d6; }
.code .tab { height: 54px; display: flex; align-items: flex-end; padding: 0 18px; background: #100e0b; }
.code .tab span { padding: 10px 22px 12px; border-radius: 10px 10px 0 0; background: #17140f; color: #f1e7d8; font-size: .66em; font-weight: 700; }
.code .lines { padding: 22px 0 26px; }
.code .ln { display: flex; align-items: baseline; line-height: 1.6; padding: 0 28px 0 0; white-space: pre; }
.code .ln.lit { background: linear-gradient(90deg, rgba(255,181,71,.16), rgba(255,181,71,.04)); box-shadow: inset 4px 0 0 var(--amber); }
.code .no { width: 2.6em; padding-right: .9em; text-align: right; color: #8a8072; flex: none; }
.code .tag { color: #8fb4ff; } .code .str { color: #b5e37a; } .code .fn { color: var(--amber); font-weight: 800; } .code .mus { color: #c3a6ff; }
.code .com { color: #7d7468; font-style: italic; } .code .kw { color: #ff9e7a; }
.code .add { color: #b5e37a; } .code .del { color: #ff8f8f; text-decoration: line-through; text-decoration-color: rgba(255,143,143,.6); }

.term { border-radius: 14px; overflow: hidden; background: #0f0e0c; box-shadow: 0 40px 100px -30px rgba(0,0,0,.75), 0 0 0 1px rgba(255,220,180,.12); font-family: 'JetBrains Mono', monospace; color: #d9d2c6; }
.term .bar { height: 42px; display: flex; align-items: center; gap: 8px; padding: 0 16px; background: #1a1814; }
.term .bar i { width: 12px; height: 12px; border-radius: 50%; background: #3a362f; }
.term .bar span { margin-left: 12px; font-size: 18px; color: #857c6e; font-family: Inter, sans-serif; font-weight: 600; }
.term .out { padding: 22px 28px 26px; line-height: 1.55; white-space: pre; }
.term .row { opacity: 0; }
.term .p { color: var(--amber); font-weight: 800; } .term .dim { color: #7f776b; } .term .ok { color: #8fe08a; } .term .hi { color: #fff; font-weight: 700; }
.term .warn { color: var(--amber); font-weight: 700; }

#flash { position: absolute; inset: 0; z-index: 9; background: #fff; opacity: 0; pointer-events: none; }
#fade { position: absolute; inset: 0; z-index: 10; background: #000; opacity: 0; pointer-events: none; }
`

const credit = music && track(music.title).credit
const audio = [
  music && `<audio id="music" class="clip" src="music.wav" data-start="0" data-duration="${end.toFixed(3)}" data-volume="${music.volume ?? 1}" data-fade-out="${music.fadeOut ?? 0.9}" data-track-index="10"></audio>`,
  ...voice.map((v, i) => `<audio id="vo${i}" class="clip" src="voice/${basename(v.file)}" data-start="${v.at.toFixed(3)}" data-duration="${v.duration.toFixed(3)}" data-volume="${v.volume}" data-track-index="${20 + i % 2}"></audio>`),
  ...sfx.map((s, i) => `<audio id="fx${i}" class="clip" src="sfx/${s.name}${s.from ? `@${s.from}` : ''}.mp3" data-start="${s.at.toFixed(3)}" data-duration="${Math.min(sfxLength[s.name].duration - s.from, end - s.at).toFixed(3)}" data-volume="${s.volume}" data-track-index="${11 + i % 4}"></audio>`),
].filter(Boolean)

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1920, height=1080">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>${CSS}${css.join('\n')}</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${end.toFixed(3)}" data-fps="60" data-width="1920" data-height="1080">
<div id="stage">
<div id="ground"><div class="glow"></div></div>
${html.join('\n')}
<div id="flash"></div>
<div id="fade"></div>
</div>
${audio.join('\n')}
</div>
<script>${SCRIPT}
tl.fromTo('#ground .glow', { x: -160, y: -50 }, { x: 160, y: 50, duration: ${end.toFixed(3)}, ease: 'none' }, 0)
</script>
</body>
</html>
`

rmSync(HF, { recursive: true, force: true })
mkdirSync(`${HF}clips`, { recursive: true })
mkdirSync(`${HF}sfx`)
mkdirSync(`${HF}voice`)
if (music)
  editMusic(music)
writeFileSync(`${HF}index.html`, page)
for (const file of files)
  linkSync(file, `${HF}clips/${basename(file)}`)
for (const v of voice) {
  if (!existsSync(`${HF}voice/${basename(v.file)}`))
    linkSync(v.file, `${HF}voice/${basename(v.file)}`)
}
for (const { name, from } of sfx) {
  const out = `${HF}sfx/${name}${from ? `@${from}` : ''}.mp3`
  if (existsSync(out))
    continue
  if (from)
    run('ffmpeg', ['-v', 'error', '-y', '-ss', String(from), '-i', `${SFX}${name}.mp3`, out])
  else
    copyFileSync(`${SFX}${name}.mp3`, out)
}
if (credit)
  writeFileSync(`${OUT}wordbake-${CUT}-credits.txt`, `${credit}\n`)
// Subtitles, the narration's own lines.
const stamp = s => new Date(s * 1000).toISOString().slice(11, 23).replace('.', ',')
if (voice.length)
  writeFileSync(`${OUT}wordbake-${CUT}.srt`, voice.map((v, i) => `${i + 1}\n${stamp(v.at)} --> ${stamp(v.at + v.duration)}\n${v.text}\n`).join('\n'))
console.log(`${HF}index.html: ${CUT}, ${end.toFixed(1)} s, ${files.size} clips, ${voice.length} lines, ${sfx.length} sounds`)
const argv = process.argv.slice(2)
if (argv[0] === 'check' && !argv.includes('--at'))
  argv.push('--at', readAt.map(t => t.toFixed(2)).join(','))
if (argv[0] !== 'none')
  hyperframes(HF, VIDEO, argv)

function run(cmd, args) {
  const { status } = spawnSync(cmd, args, { stdio: 'inherit' })
  if (status)
    process.exit(status)
}
