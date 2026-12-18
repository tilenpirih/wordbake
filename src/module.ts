import type { NuxtModule, NuxtPage } from '@nuxt/schema'
import type { ModuleOptions } from './options.ts'
import type { Catalogs } from './transform.ts'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { addComponent, addImports, addPlugin, addServerHandler, addServerImports, addServerPlugin, addTemplate, addTypeTemplate, addVitePlugin, createResolver, defineNuxtModule, useLogger } from '@nuxt/kit'
import { flatten, readCatalogs, readJson, resolveOptions, serializeCatalog, TODO } from './options.ts'
import { pathIn } from './runtime/detect.ts'
import { specialize } from './specialize.ts'
import { registration, registrationId, RUNTIME, scan, transform } from './transform.ts'

export type { DetectBrowserLanguage, LocaleOption, ModuleOptions, Strategy } from './options.ts'

// Translations without a runtime library: every literal t('…') is resolved when the app is built (transform.ts), and
// the browser gets a bundle per language with the words written in (specialize.ts). A page loads its own language's
// words and none of another's: no catalog request, no message compiler, no composer per component. The server looks
// them up per request. The cost: keys must be string literals, and switching language loads the page again.
//
// A page's language is in its URL (/de/about: every page has a route per language, as @nuxtjs/i18n makes them) or,
// with strategy no_prefix, in a cookie and the browser's languages.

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
    const { codes, defaultLocale, locales, strategy, detect, fallbacks } = options
    const others = codes.filter(c => c !== defaultLocale)
    // The languages whose pages have /<code> in front of their path.
    const prefixed = strategy === 'no_prefix' ? [] : codes.filter(c => strategy !== 'prefix_except_default' || c !== defaultLocale)
    const { resolve } = createResolver(import.meta.url)
    const runtimeDir = resolve('./runtime')
    const root = nuxt.options.rootDir
    const roots = nuxt.options._layers.map(l => l.config.rootDir)
    const catalogFiles = roots.flatMap(r => codes.map(c => join(r, options.dir, `${c}.json`)))
    let cached: Catalogs | null = null
    const catalogs = (): Catalogs => cached ??= { codes, defaultLocale, fallbacks, shared: readCatalogs(roots, options) }
    // Named formats per language for n()/d(), the default language's under each (vue-i18n falls back to them too).
    const formatsOf = (code: string) => ({
      number: { ...options.numberFormats[defaultLocale], ...options.numberFormats[code] },
      datetime: { ...options.datetimeFormats[defaultLocale], ...options.datetimeFormats[code] },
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

    // The pages whose path differs per language (pages:resolved, below), once Nuxt has read them.
    const translated: Record<string, string>[] = []
    // What the app and the server both know.
    const shared = () => [
      `export const defaultLocale = ${JSON.stringify(defaultLocale)}`,
      `export const locales = ${JSON.stringify(locales)}`,
      `export const strategy = ${JSON.stringify(strategy)}`,
      `export const detect = ${JSON.stringify(detect)}`,
      `export const pages = ${JSON.stringify(translated)}`,
    ]
    const sharedTypes = [
      `export declare const defaultLocale: string`,
      `export declare const locales: { code: string, name: string, language: string, dir: 'ltr' | 'rtl' | 'auto' }[]`,
      `export declare const strategy: 'no_prefix' | 'prefix_except_default' | 'prefix' | 'prefix_and_default'`,
      `export declare const detect: import(${JSON.stringify(resolve('./options'))}).Detect`,
      `export declare const pages: Record<string, string>[]`,
    ]
    addTemplate({
      filename: 'wordbake.options.mjs',
      getContents: () => [...shared(), `export const baseUrl = ${JSON.stringify(options.baseUrl)}`].join('\n'),
    })
    addTemplate({
      filename: 'wordbake.options.d.mts',
      getContents: () => [...sharedTypes, `export declare const baseUrl: string`].join('\n'),
    })
    addTypeTemplate({
      filename: 'types/wordbake-server.d.ts',
      getContents: () => [
        `declare module '#wordbake/server' {`,
        ...sharedTypes.map(l => `  ${l.replace('export declare', 'export')}`),
        `  /** Per language, where a missing translation comes from. */`,
        `  export const fallbacks: Record<string, string[]>`,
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
        `  /** A language's named number and date formats (n(), d()). */`,
        `  export const formats: (code: string) => { number: Record<string, Intl.NumberFormatOptions>, datetime: Record<string, Intl.DateTimeFormatOptions> }`,
        `}`,
      ].join('\n'),
    })
    addTypeTemplate({
      filename: 'types/wordbake-hooks.d.ts',
      getContents: () => [
        `declare module '#app' {`,
        `  interface PageMeta {`,
        `    /** This page's path per language, without the prefix: { de: '/ueber-uns/[slug]' }. Read when the app is built. */`,
        `    i18n?: { paths?: Record<string, string> }`,
        `  }`,
        `  interface RuntimeNuxtHooks {`,
        `    /** Before setLocale loads the other language's page: change ctx.newLocale to go elsewhere. */`,
        `    'i18n:beforeLocaleSwitch': (ctx: { oldLocale: string, newLocale: string, initialSetup: boolean, context: import('#app').NuxtApp }) => void | Promise<void>`,
        `  }`,
        // The plugin's own type is lost when it's built (any), so what it provides is named here: useNuxtApp().$i18n.
        `  interface NuxtApp {`,
        `    $i18n: import(${JSON.stringify(resolve('./runtime/index'))}).I18n`,
        `  }`,
        `}`,
        // What the plugin puts on globalProperties, for the Options API's this.$t().
        `declare module 'vue' {`,
        `  interface ComponentCustomProperties {`,
        ...['$t', '$te', '$tm', '$rt', '$d', '$n'].map(n => `    ${n}: typeof import(${JSON.stringify(resolve('./runtime/index'))}).${n}`),
        `    $i18n: import(${JSON.stringify(resolve('./runtime/index'))}).I18n`,
        ...['$localePath', '$switchLocalePath', '$getRouteBaseName'].map(n => `    ${n}: typeof import(${JSON.stringify(resolve('./runtime/routing'))}).${n}`),
        `  }`,
        `}`,
        `export {}`,
      ].join('\n'),
    })

    nuxt.options.alias[RUNTIME] = resolve('./runtime/index')
    addImports(['useI18n', 't', '$t', 'te', '$te', 'tm', '$tm', 'rt', '$rt', '$d', '$n', 'setLocale'].map(name => ({ name, from: resolve('./runtime/index') })))
    addImports(['useLocalePath', 'useLocaleRoute', 'useSwitchLocalePath', 'useRouteBaseName', 'useLocaleHead', 'useBrowserLocale', 'useCookieLocale', 'useSetI18nParams', '$localePath', '$switchLocalePath', '$getRouteBaseName'].map(name => ({ name, from: resolve('./runtime/routing') })))
    addComponent({ name: 'I18nT', filePath: resolve('./runtime/I18nT') })
    addComponent({ name: 'NuxtLinkLocale', filePath: resolve('./runtime/links'), export: 'NuxtLinkLocale' })
    addComponent({ name: 'SwitchLocalePathLink', filePath: resolve('./runtime/links'), export: 'SwitchLocalePathLink' })
    addPlugin(resolve('./runtime/plugin'))

    // A route per language, as @nuxtjs/i18n names them: /de/about is `about___de`. Real routes, so everything Nuxt
    // does by path (its 404s, payloads, prerendering, route rules) sees the page. Once every module has added its own
    // pages (pages:extend), whatever their order in `modules`.
    if (prefixed.length) {
      // A page's path in a language, as @nuxtjs/i18n's `customRoutes: 'meta'` gives it:
      // definePageMeta({ i18n: { paths: { de: '/ueber-uns/[slug]' } } }), in Nuxt's file syntax or vue-router's.
      nuxt.options.experimental.extraPageMetaExtractionKeys = [...nuxt.options.experimental.extraPageMetaExtractionKeys ?? [], 'i18n']
      const own = (page: NuxtPage, code: string) => {
        const path = (page.meta?.i18n as { paths?: Record<string, string> } | undefined)?.paths?.[code]
        return path?.replace(/\[\[(\w+)\]\]/g, ':$1?').replace(/\[\.\.\.(\w+)\]/g, ':$1(.*)*').replace(/\[(\w+)\]/g, ':$1()') ?? page.path
      }
      nuxt.hook('pages:resolved', (pages) => {
        // The pages whose path differs per language, with their parents' paths, for pathIn (detect.ts): static ones
        // first, as the router ranks them.
        translated.length = 0
        const full = (parent: string, path: string) => path.startsWith('/') ? path : `${parent.replace(/\/$/, '')}/${path}`
        const collect = (page: NuxtPage, parents: Record<string, string>) => {
          const paths = Object.fromEntries(codes.map(c => [c, full(parents[c] ?? '', own(page, c))]))
          if (new Set(Object.values(paths)).size > 1)
            translated.push(paths)
          page.children?.forEach(c => collect(c, paths))
        }
        pages.forEach(p => collect(p, {}))
        translated.sort((a, b) => a[defaultLocale]!.split(':').length - b[defaultLocale]!.split(':').length || b[defaultLocale]!.length - a[defaultLocale]!.length)

        const prefix = (code: string, path: string) => `/${code}${path === '/' ? '' : path}`
        const localize = (page: NuxtPage, code: string, add: boolean, suffix: string, top: boolean): NuxtPage => {
          const path = own(page, code)
          return {
            ...page,
            name: page.name && `${page.name}___${code}${suffix}`,
            path: add && (top || path.startsWith('/')) ? prefix(code, path) : path,
            alias: add && page.alias ? [page.alias].flat().map(a => prefix(code, a)) : page.alias,
            meta: page.meta && { ...page.meta },
            children: page.children?.map(c => localize(c, code, add, suffix, false)),
          }
        }
        const all: NuxtPage[] = []
        for (const code of codes) {
          all.push(...pages.map(p => localize(p, code, prefixed.includes(code), '', true)))
          if (strategy === 'prefix_and_default' && code === defaultLocale)
            all.push(...pages.map(p => localize(p, code, false, '___default', true)))
        }
        pages.splice(0, pages.length, ...all)
      })
      // Every language's pages prerendered where the default's are (nuxi generate starts from /).
      nuxt.hook('prerender:routes', ({ routes }) => {
        for (const route of [...routes]) {
          if (route.startsWith('/') && !prefixed.some(c => route === `/${c}` || route.startsWith(`/${c}/`)))
            prefixed.forEach(c => routes.add(pathIn(route, c, { locales, defaultLocale, strategy, detect, pages: translated })))
        }
      })
      // With every page prefixed nuxi generate never asks for /: it's the page that sends visitors to theirs.
      if (strategy === 'prefix')
        nuxt.hook('nitro:init', nitro => void (nitro.options.static && nitro.options.prerender.routes.push('/')))
    }

    nuxt.hook('nitro:config', (nitro) => {
      // A route rule (prerender, swr, isr, ssr: false…) for a path is the rule of the same page in every language.
      const rules = nitro.routeRules ??= {}
      for (const [path, rule] of Object.entries({ ...rules })) {
        if (path.startsWith('/') && !prefixed.some(c => path === `/${c}` || path.startsWith(`/${c}/`)))
          prefixed.forEach(c => rules[`/${c}${path === '/' ? '' : path}`] ??= rule)
      }
      const prerendering = nitro.static || Object.values(rules).some(r => r.prerender)
      if (strategy === 'no_prefix' && nuxt.options.ssr && prerendering)
        logger.warn('Prerendered pages are written once, in the default language: with strategy no_prefix nothing picks another. Use a prefix strategy (the default) for nuxi generate and prerendered routes.')
    })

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
          const raw = readJson(file)
          const catalog = flatten(raw)
          const fresh = keys.filter(k => !(k in catalog))
          if (!fresh.length)
            continue
          for (const k of fresh)
            catalog[k] = code === defaultLocale ? k : TODO + k
          mkdirSync(dirname(file), { recursive: true })
          writeFileSync(file, serializeCatalog(catalog, raw))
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
    // A file of the project's, as it's written: not a part of one (`X.vue?vue&type=script`, compiled already), nor
    // one imported as something else (`?raw`).
    const inProject = (id: string) => /\.(?:vue|[cm]?[jt]s|[jt]sx)$/.test(id) && !id.includes('?') && !id.startsWith(buildDir) && !id.startsWith(runtimeDir)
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
        // The browser's build has the words written in (specialize.ts): its registrations are empty.
        if (id.startsWith('\0virtual:wordbake/'))
          return !loadOptions?.ssr && !serve ? '' : registrations.get(id.slice(1)) ?? ''
        if (id === '\0virtual:wordbake-data') {
          // A browser bundle is written once per language (specialize.ts): its language's data, and no other's.
          if (!loadOptions?.ssr && !serve)
            return `export const bundleLocale = JSON.parse("__WB_J_locale__")\nconst f = JSON.parse("__WB_J_formats__")\nexport const formats = () => f\n`
          return `export const bundleLocale = null\nconst all = ${JSON.stringify(Object.fromEntries(codes.map(c => [c, formatsOf(c)])))}\nexport const formats = code => all[code] ?? all[${JSON.stringify(defaultLocale)}]\n`
        }
      },
      watchChange(id) {
        if (catalogFiles.includes(id))
          cached = null
      },
      transform(code, id) {
        if (!inProject(id))
          return
        if (serve)
          catalogFiles.forEach(f => this.addWatchFile(f))
        if (!warned.has(id) && scan(code, id.endsWith('.vue')).calls.some(c => c.key === undefined)) {
          warned.add(id)
          this.warn(`${relative(root, id)}: t() with a key that isn't a string literal shows that key untranslated in production`)
        }
        // The registration's import goes into every build, the browser's too (where it loads empty): @vitejs/plugin-vue
        // names a component's scoped styles by a hash of its source, which has to be the same for the server's HTML
        // and the browser's CSS.
        const done = transform(code, id, catalogs(), true)
        if (!done)
          return
        for (const [msg, texts] of Object.entries(done.messages))
          messages.set(msg, texts)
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
          const done = specialize(chunks, assets, messages, { locale: codes, formats: codes.map(formatsOf) }, codes, defaultLocale)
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
    if (prefixed.length)
      addServerHandler({ middleware: true, handler: resolve('./runtime/server/redirect') })
    addServerImports(['t', 'withLocale', 'getLocale', 'useTranslation'].map(name => ({ name, from: resolve('./runtime/server/utils') })))
    nuxt.hook('nitro:config', (nitro) => {
      // useEvent() during a request: the server's t() answers in the asker's language.
      nitro.experimental = { ...nitro.experimental, asyncContext: true } as typeof nitro.experimental
      // Bundled with the server, not imported from node_modules: Node can't resolve `#wordbake/server`, only Nitro can.
      // Nuxt hands Nitro only build.transpile's strings, not the pattern above, so in dev an installed wordbake was left
      // external. A function: Nitro ranks a RegExp or a path by its length, and Nuxt's node_modules pattern can win.
      // (Typed by hand: Nuxt's fallback type for Nitro's config hasn't `externals`.)
      const externals = (nitro as typeof nitro & { externals?: { inline?: unknown[] } }).externals ??= {}
      externals.inline = [...(externals.inline ?? []), (id: string) => id.startsWith(runtimeDir)]
      nitro.virtual = {
        ...nitro.virtual,
        '#wordbake/server': () => {
          const head = [...shared(), `export const fallbacks = ${JSON.stringify(fallbacks)}`]
          // Dev's bundle isn't written per language, and its catalogs change as you work: read them as they do.
          if (nuxt.options.dev) {
            return [
              ...head,
              `export const localized = { locales: [], files: [] }`,
              `import { readFileSync, statSync } from 'node:fs'`,
              `const roots = ${JSON.stringify(roots)}, dir = ${JSON.stringify(options.dir)}`,
              `const file = (r, code) => r + '/' + dir + '/' + code + '.json'`,
              `const read = f => { try { return JSON.parse(readFileSync(f, 'utf8')) } catch { return {} } }`,
              `const flatten = (v, p = '', out = {}) => { if (typeof v === 'string') out[p] = v; else if (v && typeof v === 'object') for (const [k, c] of Object.entries(v)) flatten(c, p ? p + '.' + k : k, out); return out }`,
              `const ok = v => typeof v === 'string' && v !== '' && !v.startsWith(${JSON.stringify(TODO)})`,
              `const stamp = () => roots.flatMap(r => locales.map(l => { try { return statSync(file(r, l.code)).mtimeMs } catch { return 0 } })).join()`,
              `let seen, cache`,
              `export function catalogs() {`,
              `  const now = stamp()`,
              `  if (now !== seen) {`,
              `    seen = now`,
              `    cache = Object.fromEntries(locales.map(l => {`,
              `      const merged = {}`,
              `      for (const r of roots) for (const [k, v] of Object.entries(flatten(read(file(r, l.code))))) if (!(k in merged) || (!ok(merged[k]) && ok(v))) merged[k] = v`,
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
