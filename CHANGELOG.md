# Changelog

## 0.2.3

### Added

- A page can have its own path in each language, as with @nuxtjs/i18n's `customRoutes: 'meta'`:
  `definePageMeta({ i18n: { paths: { de: '/ueber-uns', sl: '/o-nas' } } })`. Links, the language switch, hreflang,
  redirects and prerendering use each language's path.

### Fixed

- A component's scoped styles (`<style scoped>`) didn't apply to the page the server rendered when the component had
  words and the app doesn't inline its styles (`features.inlineStyles: false`): @vitejs/plugin-vue names scoped styles
  by a hash of the component's source, and wordbake gave the server's build a line the browser's didn't have. The
  server's HTML had one `data-v-` id, the browser's CSS another. Both builds get the same source now.
- A `{{` in a component's `<script>` (an object in a template string, `` `${{ low: t('Low') }[level]}` ``) hid the
  template's `t()` calls up to its first `}}`: they weren't built in, so the page showed their keys, and
  `wordbake extract` removed them from the catalogs. A `<!--` in a script string did the same to a template comment.
- `useLocalePath()`'s function failed the page with `NUXT_E1001` in a `useHead()` getter (structured data, a link
  built in a computed): the server reads those after the page has rendered, where it asked for the router. The
  composables (`useLocalePath`, `useLocaleRoute`, `useSwitchLocalePath`, `useRouteBaseName`) now take the router and the
  route when they're called, as @nuxtjs/i18n's do.
- An error page (a 404, a page's `showError`) in a language other than the default loaded the default language's
  scripts: Nuxt renders it with a request of its own, to `/__nuxt_error`, whose path has no language. The browser then
  logged "the page says de, its scripts are in en" and a hydration mismatch. Its language and scripts are the page's
  now, and the error render is never redirected.
- `useNuxtApp().$i18n` and `$i18n` in templates were `unknown` to TypeScript; they're `useI18n()`'s type now.

## 0.2.2

### Fixed

- `nuxi dev` answered every request with `Package import specifier "#wordbake/server" is not defined` when wordbake
  was installed from npm (every version so far). Nuxt passes only the text entries of `build.transpile` on to Nitro,
  not the pattern wordbake puts there, so dev left wordbake's server code in node_modules, where Node can't resolve
  `#wordbake/server`. Built apps were fine. If you worked around it with `nitro.externals.inline`, you can remove that.

### Docs

- A library that learns a language from a bare import (`import 'dayjs/locale/de'`) needs it in
  `nitro.moduleSideEffects`, or the built server renders the default language (README, "Other libraries' words").

## 0.2.1

### Fixed

- `nuxi build` failed on Nuxt 4.0 to 4.5 with `"useRequestHeader" is not exported by "nuxt/dist/app/index.js"`.
- vue-i18n's `no apples | one apple | {count} apples` picked the wrong form for every count. A message with one form
  more than its language has now takes the first for 0, as vue-i18n does. Messages that worked before are unchanged:
  that last form was never reached.

## 0.2.0

### Might need a change on your side

- **A locale that `Intl` can't use now fails the build**, with a message that says what to write. A code like
  `en_US` needs a BCP 47 `language`: `{ code: 'en_US', language: 'en-US' }`. Before, `t()` with a count threw at
  run time. A code may only have letters, digits, `-` and `_`, and a code listed twice is an error.
- **Plural forms follow the locale's `language`**, as the README always said, not its code. Nothing changes unless
  the two differ (`{ code: 'ua', language: 'uk' }` now gets Ukrainian plural forms).
- **`tg('…')` is no longer translated.** It was never documented or imported, but the build rewrote any function
  of that name.

### New

- `this.$t('…')` in components written with the Options API, and `nuxtApp.$i18n.t('…')`, are translated as `t()`
  is (also `$te`, `$tm`). `this.$t` and the other `$` helpers are typed.
- `` t(`Hello`) ``: a template literal without `${}` is a key.
- `{'|'}` writes a `|` that isn't a plural form: `t("Pricing {'|'} Acme")`.
- `<i18n locale="de">` blocks (one language per block, as vue-i18n allows), and several blocks in one component.
  `wordbake extract` joins them into one. A YAML block gives a clear error.
- `wordbake extract --strict`: also fails while anything is untranslated. `--check` alone fails only when the
  catalogs are out of date.
- `wordbake extract` reads options given inline, `modules: [['wordbake', { … }]]`.

### Fixed

- A component with a plain `<script>` (no `setup`) that used `t()` broke `nuxi build` with "Multiple conflicting
  contents for sourcemap source".
- A `/*` in a string or an attribute (`accept="image/*"`, `import.meta.glob('./*.json')`) was taken for the start
  of a comment: every `t()` after it stayed untranslated, and `wordbake extract` removed those keys' translations.
- `t('status.' + s)` was taken as the key `status.`: dev and the server showed `__WB_…__open`, and the key went into
  the catalogs. It's now left alone, with the warning a key that isn't a literal gets.
- `t('…')` written as text in a template (`<p>Call t('Hi')</p>`) or inside a string was rewritten, which broke
  hydration. A call now counts only where it's code: `{{ }}`, directives and `<script>`, not comments, strings,
  regexes or a template's text.
- Vue's compiled parts of a component (`X.vue?vue&type=script`) and `?raw` imports went through the transform a
  second time, with false warnings.
- `event.context.locale` set by the app to something that isn't a locale (`?lang=en_US`) could fail the request.
  It's ignored, and the visitor's language is used.
- Pages that modules listed after wordbake add were left without a route per language.
- `wordbake extract --help` ran the extraction, and `--cwd` without a folder crashed.
- A locale whose code `Intl` doesn't know is named by its `language` (`cn` with `zh-CN`: 中文（中国）).

## 0.1.1

- Published from CI through npm's trusted publishing. No change to the package.

## 0.1.0

- The first release.
