// The short: about 34 s on "Backbay Lounge" for feeds that autoplay (Discord, X, Bluesky): the bake, the name, the demo
// in three languages, one number, the end card.
//   q0–16   the intro's last four bars: a line of index.vue and what the build makes of it
//   q16–24  the name, where the band comes in (bar 8)
//   q24–40  the demo, English → Slovenian → German
//   q40–48  time to hydrate, against @nuxtjs/i18n
//   q48–    the end card; the music fades out under it
// Music: the track from bar 4, uncut.
import { parts } from './parts.mjs'

export default function short(api) {
  api.tempo(119.994)
  const { T, fx, say, wordmark } = api
  const { browser, bake, bars, endCard } = parts(api)

  bake(0, 16, { y: 140, still: true })
  say(0.3, 7, '', 'You write your app\'s words in t(), in English.')
  say(7, 16, '', 'The build gives each language its own scripts, words written in.')

  wordmark(16, 24, 'Translations baked into your Nuxt app.')

  browser(24, 40, { take: 'switch', after: 0.2, rate: 0.78 }, { land: true })
  say(24, 40, '', 'One app. Every page in its own language.')

  bars(40, 48, [[40, 'hydrated']])

  endCard(48, 74)
  fx('chime', 48.2, 0.25)

  return {
    music: { title: 'Backbay Lounge', bpm: 119.994, beat0: 0.527, edit: [[4, null]], fadeOut: 3 },
    end: T(64) + 2.2,
  }
}
