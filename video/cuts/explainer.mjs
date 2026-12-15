// The explainer: about three minutes, narrated (Kokoro's am_michael), the same real material as the trailer at a
// talking pace, a quiet lounge bed under it. Laid out by the narration: each line is said, then the next starts, and
// each shot lasts as long as its lines. A chapter's name top left; the narrator carries the rest.
//   the idea · the usual way (@nuxtjs/i18n waits for its catalog) · how it works (t(), the build, the copies, the
//   server) · the demo · in dev and CI · the numbers, and the cost on disk · moving over, two limits · the end
import { parts } from './parts.mjs'

export const narrated = true

export default async function explainer(api) {
  const { T, fx, js, css, layer, place, code, terminal, reveal, typed, wordmark, rise, esc, highlight, mark, takes, data } = api
  const { browser, bake, build, network, plurals, catalogs, sweep, bars, migrate, endCard } = parts(api)

  let t = 0.9
  /** A line said from now; the next one starts `gap` s after it ends. */
  async function vo(text, gap = 0.45) {
    const at = t
    const d = await api.speak(at, text)
    t = +(at + d + gap).toFixed(3)
    return { at, end: +(at + d).toFixed(3) }
  }
  /** A chapter's name, top left, from a to b. */
  function chapter(a, b, text) {
    const lid = layer(a, b, `<div class="chapter"><span>${esc(text)}</span></div>`, 'top')
    js.push(`tl.fromTo('#${lid} .chapter span', { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: 0.5, ease: 'expo.out' }, ${T(a)})`)
  }
  /** The playback rate that makes a take cover from..to, starting `after` s in: as it is, or slower if it's short. */
  const fit = (take, after, from, to) => Math.min(1, (takes[take].duration - after - 0.05) / (to - from))
  const W = { y: 110 }

  // ─── the idea ───
  const l1 = await vo('This is wordbake: translations for Nuxt, baked into your app when it\'s built.')
  const l2 = await vo('A page loads its own language\'s words, and nothing else.', 0.9)
  wordmark(0.2, t - 0.3, 'Translations baked into your Nuxt app.')
  fx('sparkle', 0.3, 0.15)

  // ─── the usual way ───
  const s2 = t
  const l3 = await vo('Most Nuxt apps translate in the browser, at run time.')
  const l4 = await vo('The page loads vue-i18n, then fetches its language\'s whole catalog, and it can\'t hydrate until that catalog is back.', 1)
  chapter(s2, t - 0.3, 'The usual way')
  sweep(s2, t - 0.3, l3.end - 0.6, l4.end - 0.4, { only: 'nuxt-i18n' })

  // ─── how it works ───
  const s3 = t
  const l5 = await vo('With wordbake, you write your text in t(), in plain English. The English is the key.')
  const l6 = await vo('When the app is built, every call is replaced by its words.')
  const l7 = await vo('Each language gets its own copy of the scripts that have words in them, with its words written in.')
  const l8 = await vo('Scripts without words, like Vue itself, are shared by every language.')
  const l9 = await vo('And when a page is rendered, the server points it at its own language\'s scripts.', 1)
  chapter(s3, t - 0.3, 'How it works')
  const vue = data.dev.source.split('\n')
  const hook = layer(s3, l7.at + 1.2, place(260, 170, code('app/pages/index.vue', vue.slice(12, 19), { first: 13, lit: [14, 17], w: 1400, size: 38 })))
  rise(`#${hook} .at`, s3, { y: 40 })
  js.push(`tl.to('#${hook} .at', { y: -100, duration: 0.8, ease: 'power3.inOut' }, ${T(l6.at - 0.9)})`)
  build(l6.at - 0.4, l7.at + 1.2, { x: 260, y: 640, w: 1400 })
  bake(l7.at + 1.2, l9.at, { y: 150 })
  const shared = data.requests.sl.find(r => r.path.endsWith('.js') && !r.path.includes('/sl/')).path
  const sh = layer(l8.at, l9.at, `<div class="sharedrow"><span class="lang">ALL</span><span class="path">${esc(shared)}</span><span class="what">Vue, Nuxt and the rest: no words, one copy for every language</span></div>`)
  rise(`#${sh} .sharedrow`, l8.at + 0.3, { y: 30 })
  const htmlLines = [{ html: highlight(data.html.html) }, { html: '  …' }, { html: highlight(data.html.importmap).replace('/_nuxt/sl/', '/_nuxt/<b class="lit">sl</b>/') }]
  const srv = layer(l9.at, t - 0.3, place(160, 300, code('GET /sl, what the server sends', htmlLines, { w: 1600, size: 30 })))
  rise(`#${srv} .at`, l9.at, { y: 40 })

  // ─── the demo ───
  const s4 = t
  const l10 = await vo('Here is the demo app, in English, Slovenian and German.')
  const l11 = await vo('Switching the language loads the page again, in that language.', 0.7)
  const l12 = await vo('Plurals follow each language\'s own rules. Slovenian has four forms: one, two, few, and other.', 0.7)
  const l13 = await vo('Links stay in the page\'s language.', 0.6)
  const l14 = await vo('And in the network panel: the Slovenian page loaded its scripts from the S L folder, and one shared chunk. There\'s no catalog, and no i18n library.', 1)
  chapter(s4, t - 0.3, 'The demo')
  browser(s4, l12.at, { take: 'switch', after: 0.2, rate: fit('switch', 0.2, s4, l12.at), focus: [400, 208, 1] }, { y: W.y, land: true })
  const pl = { take: 'plurals', after: 0.7, rate: fit('plurals', 0.7, l12.at, l13.at) }
  browser(l12.at, l13.at, pl, { y: W.y })
  plurals(l12.at, l13.at, pl, { y: 560 })
  browser(l13.at, l14.at, { take: 'link', after: 0.3, rate: fit('link', 0.3, l13.at, l14.at) }, { y: W.y })
  const h = Math.round(1600 * takes['tour-sl'].viewport.height / takes['tour-sl'].viewport.width)
  const net = browser(l14.at, t - 0.3, { take: 'tour-sl', after: 0, rate: 0.9 / (t - 0.3 - l14.at), focus: [400, 208, 1] }, { y: W.y, inner: network('sl', 1600, h) })
  rise(`#${net.lid} .devtools`, l14.at + 0.4, { y: 400, d: 0.8 })

  // ─── in dev, and in CI ───
  const s5 = t
  const l15 = await vo('In development, write a new t() call, and save.')
  const l16 = await vo('It\'s on the page at once, and the key is added to every catalog, marked to translate.')
  const l17 = await vo('Translate it there, and the page has it.', 0.7)
  const l18 = await vo('In CI, wordbake extract, with the check flag, fails when the catalogs are out of date with the code, and says what\'s left to translate.', 2.2)
  chapter(s5, t - 0.3, 'In dev, and in CI')
  const save = Math.min(l15.end - 0.1, s5 + 2.3)
  const after = Math.max(0, mark('dev-add', 'saved') - (save - s5))
  const devEnd = Math.min(l16.at + 1.3, s5 + takes['dev-add'].duration - after - 0.05)
  browser(s5, devEnd, { take: 'dev-add', after, rate: 1, focus: [300, 160, 1.35] }, { y: W.y })
  const newLine = '  <p>{{ t(\'Fresh from the oven.\') }}</p>'
  const ed = layer(s5, devEnd, place(1060, 320, code('index.vue', [vue[14].slice(2), { html: `<span class="typing">${highlight(newLine)}</span>` }, vue[15].slice(2)], { first: 15, lit: [16], w: 780, size: 28, cls: 'editor' })), 'top')
  rise(`#${ed} .at`, s5, { x: 60, y: 0 })
  typed(`#${ed} .typing`, save - 1.6, 1.4)
  js.push(`tl.set('#${ed} .tab span', { '--dirty': 1 }, ${T(save - 1.6)})`, `tl.set('#${ed} .tab span', { '--dirty': 0 }, ${T(save)})`)
  fx('typing', save - 1.6, 0.12)
  catalogs(devEnd, l17.at, { x: 160, y: 230, w: 1600 })
  const saved2 = l17.at + 2.2
  const tr = { take: 'dev-translate', after: Math.max(0, mark('dev-translate', 'saved') - 2.2), rate: 1, focus: [300, 170, 1.3] }
  browser(l17.at, l18.at, { ...tr, rate: fit('dev-translate', tr.after, l17.at, l18.at) }, { x: 360, y: 300, w: 1200 })
  const line = data.dev.catalogs.sl.split('\n').findIndex(l => l.includes('Fresh from the oven'))
  const json = layer(l17.at, l18.at, place(160, 100, code('i18n/locales/sl.json', [{ html: `  <span class="key">"Fresh from the oven."</span>: <span class="swap"><span class="old str"><span class="todo">"TODO_TRANSLATION: </span>Fresh from the oven."</span><span class="new str">"Sveže iz pečice."</span></span>,` }], { first: line + 1, lit: [line + 1], w: 1600, size: 32, cls: 'json' })), 'top')
  rise(`#${json} .at`, l17.at, { y: -30 })
  js.push(`tl.set('#${json} .old', { display: 'none' }, ${T(saved2 - 1)})`, `tl.set('#${json} .new', { display: 'inline' }, ${T(saved2 - 1)})`)
  typed(`#${json} .new`, saved2 - 1, 0.8)
  // The check, as it ran: before the translations, and after.
  const outLines = s => s.trim().split('\n').filter(Boolean)
  const rows = [
    ['c0', '<span class="p">$</span> <span class="hi">npx wordbake extract --check</span>'],
    ...outLines(data.dev.check.out).map((l, i) => [`c${i + 1}`, `<span class="${/To translate/.test(l) ? 'warn' : 'dim'}">${esc(l)}</span>`]),
    ['c8', ' '],
    ['c9', '<span class="dim"># translated</span>'],
    ['c10', '<span class="p">$</span> <span class="hi">npx wordbake extract --check</span>'],
    ...outLines(data.dev.checkAfter.out).map((l, i) => [`c${11 + i}`, `<span class="ok">${esc(l)}</span>`]),
  ].map(([rid, h]) => [`${rid}x`, h])
  const ci = layer(l18.at, t - 0.3, place(160, 250, terminal(rows, { w: 1600, size: 29, title: 'CI' })))
  rise(`#${ci} .at`, l18.at, { y: 40 })
  reveal(rows.map(r => r[0]), l18.at + 0.4, (l18.end - l18.at - 0.8) / rows.length)

  // ─── the numbers ───
  const s6 = t
  const l19 = await vo('Now the numbers. A benchmark app in twenty-four languages, on a 4G-like connection.')
  const l20 = await vo('The wordbake page hydrates in 245 milliseconds. The same page with @nuxtjs/i18n takes 436, because it waits for its catalog.', 0.8)
  const l21 = await vo('wordbake sends about half the JavaScript,')
  const l22 = await vo('and renders on the server in half the time.', 0.7)
  const l23 = await vo('On a text-heavy page, like a news article, it sends a third.', 0.7)
  const l24 = await vo('The cost is on disk: every language gets its own copy of the scripts with words in them.', 1)
  chapter(s6, l21.at - 0.3, 'The numbers')
  sweep(s6, l21.at - 0.3, l19.at + 1, l20.at + 3.2, { gapAt: l20.at + 4.2 })
  chapter(l21.at, t - 0.3, 'The numbers')
  bars(l21.at, t - 0.3, [[l21.at, 'wire'], [l22.at, 'server'], [l23.at, 'article'], [l24.at, 'disk']])

  // ─── moving over, and two limits ───
  const s7 = t
  const l25 = await vo('Coming from @nuxtjs/i18n? Rename one key in your config. The options and the composables are the same: useI18n, $t, localePath, and the rest.')
  const l26 = await vo('Two things to know. Keys have to be string literals, so the build can see them. And switching language loads the page again.', 1)
  chapter(s7, t - 0.3, 'Moving over')
  migrate(s7, l26.at, { x: 360, y: 170, w: 1200 })
  const lim = layer(l26.at, t - 0.3, place(260, 250, code('limits', [
    { html: `${highlight('t(\'Open\')')}    <span class="com">// a literal: baked in</span>` },
    { html: `${highlight('t(status)')}    <span class="com">// a variable: untranslated, and the build warns</span>` },
    { html: ' ' },
    { html: `${highlight('setLocale(\'de\')')} <span class="com">// loads the page: its scripts are in its language</span>` },
  ], { w: 1400, size: 32 })))
  rise(`#${lim} .at`, l26.at, { y: 40 })

  // ─── the end ───
  const s8 = t
  await vo('wordbake is open source, MIT licensed, and on npm.')
  endCard(s8, t + 6)
  fx('chime', s8 + 0.1, 0.18)

  css.push(`
.chapter { position: absolute; left: 160px; top: 40px; }
.chapter span { display: inline-block; font-size: 30px; font-weight: 800; letter-spacing: .2em; text-transform: uppercase; color: var(--amber); }
.code.editor .tab span::after { content: ' ●'; color: var(--amber); opacity: var(--dirty, 0); }
.code .swap .new { display: none; }
.code b.lit { color: var(--amber); }
.sharedrow { position: absolute; left: 190px; top: 740px; display: grid; grid-template-columns: 90px 380px 1fr; align-items: center; width: 1540px; padding: 16px 26px; border-radius: 14px; background: rgba(255,255,255,.04); box-shadow: inset 0 0 0 1px rgba(255,255,255,.08); }
.sharedrow .lang { justify-self: start; padding: 6px 12px; border-radius: 8px; background: rgba(255,255,255,.1); color: #e8e1d6; font: 800 24px Inter, sans-serif; letter-spacing: .06em; }
.sharedrow .path { font: 500 27px 'JetBrains Mono', monospace; color: #b3a999; }
.sharedrow .what { font-size: 30px; font-weight: 700; color: #e8e1d6; }
`)
  void l1, l2, l4, l5, l10, l11, l16
  return {
    music: { title: 'Airport Lounge', bpm: 60, beat0: 0, edit: [[0, null]], volume: 0.16, fadeOut: 3 },
    end: t + 6,
  }
}
