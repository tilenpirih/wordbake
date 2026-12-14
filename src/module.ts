import type { NuxtModule } from '@nuxt/schema'
import type { ModuleOptions } from './options.ts'
import type { Catalogs } from './transform.ts'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { addComponent, addImports, addPlugin, addServerImports, addServerPlugin, addTemplate, addTypeTemplate, addVitePlugin, createResolver, defineNuxtModule, directoryToURL, hasNuxtModule, tryImportModule, useLogger } from '@nuxt/kit'
import { readCatalogs, readJson, resolveOptions, serializeCatalog, TODO } from './options.ts'
import { specialize } from './specialize.ts'
import { DYNAMIC, registration, registrationId, RUNTIME, scannable, transform } from './transform.ts'

export type { LocaleOption, ModuleOptions } from './options.ts'

// Translations without a runtime library: every literal t('…') is resolved when the app is built (transform.ts), and
// the browser gets a bundle per language with the words written in (specialize.ts). A page loads its own language's
// words and none of another's: no catalog request, no message compiler, no composer per component. The server looks
// them up per request. The cost: keys must be string literals, and switching language reloads the page.

type VitePlugin = Extract<Parameters<typeof addVitePlugin>[0], { name: string }>

const module: NuxtModule<ModuleOptions> = defineNuxtModule<ModuleOptions>({
  meta: {
    name: 'wordbake',
    configKey: 'wordbake',
    compatibility: { nuxt: '>=4.0.0' },
  },
  async setup(raw, nuxt) {
    const logger = useLogger('wordbake')
    const options = resolveOptions(raw)
    const { codes, defaultLocale, locales } = options
    const others = codes.filter(c => c !== defaultLocale)
    const { resolve } = createResolver(import.meta.url)
    const runtimeDir = resolve('./runtime')
    const root = nuxt.options.rootDir
    const roots = nuxt.options._layers.map(l => l.config.rootDir)
    const catalogFiles = roots.flatMap(r => codes.map(c => join(r, options.dir, `${c}.json`)))
    let cached: Catalogs | null = null
    const catalogs = (): Catalogs => cached ??= { codes, defaultLocale, shared: readCatalogs(roots, options) }

    // Vuetify's own labels ("Close", "No data available") per language, with vuetify-nuxt-module. A language Vuetify
    // hasn't got shows them in English.
    let withVuetify: string[] = []
    let vuetify: Record<string, unknown> = {}
    nuxt.hook('modules:done', async () => {
      if (!hasNuxtModule('vuetify-nuxt-module'))
        return
      vuetify = await tryImportModule<Record<string, unknown>>('vuetify/locale', { url: directoryToURL(root) }) ?? {}
      withVuetify = others.filter(c => vuetify[c])
    })

    // Nuxt puts a module's package in build.transpile, as a pattern that matches anything with its name in the path:
    // in this package's own repo (…/wordbake/demo), every dependency of the demo, which dev SSR would then run through
    // Vite (some twice). Only the runtime needs it. The pattern also matches the bare name, so Nuxt doesn't add it back.
    nuxt.hook('modules:done', () => {
      const transpile = nuxt.options.build.transpile
      for (let i = transpile.length - 1; i >= 0; i--) {
        if (transpile[i] === 'wordbake' || transpile[i] === resolve('..'))
          transpile.splice(i, 1)
      }
      transpile.push(new RegExp(`^wordbake$|^${runtimeDir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
    })

    addTemplate({
      filename: 'wordbake.options.mjs',
      getContents: () => [
        `export const defaultLocale = ${JSON.stringify(defaultLocale)}`,
        `export const locales = ${JSON.stringify(locales)}`,
        `export const cookie = ${JSON.stringify(options.cookie)}`,
      ].join('\n'),
    })
    addTemplate({
      filename: 'wordbake.options.d.mts',
      getContents: () => [
        `export declare const defaultLocale: string`,
        `export declare const locales: { code: string, name: string, language: string }[]`,
        `export declare const cookie: string`,
      ].join('\n'),
    })
    addTypeTemplate({
      filename: 'types/wordbake-server.d.ts',
      getContents: () => [
        `declare module '#wordbake/server' {`,
        `  export const defaultLocale: string`,
        `  export const locales: { code: string, name: string, language: string }[]`,
        `  export const cookie: string`,
        `  /** Which chunks of the client build have a copy per language, and for which languages. */`,
        `  export const localized: { locales: string[], files: string[] }`,
        `  export function catalogs(): Record<string, Record<string, string>>`,
        `}`,
      ].join('\n'),
    }, { nuxt: true, nitro: true })
    addTypeTemplate({
      filename: 'types/wordbake.d.ts',
      getContents: () => [
        `declare module 'virtual:wordbake-data' {`,
        `  /** The language this browser bundle was written in; null on the server and in dev. */`,
        `  export const bundleLocale: string | null`,
        `  /** Vuetify's messages for the language, as its locale.messages wants them. */`,
        `  export const vuetifyMessages: (code: string) => Record<string, any>`,
        `}`,
      ].join('\n'),
    })
    nuxt.options.alias[RUNTIME] = resolve('./runtime/index')
    addImports(['useI18n', 't', '$t', 'setLocale'].map(name => ({ name, from: resolve('./runtime/index') })))
    addComponent({ name: 'I18nT', filePath: resolve('./runtime/I18nT') })
    addPlugin(resolve('./runtime/plugin'))

    // In dev, a key you've just written lands in the catalogs, to translate there (`wordbake extract` also tidies up).
    const pending = new Set<string>()
    let timer: ReturnType<typeof setTimeout> | undefined
    const addKeys = (keys: string[]) => {
      keys.forEach(k => pending.add(k))
      clearTimeout(timer)
      timer = setTimeout(() => {
        const keys = [...pending]
        pending.clear()
        let added = 0
        for (const code of codes) {
          const file = join(root, options.dir, `${code}.json`)
          const catalog = readJson(file)
          const fresh = keys.filter(k => !(k in catalog))
          if (!fresh.length)
            continue
          for (const k of fresh)
            catalog[k] = code === defaultLocale ? k : TODO + k
          mkdirSync(dirname(file), { recursive: true })
          writeFileSync(file, serializeCatalog(catalog))
          added = Math.max(added, fresh.length)
        }
        if (added)
          logger.info(`Added ${added} key(s) to ${relative(root, join(root, options.dir))}/: ${keys.map(k => JSON.stringify(k)).join(', ')}`)
      }, 200)
    }

    const messages = new Map<string, string[]>()
    const registrations = new Map<string, string>()
    const warned = new Set<string>()
    const buildDir = `${nuxt.options.buildDir}/`
    const inProject = (id: string) => /\.(?:vue|[cm]?[jt]s|[jt]sx)$/.test(id) && !id.startsWith(buildDir) && !id.startsWith(runtimeDir)
      && roots.some(r => id.startsWith(`${r.replace(/\/$/, '')}/`) && !id.slice(r.length).includes('/node_modules/'))
    let serve = false
    const transformer: VitePlugin = {
      name: 'wordbake:transform',
      enforce: 'pre',
      configResolved(c) {
        serve = c.command === 'serve'
      },
      // The catalogs' folders, not only the files (addWatchFile, below): they're outside Vite's root (app/), so Vite
      // would watch each file by itself, and an editor that saves by renaming a new file over it ends that watch.
      configureServer(server) {
        server.watcher.add(roots.map(r => join(r, options.dir)))
      },
      resolveId(id) {
        if (id.startsWith('virtual:wordbake'))
          return `\0${id}`
      },
      load(id, loadOptions) {
        if (id.startsWith('\0virtual:wordbake/'))
          return registrations.get(id.slice(1)) ?? ''
        if (id === '\0virtual:wordbake-data') {
          if (!loadOptions?.ssr && !serve)
            return `export const bundleLocale = JSON.parse("__WB_J_locale__")\nexport const vuetifyMessages = () => JSON.parse("__WB_J_vuetify__")\n`
          if (!withVuetify.length)
            return `export const bundleLocale = null\nexport const vuetifyMessages = () => ({})\n`
          return [
            `import { ${withVuetify.join(', ')} } from 'vuetify/locale'`,
            `const all = { ${withVuetify.join(', ')} }`,
            `export const bundleLocale = null`,
            `export const vuetifyMessages = code => code in all ? { [code]: all[code] } : {}`,
          ].join('\n')
        }
      },
      watchChange(id) {
        if (catalogFiles.includes(id))
          cached = null
      },
      transform(code, id, transformOptions) {
        if (!inProject(id))
          return
        if (serve)
          catalogFiles.forEach(f => this.addWatchFile(f))
        if (!warned.has(id) && DYNAMIC.test(scannable(code))) {
          warned.add(id)
          this.warn(`${relative(root, id)}: t() with a key that isn't a string literal shows that key untranslated in production`)
        }
        const register = !!transformOptions?.ssr || serve
        const done = transform(code, id, catalogs(), register)
        if (!done)
          return
        for (const [msg, texts] of Object.entries(done.messages))
          messages.set(msg, texts)
        if (register)
          registrations.set(registrationId(id, done.messages), registration(done.messages))
        if (serve && options.autoExtract && done.missing.length)
          addKeys(done.missing)
        return { code: done.code, map: done.map }
      },
    }
    addVitePlugin(transformer)

    // The client build, once per language.
    const manifest = join(nuxt.options.buildDir, 'wordbake-localized.json')
    // The modules no words can be reached from (none in them, none in what they import): those the entry loads get a
    // chunk of their own, which every language shares. Otherwise Nuxt puts them in the entry with app.vue's words,
    // and each language's copy of the entry carries Vue and the rest along.
    const wordless = new Set<string>()
    addVitePlugin({
      name: 'wordbake:specialize',
      apply: 'build',
      enforce: 'post',
      buildEnd() {
        wordless.clear()
        const ids = [...this.getModuleIds()]
        const words = new Set<string>()
        const queue = ids.filter(id => /__WB_(?:[0-9a-f]{10}|J_\w+)__/.test(this.getModuleInfo(id)?.code ?? ''))
        while (queue.length) {
          const id = queue.pop()!
          const info = !words.has(id) && this.getModuleInfo(id)
          if (info) {
            words.add(id)
            queue.push(...info.importers, ...info.dynamicImporters)
          }
        }
        for (const id of ids) {
          if (!words.has(id))
            wordless.add(id)
        }
      },
      // Added to Nuxt's own groups (nuxt:client-chunks), ahead of them; an app that splits its chunks its own way
      // keeps its way.
      outputOptions(output) {
        const split = output.codeSplitting
        if (typeof split !== 'object' || !split.groups?.some(g => g.name === 'entry'))
          return
        return { ...output, codeSplitting: { ...split, groups: [{ name: 'wordless', tags: ['$initial'], test: (id: string) => wordless.has(id), priority: 1 }, ...split.groups] } }
      },
      // After Vite's own (vite:build-import-analysis), which writes each dynamic import's preload list into the code.
      generateBundle: {
        order: 'post',
        handler(_, bundle) {
          const chunks: Record<string, string> = {}
          const assets: string[] = []
          for (const [f, out] of Object.entries(bundle)) {
            if (out.type === 'chunk')
              chunks[f] = out.code
            else assets.push(f)
          }
          const data = {
            locale: codes,
            vuetify: codes.map(c => (withVuetify.includes(c) ? { [c]: vuetify[c] } : {})),
          }
          const done = specialize(chunks, assets, messages, data, codes, defaultLocale)
          for (const [f, code] of Object.entries(done.code))
            (bundle[f] as { code: string }).code = code
          for (const [fileName, source] of Object.entries(done.copies))
            this.emitFile({ type: 'asset', fileName, source })
          mkdirSync(dirname(manifest), { recursive: true })
          writeFileSync(manifest, JSON.stringify({ locales: others, files: done.localized }))
          if (done.localized.length)
            logger.success(`${done.localized.length} of ${Object.keys(chunks).length} chunks have words or load some: a copy of each for ${others.join(', ') || 'no other language'}`)
        },
      },
    }, { server: false })

    addServerPlugin(resolve('./runtime/server/plugin'))
    addServerImports(['t', 'withLocale', 'getLocale'].map(name => ({ name, from: resolve('./runtime/server/utils') })))
    nuxt.hook('nitro:config', (nitro) => {
      // useEvent() during a request: the server's t() answers in the asker's language.
      nitro.experimental = { ...nitro.experimental, asyncContext: true } as typeof nitro.experimental
      nitro.virtual = {
        ...nitro.virtual,
        '#wordbake/server': () => {
          const head = [
            `export const defaultLocale = ${JSON.stringify(defaultLocale)}`,
            `export const locales = ${JSON.stringify(locales)}`,
            `export const cookie = ${JSON.stringify(options.cookie)}`,
          ]
          // Dev's bundle isn't written per language, and its catalogs change as you work: read them as they do.
          if (nuxt.options.dev) {
            return [
              ...head,
              `export const localized = { locales: [], files: [] }`,
              `import { readFileSync, statSync } from 'node:fs'`,
              `const roots = ${JSON.stringify(roots)}, dir = ${JSON.stringify(options.dir)}`,
              `const file = (r, code) => r + '/' + dir + '/' + code + '.json'`,
              `const read = f => { try { return JSON.parse(readFileSync(f, 'utf8')) } catch { return {} } }`,
              `const ok = v => typeof v === 'string' && v !== '' && !v.startsWith(${JSON.stringify(TODO)})`,
              `const stamp = () => roots.flatMap(r => locales.map(l => { try { return statSync(file(r, l.code)).mtimeMs } catch { return 0 } })).join()`,
              `let seen, cache`,
              `export function catalogs() {`,
              `  const now = stamp()`,
              `  if (now !== seen) {`,
              `    seen = now`,
              `    cache = Object.fromEntries(locales.map(l => {`,
              `      const merged = {}`,
              `      for (const r of roots) for (const [k, v] of Object.entries(read(file(r, l.code)))) if (!(k in merged) || (!ok(merged[k]) && ok(v))) merged[k] = v`,
              `      return [l.code, merged]`,
              `    }))`,
              `  }`,
              `  return cache`,
              `}`,
            ].join('\n')
          }
          let localized = '{ locales: [], files: [] }'
          try {
            localized = readFileSync(manifest, 'utf8')
          }
          catch {}
          return [...head, `export const localized = ${localized}`, `const all = ${JSON.stringify(catalogs().shared)}`, `export const catalogs = () => all`].join('\n')
        },
      }
    })
  },
})

export default module
