// node bench/generate.mjs <languages>: the app the benchmark builds three ways, written into bench/.work/.
//
//   .work/base    a Nuxt layer: 6 pages of 10 components each (60 in all, some on two pages), every text through t()
//   .work/plain   the same app with the English written in: no translations at all, the control
//   .work/locales/<code>.json   the catalogs, and .work/codes.json, the languages
//
// The text is made up but sized like an app's: 13 texts a component (sentences of 2–12 words, a few with a value, a
// plural, a sentence with a link) and 3 on each page; ~800 keys. The other languages are pseudo-translations, a bit
// longer than the English as real ones are. Seeded: the same app every time.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'

export const LANGUAGES = ['en', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'pl', 'cs', 'sk', 'sl', 'hr', 'sr', 'hu', 'ro', 'bg', 'el', 'sv', 'da', 'fi', 'nb', 'et', 'lv', 'lt']
const COMPONENTS = 60
const PAGES = 6
const WORK = join(import.meta.dirname, '.work')

const WORDS = `account action activity address admin answer archive area article assign attach author avatar back badge
banner billing blank board body bookmark branch browse budget build button cache calendar cancel card category change
channel chart check choose clear client clone close code collapse color column comment commit company confirm connect
contact content context copy count create current customer dashboard data date default delete deploy description detail
device disable discard document domain download draft due duplicate edit email empty enable entry error event expand
export feature feedback field file filter finish folder follow form format group guide header help history home hook
image import inbox install invite issue item key label language last layout learn level limit link list load local lock
log manage member menu merge message milestone mode month move name network new next note notification number open
option order owner package page password path pending people permission phone pin plan preview private profile project
public publish pull push queue read recent record refresh release remove rename reply report repository request reset
review role run save schedule search secret section security select send server session setting share show sign size
source star start status step storage submit summary support switch sync system tag task team template theme time
title token topic track update upload user value version view visible watch webhook week wiki window work year`.split(/\s+/)

let seed = 1234567
const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
const pick = list => list[Math.floor(random() * list.length)]
const used = new Set()
function sentence(min, max, end = '') {
  for (;;) {
    const n = min + Math.floor(random() * (max - min + 1))
    const words = Array.from({ length: n }, () => pick(WORDS))
    const text = words.join(' ').replace(/^./, c => c.toUpperCase()) + end
    if (!used.has(text)) {
      used.add(text)
      return text
    }
  }
}

// A pseudo-translation: the same placeholders, accented letters, every other word a syllable longer (~15 %).
const ACCENTS = { a: 'áàâäã', e: 'éèêë', i: 'íìîï', o: 'óòôöõ', u: 'úùûü', c: 'çč', s: 'šś', z: 'žź', n: 'ñń' }
function translate(text, code, index) {
  if (code === 'en')
    return text
  let i = 0
  return text.split(/(\{\w+\}|\s+|\|)/).map((part) => {
    if (!part || /^(?:\{\w+\}|\s+|\|)$/.test(part))
      return part
    const word = part.replace(/[aeioucszn]/g, c => ACCENTS[c][(index + c.charCodeAt(0)) % ACCENTS[c].length])
    return i++ % 2 ? `${word}${code}` : word
  }).join('')
}

