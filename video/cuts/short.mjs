// The short: about 34 s on "Voxel Revolution" for feeds that autoplay (Discord, X, Bluesky): the bake, the name on the
// drop, the demo in three languages, one number, the end card.
//   q0–16   the intro's last four bars: a line of index.vue and what the build makes of it
//   q16–24  the second drop: the name
//   q24–40  the demo, English → Slovenian → German
//   q40–48  time to hydrate, against @nuxtjs/i18n
//   q48–    the end card, on the track's own ending
// Music: the track's bars 4–7, 40–47 and 60–.
import { parts } from './parts.mjs'

export default function short(api) {
  api.tempo(122.009)
  const { T, fx, js, say, wordmark } = api
  const { browser, bake, bars, endCard } = parts(api)

  bake(0, 16, { y: 140, still: true })
  say(0.3, 7, '', 'You write your app\'s words in t(), in English.')
  say(7, 16, '', 'The build gives each language its own scripts, words written in.')

  wordmark(16, 24, 'Translations baked into your Nuxt app.')
  js.push(`tl.fromTo('#flash', { opacity: 0.35 }, { opacity: 0, duration: 0.5, ease: 'power2.out', immediateRender: false }, ${T(16)})`)
  fx('impact-bass-1', 16, 0.6)
  fx('sparkle', 16.2, 0.22)

  browser(24, 40, { take: 'switch', after: 0.2, rate: 0.8, focus: [400, 208, 1] }, { land: true })
  say(24, 40, '', 'One app. Every page in its own language.')
  fx('whoosh-short', 24, 0.15)

  bars(40, 48, [[40, 'hydrated']])
  fx('impact-bass-2', 40, 0.4)

  endCard(48, 74)
  fx('chime', 48.2, 0.25)

  return {
    music: { title: 'Voxel Revolution', bpm: 122.009, beat0: 0.029, edit: [[4, 7], [40, 47], [60, null]] },
    end: T(64) + 2.2,
  }
}
