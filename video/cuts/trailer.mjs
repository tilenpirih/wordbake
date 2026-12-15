// The trailer: about 80 s cut to Kevin MacLeod's "Voxel Revolution" (122 BPM), readable without sound: one warm dark
// ground, the product's own screens and output, a line under each shot saying what happens.
//   q0–32     the thin intro: a line of index.vue, nuxi build, and what the build makes of the line (the bake)
//   q32–40    the drop: the name
//   q40–96    the main section: the demo in three languages, Slovenian's plurals, the requests a page makes, writing a
//             new t() in dev and translating it
//   q96–112   the break's last four bars: the waterfall, @nuxtjs/i18n waiting for its catalog
//   q112–136  the second drop: BENCHMARKS.md's numbers, one a phrase: over the wire, a text-heavy page, server time
//   q136–144  coming from @nuxtjs/i18n
//   q144–     the end card, on the track's own ending
// Music: the track's bars 0–23 (intro and main), 36–47 (the break's end and the second drop), 60– (its ending).
import { parts } from './parts.mjs'

export default function trailer(api) {
  api.tempo(122.009)
  const { T, fx, js, css, html, mark, rise, layer, place, code, say, typed, wordmark, esc } = api
  const { browser, bake, build, network, plurals, catalogs, sweep, sweepFx, bars, migrate, endCard } = parts(api)
  const flash = (q, from, d) => js.push(`tl.fromTo('#flash', { opacity: ${from} }, { opacity: 0, duration: ${d}, ease: 'power2.out', immediateRender: false }, ${T(q)})`)

  // q0–8: a few lines of the demo's index.vue, its t() calls lit: on screen from the first frame (the thumbnail).
  const vue = api.data.dev.source.split('\n')
  const hook = layer(0, 16.4, place(260, 200, code('app/pages/index.vue', vue.slice(12, 19), { first: 13, lit: [14, 17], w: 1400, size: 38 })))
  js.push(`tl.fromTo('#${hook} .at', { y: 30 }, { y: 0, duration: 1.6, ease: 'power2.out' }, 0)`)
  js.push(`tl.to('#${hook} .at', { y: -130, duration: 0.8, ease: 'power3.inOut' }, ${T(7.4)})`, `tl.to('#${hook} .at', { opacity: 0, scale: 0.97, duration: 0.4, ease: 'power2.in' }, ${T(15.6)})`)
  say(0.3, 8, '', 'You write your app\'s words in t(), in English.')
  // q8–16: nuxi build, and its wordbake line.
  const term = build(8, 16.4, { x: 260, y: 600, w: 1400 })
  js.push(`tl.to('#${term} .at', { opacity: 0, y: 20, duration: 0.4, ease: 'power2.in' }, ${T(15.6)})`)
  say(8, 16, '', 'When the app is built…')
  // q16–32: the bake.
  bake(16, 32, { y: 140 })
  say(20, 32, '', 'each language gets its own scripts, its words written in.')
  fx('whoosh', 16, 0.2)

  // q32–40: the name, on the drop.
  wordmark(32, 40, 'Translations baked into your Nuxt app.')
  flash(32, 0.35, 0.5)
  fx('impact-bass-1', 32, 0.6)
  fx('sparkle', 32.2, 0.22)

  // q40–56: the demo in English, Slovenian, German: the window rises with it.
  browser(40, 56, { take: 'switch', after: 0.2, rate: 0.8, focus: [400, 208, 1] }, { land: true })
  say(40, 56, '', 'One app. Every page in its own language.')
  fx('whoosh-short', 40, 0.15)

  // q56–68: Slovenian's four plural forms, an apple at a time.
  const pl = { take: 'plurals', after: 0.9, rate: 1 }
  browser(56, 68, pl)
  plurals(56, 68, pl)
  say(56, 68, 'Plurals,', 'by each language\'s own rules.')

  // q68–76: what the Slovenian page loaded.
  const take = api.takes['tour-sl']
  const h = Math.round(1600 * take.viewport.height / take.viewport.width)
  const net = browser(68, 76, { take: 'tour-sl', after: 0, rate: 0.22, focus: [400, 208, 1] }, { inner: network('sl', 1600, h) })
  rise(`#${net.lid} .devtools`, 68.5, { y: 380, d: 0.7 })
  say(68, 76, '', 'Its own words only. No catalog, no i18n library.')

  // q76–84: a new t() in index.vue, typed and saved: on the page at once (the dev server).
  const save = 80.6
  const add = { take: 'dev-add', after: mark('dev-add', 'saved') - (T(save) - T(76)), rate: 1, focus: [300, 160, 1.35] }
  browser(76, 83.5, add)
  const newLine = '    <p>{{ t(\'Fresh from the oven.\') }}</p>'
  const ed = layer(76, 83.5, place(1060, 250, code('index.vue', [vue[14].slice(2), { html: `<span class="typing">${api.highlight(newLine.slice(2))}</span>` }, vue[15].slice(2)], { first: 15, lit: [16], w: 780, size: 28, cls: 'editor' })), 'top')
  rise(`#${ed} .at`, 76, { x: 60, y: 0 })
  typed(`#${ed} .typing`, 77.2, 1.4)
  js.push(`tl.set('#${ed} .tab span', { '--dirty': 1 }, ${T(77.2)})`, `tl.set('#${ed} .tab span', { '--dirty': 0 }, ${T(save)})`)
  fx('typing', 77.2, 0.2)
  fx('key-press', save, 0.35)
  say(76, 83.5, '', 'In dev: write t(\'…\'), save. It\'s on the page.')

  // q84–90: and in every catalog, to translate.
  catalogs(83.5, 90, { x: 160, y: 190, w: 1600 })
  say(83.5, 90, '', 'And in every catalog, marked to translate.')

  // q90–96: its Slovenian written into sl.json: the Slovenian page has it.
  const saved2 = 93.4
  const tr = { take: 'dev-translate', after: mark('dev-translate', 'saved') - (T(saved2) - T(90)), rate: 1, focus: [300, 170, 1.3] }
  browser(90, 96, tr, { x: 360, y: 250, w: 1200 })
  const line = api.data.dev.catalogs.sl.split('\n').findIndex(l => l.includes('Fresh from the oven'))
  const json = layer(90, 96, place(160, 46, code('i18n/locales/sl.json', [{ html: `  <span class="key">"Fresh from the oven."</span>: <span class="swap"><span class="old str"><span class="todo">"TODO_TRANSLATION: </span>Fresh from the oven."</span><span class="new str">"Sveže iz pečice."</span></span>,` }], { first: line + 1, lit: [line + 1], w: 1600, size: 32, cls: 'json' })), 'top')
  rise(`#${json} .at`, 90, { y: -30 })
  js.push(`tl.set('#${json} .old', { display: 'none' }, ${T(91.6)})`, `tl.set('#${json} .new', { display: 'inline' }, ${T(91.6)})`)
  typed(`#${json} .new`, 91.6, 0.8)
  fx('typing', 91.6, 0.15)
  fx('key-press', saved2, 0.3)
  say(90, 96, '', 'Translate it, and the page has it.')

  // q96–112: the break: the waterfall, a playhead over the first 460 ms; the riser into the drop.
  sweep(96, 112, 97, 109, { gapAt: 109.6 })
  for (const [app, t] of sweepFx)
    api.fx(app === 'wordbake' ? 'ping' : 'pop', t / api.BEAT, app === 'wordbake' ? 0.3 : 0.25)
  say(96, 104, '', '@nuxtjs/i18n fetches a catalog before the page can hydrate.')
  say(104, 112, '', 'A wordbake page has its words already.')
  fx('riser', 104, 0.22, 10.03 - (T(112) - T(104)))

  // q112–136: the numbers, a metric every two bars.
  bars(112, 136, [[112, 'wire'], [120, 'article'], [128, 'server']]) // hydration: the waterfall just showed it, as measured here
  fx('impact-bass-2', 112, 0.45)
  fx('whoosh-short', 120, 0.18)
  fx('whoosh-short', 128, 0.18)

  // q136–144: from @nuxtjs/i18n.
  migrate(136, 144, { x: 360, y: 130, w: 1200 })
  say(136, 144, '', 'Coming from @nuxtjs/i18n? Same options, same composables.')

  // q144–: the end card.
  endCard(144, 170)
  fx('chime', 144.2, 0.25)

  css.push(`
.code.editor .tab span::after { content: ' ●'; color: var(--amber); opacity: var(--dirty, 0); }
.code .swap .new { display: none; }
`)
  void esc
  void html
  return {
    music: { title: 'Voxel Revolution', bpm: 122.009, beat0: 0.029, edit: [[0, 23], [36, 47], [60, null]] },
    end: T(160) + 2.2,
  }
}