export function generate(count) {
  const codes = LANGUAGES.slice(0, count)
  seed = 1234567
  used.clear()
  rmSync(WORK, { recursive: true, force: true })
  const keys = []
  const key = (text) => {
    keys.push(text)
    return text
  }
  const component = (c) => {
    const title = key(sentence(2, 4))
    const lines = Array.from({ length: 7 }, () => key(sentence(4, 12, '.')))
    const named = key(`${sentence(3, 6)}, {name}.`)
    const valued = key(`${sentence(3, 6)}: {value}.`)
    const plural = key(`{count} ${pick(WORDS)} | {count} ${pick(WORDS)}s`)
    const linked = key(`${sentence(3, 6)} {link} ${sentence(2, 5).toLowerCase()}.`)
    const link = key(sentence(1, 3).toLowerCase())
    const row = key(sentence(2, 3))
    const name = `BenchC${String(c).padStart(2, '0')}`
    const tag = `bench-c${String(c).padStart(2, '0')}`
    const i18n = `<script setup lang="ts">
const props = defineProps<{ n: number }>()
const { t } = useI18n()
const name = 'Ana'
</script>

<template>
  <section class="c">
    <h3>{{ t('${title}') }}</h3>
${lines.map(l => `    <p>{{ t('${l}') }}</p>`).join('\n')}
    <p>{{ t('${named}', { name }) }}</p>
    <p>{{ t('${valued}', { value: props.n * 7 }) }}</p>
    <p>{{ t('${plural}', { count: props.n }, props.n) }}</p>
    <i18n-t keypath="${linked}" tag="p">
      <template #link>
        <a href="#">{{ t('${link}') }}</a>
      </template>
    </i18n-t>
    <ul>
      <li v-for="i in 5" :key="i">
        {{ t('${row}') }} {{ i }}
      </li>
    </ul>
  </section>
</template>
`
    const [one, many] = plural.split(' | ')
    const plain = `<script setup lang="ts">
const props = defineProps<{ n: number }>()
const name = 'Ana'
</script>

<template>
  <section class="c">
    <h3>${title}</h3>
${lines.map(l => `    <p>${l}</p>`).join('\n')}
    <p>${named.replace('{name}', '{{ name }}')}</p>
    <p>${valued.replace('{value}', '{{ props.n * 7 }}')}</p>
    <p>{{ props.n === 1 ? '${one.replace('{count}', '1')}' : \`\${props.n}${many.replace('{count}', '')}\` }}</p>
    <p>${linked.replace('{link}', `<a href="#">${link}</a>`)}</p>
    <ul>
      <li v-for="i in 5" :key="i">
        ${row} {{ i }}
      </li>
    </ul>
  </section>
</template>
`
    return { name, tag, i18n, plain }
  }

  const components = Array.from({ length: COMPONENTS }, (_, c) => component(c))
  const pages = Array.from({ length: PAGES }, (_, p) => {
    const heading = key(sentence(2, 4))
    const intro = key(sentence(8, 14, '.'))
    const title = key(sentence(1, 3))
    // 10 a page, each page's last two shared with the next one.
    const own = Array.from({ length: 10 }, (_, i) => components[(p * 10 + i) % COMPONENTS])
    const shared = p ? [components[p * 10 - 1], components[p * 10 - 2]] : []
    const body = [...own, ...shared].map((c, i) => `    <${c.tag} :n="${i + 1}" />`).join('\n')
    const page = (head, h1, p1) => `<script setup lang="ts">
${head}
</script>

<template>
  <main>
    <h1>${h1}</h1>
    <p>${p1}</p>
${body}
  </main>
</template>
`
    return {
      file: p ? `p${p}.vue` : 'index.vue',
      i18n: page(`const { t } = useI18n()\nuseHead({ title: () => t('${title}') })`, `{{ t('${heading}') }}`, `{{ t('${intro}') }}`),
      plain: page(`useHead({ title: '${title}' })`, heading, intro),
    }
  })
  const nav = Array.from({ length: PAGES }, (_, p) => ({ to: p ? `/p${p}` : '/', text: key(sentence(1, 2)) }))
  const app = text => `<template>
  <div>
    <nav>
${nav.map(n => `      <nuxt-link to="${n.to}">${text(n.text)}</nuxt-link>`).join('\n')}
    </nav>
    <nuxt-page />
  </div>
</template>
`

  for (const [variant, text] of [['base', t => `{{ t('${t}') }}`], ['plain', t => t]]) {
    const dir = join(WORK, variant)
    mkdirSync(join(dir, 'app/components'), { recursive: true })
    mkdirSync(join(dir, 'app/pages'), { recursive: true })
    writeFileSync(join(dir, 'nuxt.config.ts'), 'export default defineNuxtConfig({})\n')
    writeFileSync(join(dir, 'app/app.vue'), variant === 'base' ? app(text).replace('<template>', '<script setup lang="ts">\nconst { t } = useI18n()\n</script>\n\n<template>') : app(text))
    for (const c of components)
      writeFileSync(join(dir, `app/components/${c.name}.vue`), variant === 'base' ? c.i18n : c.plain)
    for (const p of pages)
      writeFileSync(join(dir, `app/pages/${p.file}`), variant === 'base' ? p.i18n : p.plain)
  }
  mkdirSync(join(WORK, 'locales'), { recursive: true })
  for (const code of codes) {
    const catalog = Object.fromEntries(keys.map((k, i) => [k, translate(k, code, i)]))
    writeFileSync(join(WORK, 'locales', `${code}.json`), `${JSON.stringify(catalog, null, 2)}\n`)
  }
  writeFileSync(join(WORK, 'codes.json'), JSON.stringify(codes))
  return { codes, keys: keys.length }
}

if (import.meta.main) {
  const { codes, keys } = generate(Number(process.argv[2] ?? 2))
  console.log(`bench/.work: ${keys} keys in ${codes.join(', ')}`)
}
