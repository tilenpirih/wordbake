// What the cuts are built of, each from real data: a take in a browser window (its address following the take's own
// navigation), the bake (one line of index.vue, the build's id for it, each language's copy of its chunk), the
// requests a Slovenian page makes, Slovenian's plural forms, the catalogs, the waterfall, BENCHMARKS.md's numbers as
// bars, the switch from @nuxtjs/i18n and the end card. Positions are in the 1920 × 1080 frame; times in the cut's beats.

export function parts(api) {
  const { T, fx, on, id, esc, rise, layer, place, html, js, css, readAt, takes, data, waterfall, BENCH, follow, mark, win, address, code, terminal, reveal, typed } = api

  /**
   * A take in a browser window from beat a to b, at x, y, w wide (its height the take's shape): the address follows
   * the take's navigation. `inner` extra html over the page (a docked panel); `land`: the window rises in.
   */
  function browser(a, b, o, { x = 160, y = 40, w = 1600, inner = '', land = false, url } = {}) {
    const take = takes[o.take]
    const h = Math.round(w * take.viewport.height / take.viewport.width)
    const view = follow(a, b, { ...o, w, h })
    // The take's addresses in the shot, one after another in the bar.
    const t0 = T(a)
    const rate = o.rate ?? 1
    const local = t => t0 + (t - (o.after ?? 0)) / rate
    const urls = url ? [[0, url]] : take.urls.filter((u, i, all) => i === 0 || u[1] !== all[i - 1][1])
    const shown = urls.map(([t, path], i) => [Math.max(t0, local(t)), Math.min(T(b), urls[i + 1] ? local(urls[i + 1][0]) : T(b)), path]).filter(([s, e]) => e > s)
    const bar = shown.map(([, , path], i) => `<span class="u u${i}">${address(path)}</span>`).join('')
    const lid = layer(a, b, place(x, y, win(`<div class="page" style="width:${w}px;height:${h}px">${view}${inner}</div>`, bar)))
    shown.forEach(([s, e], i) => js.push(`tl.set('#${lid} .u${i}', { display: 'inline' }, ${s.toFixed(3)})`, `tl.set('#${lid} .u${i}', { display: 'none' }, ${e.toFixed(3)})`))
    if (land)
      rise(`#${lid} .at`, a, { y: 120, d: 0.9 })
    return { lid, h }
  }

  /** The bake: index.vue's line → the build's id for it → each language's copy of the chunk, its words written in. */
  function bake(a, b, { y = 150, still = false } = {}) {
    const { sourceLine, source, id: wb, copies } = data.bake
    const lid = layer(a, b, `
      <div class="bake" style="top:${y}px">
        <div class="src"><span class="file">index.vue:${source}</span><span class="mono">${api.highlight(sourceLine)}</span></div>
        <div class="arrow a1">↓</div>
        <div class="idl"><span class="file">built</span><span class="mono">__t(<span class="str">"${wb}"</span>, { name })</span></div>
        <div class="arrow a2">↓</div>
        ${Object.entries(copies).map(([code, c]) => `<div class="copy ${code}"><span class="lang">${code.toUpperCase()}</span><span class="path">${c.file.replace(/\/(sl|de)\//, '/<b>$1</b>/')}</span><span class="mono">${esc(c.snippet).replace(/&quot;(.+?)&quot;/, '<span class="baked">"$1"</span>')}</span></div>`).join('')}
      </div>`)
    if (!still)
      rise(`#${lid} .src`, a, { y: 30 }) // still: on screen from a, as a first frame
    rise(`#${lid} .a1`, a + 2, { y: -20 })
    rise(`#${lid} .idl`, a + 2.5, { y: -20 })
    rise(`#${lid} .a2`, a + 4.5, { y: -20 })
    ;['en', 'de', 'sl'].forEach((code, i) => {
      rise(`#${lid} .copy.${code}`, a + 5 + i, { y: -30, d: 0.6 })
      js.push(`tl.fromTo('#${lid} .copy.${code} .baked', { color: '#ffffff', textShadow: '0 0 30px rgba(255,181,71,1)' }, { color: '#ffb547', textShadow: '0 0 0px rgba(255,181,71,0)', duration: 0.9, ease: 'power2.out' }, ${T(a + 5 + i) + 0.15})`)
      fx('pop', a + 5 + i, 0.25)
    })
    return lid
  }

  /** `nuxi build` typed, and the lines of its real output that matter. */
  function build(a, b, { x, y, w = 1240 } = {}) {
    const [r0, r1, r2, r3] = [id('r'), id('r'), id('r'), id('r')]
    const line = data.build.find(l => l.startsWith('[wordbake]'))
    const done = data.build.find(l => l.includes('Build complete'))
    const lid = layer(a, b, place(x, y, terminal([
      [r0, `<span class="p">$</span> <span class="hi cmd">nuxi build</span>`],
      [r1, `<span class="dim">● Bundling client</span>`],
      [r2, `<span class="hi">${esc(line).replace('✔', '<span class="ok">✔</span>')}</span>`],
      [r3, `<span class="dim">${esc(done)}</span>`],
    ], { w })))
    rise(`#${lid} .at`, a, { y: 40 })
    js.push(`tl.set('#${r0}', { opacity: 1 }, ${T(a)})`)
    typed(`#${r0} .cmd`, a + 0.3, 0.45)
    reveal([r1, r2, r3], a + 1.4, 0.7)
    fx('typing', a + 0.3, 0.18)
    return lid
  }

  /** Chrome's network panel docked at the bottom of a window w × h: the requests a page made, real, a language's folder lit. */
  function network(locale, w, h, { height = 0.58 } = {}) {
    const rows = data.requests[locale]
    const kind = r => ({ Document: 'document', Script: 'script', Other: 'other' })[r.type] ?? r.type.toLowerCase()
    const name = r => esc(r.path).replace(new RegExp(`/(${locale})/`), '/<b>$1</b>/')
    return `<div class="devtools" style="height:${Math.round(h * height)}px">
      <div class="tabs"><span>Elements</span><span>Console</span><span>Sources</span><span class="on">Network</span></div>
      <div class="head"><span>Name</span><span>Type</span></div>
      ${rows.map(r => `<div class="req ${r.path.includes(`/${locale}/`) ? 'own' : r.path.endsWith('.js') ? 'shared' : ''}"><span>${name(r)}${r.path.endsWith('.js') && !r.path.includes(`/${locale}/`) ? '<i class="note">no words: shared by every language</i>' : ''}</span><span>${kind(r)}</span></div>`).join('')}
      <div class="status">${rows.length} requests</div>
    </div>`
  }

  /** Slovenian's four plural forms (Intl.PluralRules: one, two, few, other), each lit as the take's count reaches it. */
  function plurals(a, b, o, { x = 1180, y = 480 } = {}) {
    const forms = [['one', '1 jabolko', 1], ['two', '2 jabolki', 2], ['few', '3 jabolka', 3], ['other', '5 jabolk', 5]]
    const lid = layer(a, b, place(x, y, `<div class="forms"><div class="title">Slovenian: four forms</div>${forms.map(([cat, text], i) => `<div class="form f${i}"><span class="cat">${cat}</span><span class="txt">${text}</span></div>`).join('')}</div>`), 'top')
    rise(`#${lid} .at`, a + 0.5, { x: 40, y: 0 })
    const rate = o.rate ?? 1
    const at = name => T(a) + (mark(o.take, name) - (o.after ?? 0)) / rate
    // 1 apple at the start; then 2, 3, (4: still few), 5.
    const lit = [T(a) + 0.6, at('apples2'), at('apples3'), at('apples5')]
    lit.forEach((t, i) => {
      js.push(`tl.fromTo('#${lid} .f${i}', { '--on': 0 }, { '--on': 1, duration: 0.25, ease: 'power2.out' }, ${t.toFixed(3)})`)
      if (i < 3)
        js.push(`tl.to('#${lid} .f${i}', { '--on': 0.35, duration: 0.3 }, ${lit[i + 1].toFixed(3)})`)
    })
    return lid
  }

  /** The catalogs' lines round the new key, real, each file's own. */
  function catalogs(a, b, { x = 160, y = 150, w = 1600, files = ['sl', 'de'], from = 'catalogs' } = {}) {
    const src = from === 'translated' ? { sl: data.dev.translated } : data.dev.catalogs
    const panels = files.map((c) => {
      const L = src[c].split('\n')
      const i = L.findIndex(l => l.includes('Fresh from the oven'))
      return code(`i18n/locales/${c}.json`, L.slice(i - 1, i + 2).map(l => ({ html: jsonLine(l) })), { first: i, lit: [i + 1], w, size: 30, cls: 'json' })
    })
    const lid = layer(a, b, panels.map((p, i) => place(x, y + i * 290, p)).join(''))
    files.forEach((_, i) => rise(`#${lid} .at:nth-child(${i + 1})`, a + i * 0.75, { y: 40 }))
    return lid
  }
  function jsonLine(l) {
    return esc(l).replace(/(&quot;(?:\\.|[^&])*&quot;)(:?)/g, (m, s, colon) => `<span class="${colon ? 'key' : 'str'}">${s}</span>${colon}`).replace(/TODO_TRANSLATION: /, '<span class="todo">TODO_TRANSLATION: </span>')
  }

  const sweepFx = []
  /**
   * The waterfall: what page / in the 24th language requests before it hydrates, with @nuxtjs/i18n and with wordbake,
   * drawn as a playhead sweeps the first 460 ms from beat `s0` to `s1`; each app's hydration marked as the sweep
   * passes it.
   */
  function sweep(a, b, s0, s1, { gapAt, only } = {}) {
    const MS = 460
    const [X0, X1] = [430, 1800]
    const px = ms => X0 + ms * (X1 - X0) / MS
    const k = (T(s1) - T(s0)) / MS
    const at = ms => T(s0) + ms * k
    const label = r => r.type === 'Document' ? '/ the page' : r.type === 'Fetch' ? r.path.replace(/^\/_i18n\/\w+\//, '') : r.path.replace(/^\/_nuxt\//, '')
    const lanes = [['nuxt-i18n', '@nuxtjs/i18n', 'vue-i18n, then a catalog', 160], ['wordbake', 'wordbake', 'its words in its scripts', 510]]
    let body = ''
    for (const [app, name, sub, y] of lanes.filter(l => !only || l[0] === only)) {
      // One lane alone sits in the middle.
      const y0 = only ? 360 : y
      const w = waterfall.apps[app]
      const rows = w.requests.filter(r => r.type !== 'Other' && r.start < w.hydrated).sort((p, q) => p.start - q.start || p.path.localeCompare(q.path))
      body += `<div class="lane ${app}" style="top:${y0}px"><div class="name">${esc(name)}</div><div class="sub">${esc(sub)}</div></div>`
      rows.forEach((r, i) => {
        const bid = id('b')
        const kind = r.type === 'Fetch' ? 'cat' : r.type === 'Document' ? 'doc' : r.path.includes(`/${waterfall.locale}/`) ? 'own' : 'js'
        body += `<div id="${bid}" class="wbar ${kind}" style="left:${px(r.start)}px;top:${y0 + i * 54}px;width:${px(r.end) - px(r.start)}px"><span>${esc(label(r))}${r.type === 'Fetch' ? ` · ${Math.round(r.bytes / 1024)} KB` : ''}</span></div>`
        js.push(`tl.fromTo('#${bid}', { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: ${((r.end - r.start) * k).toFixed(3)}, ease: 'none' }, ${at(r.start).toFixed(3)})`)
      })
      const hid = id('h')
      const top = y0 - 20
      const height = rows.length * 54 + 10
      body += `<div id="${hid}" class="hyd ${app}" data-layout-allow-overflow style="left:${px(w.hydrated)}px;top:${top}px;height:${height}px"><span data-layout-allow-overflow>hydrated ${w.hydrated} ms</span></div>`
      js.push(`tl.fromTo('#${hid}', { opacity: 0, scaleY: 0 }, { opacity: 1, scaleY: 1, duration: 0.35, ease: 'expo.out' }, ${at(w.hydrated).toFixed(3)})`)
      sweepFx.push([app, at(w.hydrated)])
    }
    const axis = [0, 100, 200, 300, 400].map(ms => `<div class="tick" style="left:${px(ms)}px"><span>${ms} ms</span></div>`).join('')
    const lid = layer(a, b, `<div class="sweep">${body}<div class="axis" data-layout-allow-overflow>${axis}</div><div class="head"></div><div class="src" data-layout-ignore>Page / in the 24th language of 24 · 4G-like (70 ms, 9 Mbit/s) · the median of ${waterfall.runs} loads</div></div>`)
    js.push(`tl.fromTo('#${lid} .head', { x: ${X0} }, { x: ${X1}, duration: ${(T(s1) - T(s0)).toFixed(3)}, ease: 'none' }, ${T(s0)})`)
    rise(`#${lid} .lane`, a, { x: -30, y: 0 })
    if (gapAt != null) {
      const [i, wb] = [waterfall.apps['nuxt-i18n'].hydrated, waterfall.apps.wordbake.hydrated]
      const gid = id('g')
      html.push(`<div id="${gid}" class="gap" style="left:${px(wb)}px;width:${px(i) - px(wb)}px"><span>${i - wb} ms later</span></div>`)
      on(`#${gid}`, gapAt, b)
      js.push(`tl.fromTo('#${gid}', { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.5, ease: 'power2.out' }, ${T(gapAt)})`)
    }
    return lid
  }
  /**
   * BENCHMARKS.md's numbers as three bars (no translations, @nuxtjs/i18n, wordbake), one metric after another: each
   * [beat, key] the bars grow to the metric's values, its name above them.
   */
  function bars(a, b, metrics, { source } = {}) {
    const rows = [['plain', 'No translations'], ['i18n', '@nuxtjs/i18n'], ['wordbake', 'wordbake']]
    const MAXW = 1060
    const lid = layer(a, b, `<div class="chart">
      ${metrics.map(([, key], i) => `<div class="metric m${i}">${esc(BENCH[key].label)}</div>`).join('')}
      <div class="lower">Lower is better</div>
      ${rows.map(([k, name]) => `<div class="crow ${k}"><span class="nm">${esc(name)}</span><span class="bar"></span>${metrics.map((_, i) => `<span class="val v${i}"></span>`).join('')}</div>`).join('')}
      ${metrics.map(([, key], i) => `<div class="src s${i}" data-layout-ignore>${source ?? BENCH[key].src}</div>`).join('')}
    </div>`)
    rise(`#${lid} .crow`, a, { x: -40, y: 0, d: 0.5 })
    rise(`#${lid} .lower`, a + 1.5, { y: 10 })
    metrics.forEach(([q, key], i) => {
      const m = BENCH[key]
      const max = Math.max(m.plain, m.i18n, m.wordbake) * 1.08
      on(`#${lid} .m${i}`, q, metrics[i + 1]?.[0] ?? b)
      on(`#${lid} .s${i}`, q, metrics[i + 1]?.[0] ?? b)
      js.push(`words('#${lid} .m${i}', ${T(q)})`)
      for (const [k] of rows) {
        js.push(`tl.to('#${lid} .crow.${k} .bar', { width: ${Math.round(m[k] / max * MAXW)}, duration: 0.7, ease: 'expo.out' }, ${T(q) + (k === 'wordbake' ? 0.12 : 0)})`)
        js.push(`tl.set('#${lid} .crow.${k} .val', { autoAlpha: 0 }, ${T(q)})`, `tl.set('#${lid} .crow.${k} .v${i}', { autoAlpha: 1, x: ${Math.round(m[k] / max * MAXW) + 24} }, ${T(q)})`)
        js.push(`count('#${lid} .crow.${k} .v${i}', ${m[k]}, ${m.dec ?? 0}, ' ${m.unit}', ${T(q) + (k === 'wordbake' ? 0.12 : 0)})`)
      }
      readAt.push(T(q) + 1)
    })
    return lid
  }

  /** nuxt.config.ts: @nuxtjs/i18n's two lines become wordbake's; the rest stays. */
  function migrate(a, b, { x = 360, y = 150, w = 1200 } = {}) {
    const [d1, d2, a1, a2] = [id('l'), id('l'), id('l'), id('l')]
    const lines = [
      'export default defineNuxtConfig({',
      { html: `<span id="${d1}" class="del">  modules: ['@nuxtjs/i18n'],</span>` },
      { html: `<span id="${a1}" class="add">  modules: ['wordbake'],</span>` },
      { html: `<span id="${d2}" class="del">  i18n: {</span>` },
      { html: `<span id="${a2}" class="add">  wordbake: {</span>` },
      '    locales: [\'en\', \'de\', \'sl\'],',
      '    defaultLocale: \'en\',',
      '    strategy: \'prefix_except_default\',',
      '  },',
      '})',
    ]
    const lid = layer(a, b, place(x, y, code('nuxt.config.ts', lines, { w, size: 34 })))
    rise(`#${lid} .at`, a, { y: 40 })
    for (const [sel, q] of [[d1, a + 1], [d2, a + 1]])
      js.push(`tl.fromTo('#${sel}', { textDecorationColor: 'rgba(255,143,143,0)', color: '#e8e1d6' }, { textDecorationColor: 'rgba(255,143,143,.7)', color: '#ff8f8f', duration: 0.3 }, ${T(q)})`)
    for (const [sel, q] of [[a1, a + 1.6], [a2, a + 2]])
      js.push(`tl.fromTo('#${sel}', { opacity: 0, x: -14 }, { opacity: 1, x: 0, duration: 0.35, ease: 'power2.out' }, ${T(q)})`)
    return lid
  }

  /** The end: the name, what it is, how to get it. */
  function endCard(a, b) {
    const wid = api.wordmark(a, b, 'Translations baked into your Nuxt app when it\'s built.', {
      cls: 'end',
      extra: `<div class="get"><span class="p">$</span> pnpm add wordbake</div><div class="chips"><span>Nuxt 4</span><span>SSR · SSG · SPA</span><span>MIT</span></div><div class="repo">github.com/tilenpirih/wordbake</div>`,
    })
    rise(`#${wid} .get`, a + 3, { y: 20 })
    js.push(`tl.fromTo('#${wid} .chips span', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.4, ease: 'expo.out', stagger: 0.1 }, ${T(a + 4.5)})`)
    rise(`#${wid} .repo`, a + 6, { y: 10 })
    readAt.push(T(a + 6) + 1)
    return wid
  }

  css.push(`
.layer.top { z-index: 4; }
.page { position: relative; overflow: hidden; }

.bake { position: absolute; left: 0; right: 0; display: flex; flex-direction: column; align-items: center; gap: 18px; }
.bake .file { font: 700 26px Inter, sans-serif; color: #9a8f80; margin-right: 22px; letter-spacing: .02em; }
.bake .mono { font-family: 'JetBrains Mono', monospace; }
.bake .src, .bake .idl { display: flex; align-items: baseline; padding: 18px 30px; border-radius: 14px; background: #17140f; box-shadow: 0 0 0 1px rgba(255,220,180,.14), 0 30px 70px -30px rgba(0,0,0,.8); }
.bake .src .mono { font-size: 40px; color: #e8e1d6; }
.bake .idl .mono { font-size: 34px; color: #b9ae9f; }
.bake .tag { color: #8fb4ff; } .bake .str { color: #b5e37a; } .bake .fn { color: var(--amber); font-weight: 800; } .bake .mus { color: #c3a6ff; }
.bake .arrow { font-size: 40px; line-height: 1; color: #7d7263; }
.bake .copy { display: grid; grid-template-columns: 90px 380px 1fr; align-items: center; width: 1540px; padding: 16px 26px; border-radius: 14px; background: rgba(255,255,255,.04); box-shadow: inset 0 0 0 1px rgba(255,255,255,.08); }
.bake .copy + .copy { margin-top: -6px; }
.bake .lang { justify-self: start; padding: 6px 12px; border-radius: 8px; background: rgba(255,181,71,.16); color: var(--amber); font: 800 24px Inter, sans-serif; letter-spacing: .06em; }
.bake .path { font: 500 27px 'JetBrains Mono', monospace; color: #9a8f80; }
.bake .path b { color: var(--amber); font-weight: 800; }
.bake .copy .mono { font-size: 30px; color: #b3a999; white-space: nowrap; }
.bake .baked { color: var(--amber); font-weight: 800; }

.devtools { position: absolute; left: 0; right: 0; bottom: 0; background: #fff; border-top: 1px solid #c9ced8; font: 500 26px Inter, sans-serif; color: #303942; box-shadow: 0 -20px 40px -20px rgba(0,0,0,.25); }
.devtools .tabs { display: flex; gap: 30px; height: 48px; align-items: center; padding: 0 22px; background: #f1f3f4; border-bottom: 1px solid #dadce0; font-size: 22px; color: #5f6368; }
.devtools .tabs .on { color: #1a73e8; font-weight: 700; box-shadow: inset 0 -3px 0 #1a73e8; padding: 11px 0; }
.devtools .head, .devtools .req { display: grid; grid-template-columns: 1fr 200px; padding: 0 22px; align-items: center; }
.devtools .head { height: 40px; background: #f8f9fa; border-bottom: 1px solid #dadce0; font-size: 21px; font-weight: 700; color: #5f6368; }
.devtools .req { height: 50px; border-bottom: 1px solid #eef0f2; font-family: 'JetBrains Mono', monospace; font-size: 28px; }
.devtools .req > span:last-child { font-family: Inter, sans-serif; color: #5f6368; font-size: 24px; }
.devtools .req.own { background: #fff8ec; }
.devtools .note { margin-left: 22px; font: italic 600 22px Inter, sans-serif; color: #8a6a3a; }
.devtools .req b { color: #d9480f; font-weight: 800; }
.devtools .status { position: absolute; left: 0; right: 0; bottom: 0; height: 40px; display: flex; align-items: center; padding: 0 22px; background: #f1f3f4; border-top: 1px solid #dadce0; font-size: 21px; color: #5f6368; }

.forms { width: 560px; padding: 26px 30px 30px; border-radius: 18px; background: rgba(20,17,13,.94); box-shadow: 0 40px 90px -30px rgba(0,0,0,.8), 0 0 0 1px rgba(255,220,180,.16); }
.forms .title { font-size: 30px; font-weight: 700; color: #c9bdab; margin-bottom: 16px; }
.forms .form { --on: 0; display: flex; align-items: baseline; gap: 22px; padding: 10px 16px; border-radius: 10px; background: rgba(255,181,71, calc(var(--on) * .16)); }
.forms .cat { width: 120px; font: 700 28px 'JetBrains Mono', monospace; color: rgb(calc(140 + var(--on) * 115), calc(130 + var(--on) * 51), calc(118 - var(--on) * 47)); }
.forms .txt { font-size: 40px; font-weight: 800; letter-spacing: -.02em; color: rgba(255,255,255, calc(.4 + var(--on) * .6)); }

.code.json .key { color: #e8e1d6; } .code.json .str { color: #b5e37a; } .code.json .todo { color: #ff9e7a; font-weight: 800; }

.sweep { position: absolute; inset: 0; }
.sweep .lane { position: absolute; left: 100px; width: 330px; }
.sweep .lane .name { font-size: 46px; font-weight: 900; letter-spacing: -.03em; }
.sweep .lane.wordbake .name { color: var(--amber); }
.sweep .lane .sub { margin-top: 6px; font-size: 26px; font-weight: 600; color: #a39785; }
.wbar { position: absolute; height: 44px; border-radius: 7px; background: #4b5263; white-space: nowrap; }
.wbar span { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); font: 600 24px 'JetBrains Mono', monospace; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.5); }
.wbar.doc { background: #6b7385; } .wbar.own { background: #c98a2e; } .wbar.cat { background: #e0533d; }
.wbar.cat span { font-size: 26px; font-weight: 800; }
.hyd { position: absolute; width: 4px; margin-left: -2px; border-radius: 2px; transform-origin: 50% 100%; }
.hyd span { position: absolute; left: 14px; top: -12px; white-space: nowrap; font-size: 34px; font-weight: 800; }
.hyd.wordbake { background: var(--amber); box-shadow: 0 0 24px rgba(255,181,71,.8); } .hyd.wordbake span { color: var(--amber); }
.hyd.nuxt-i18n { background: #fff; } .hyd.nuxt-i18n span { color: #fff; left: auto; right: 14px; }
.sweep .axis { position: absolute; left: 0; right: 0; top: 880px; height: 2px; }
.sweep .tick { position: absolute; top: 0; width: 1px; height: 14px; background: #6d6458; }
.sweep .tick span { position: absolute; top: 20px; left: 0; transform: translateX(-50%); font: 600 24px Inter, sans-serif; color: #8d8475; white-space: nowrap; }
.sweep .head { position: absolute; left: 0; top: 130px; width: 2px; height: 760px; background: linear-gradient(transparent, rgba(255,255,255,.7) 10%, rgba(255,255,255,.7) 90%, transparent); }
.sweep .src { position: absolute; right: 120px; top: 70px; font-size: 20px; font-weight: 600; color: #8d8475; }
.gap { position: absolute; top: 650px; height: 60px; z-index: 3; border-radius: 8px; background: repeating-linear-gradient(-45deg, rgba(224,83,61,.25) 0 10px, rgba(224,83,61,.12) 10px 20px); box-shadow: inset 0 0 0 2px rgba(224,83,61,.7); visibility: hidden; opacity: 0; }
.gap span { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); white-space: nowrap; font-size: 28px; font-weight: 800; color: #ffb4a6; }

.chart { position: absolute; inset: 0; }
.chart .metric { position: absolute; left: 150px; top: 150px; font-size: 84px; font-weight: 900; letter-spacing: -.04em; visibility: hidden; }
.chart .crow { position: absolute; left: 150px; height: 96px; display: flex; align-items: center; }
.chart .crow.plain { top: 370px; } .chart .crow.i18n { top: 520px; } .chart .crow.wordbake { top: 670px; }
.chart .nm { width: 420px; font-size: 40px; font-weight: 800; letter-spacing: -.02em; color: #cfc4b4; }
.chart .crow.wordbake .nm { color: var(--amber); }
.chart .bar { display: block; width: 0; height: 72px; border-radius: 10px; }
.chart .crow.plain .bar { background: transparent; box-shadow: inset 0 0 0 3px #5f584e; }
.chart .crow.i18n .bar { background: #5d6577; }
.chart .crow.wordbake .bar { background: linear-gradient(90deg, #ff9a3d, #ffb547); box-shadow: 0 0 40px rgba(255,160,60,.35); }
.chart .val { position: absolute; left: 420px; top: 50%; margin-top: -30px; font-size: 52px; font-weight: 900; letter-spacing: -.02em; font-variant-numeric: tabular-nums; white-space: nowrap; visibility: hidden; }
.chart .crow.plain .val { color: #a39785; }
.chart .crow.wordbake .val { color: var(--amber); }
.chart .lower { position: absolute; left: 154px; top: 268px; font-size: 30px; font-weight: 700; color: #a39785; }
.chart .src { visibility: hidden; position: absolute; left: 150px; bottom: 60px; font-size: 22px; font-weight: 600; color: #8d8475; }

.wordmark.end { justify-content: flex-start; padding-top: 170px; }
.wordmark.end .name { font-size: 190px; }
.wordmark .get { margin-top: 56px; padding: 18px 36px; border-radius: 14px; background: #17140f; box-shadow: 0 0 0 1px rgba(255,220,180,.18); font: 700 44px 'JetBrains Mono', monospace; color: #fff; }
.wordmark .get .p { color: var(--amber); margin-right: 10px; }
.wordmark .chips { display: flex; gap: 16px; margin-top: 40px; }
.wordmark .chips span { padding: 12px 26px; border-radius: 999px; font-size: 28px; font-weight: 700; letter-spacing: .04em; border: 2px solid rgba(255,220,180,.25); background: rgba(255,255,255,.05); color: #eadfce; }
.wordmark .repo { margin-top: 34px; font-size: 34px; font-weight: 700; color: #cfc4b4; }
`)
  return { browser, bake, build, network, plurals, catalogs, sweep, sweepFx, bars, migrate, endCard }
}
