# The demo

A small Nuxt app that uses wordbake from this repository, in English, Slovenian and German.

```sh
pnpm install     # once, in the repository's root or here
pnpm dev         # http://localhost:3000
```

## Things to try

- **Switch the language** in the menu at the top: the page loads at its URL in that language (`/sl`, `/de/how-it-works`).
  Open `/` in a browser that prefers Slovenian or German and you're sent to `/sl` or `/de`, once: the cookie then
  remembers. The links in the menu stay in the page's language without a reload.
- **Edit a translation** in `i18n/locales/sl.json` and reload: it's there without a restart.
- **Write new text.** Add `<p>{{ t('Something new') }}</p>` to `app/pages/index.vue` and save. The key appears in
  all three catalogs, in `sl.json` and `de.json` as `TODO_TRANSLATION: Something new`, and the page shows the English
  until you translate it.
- **Tidy the catalogs.** Remove that line again and run `pnpm extract`: keys nothing uses any more are taken out.
  `pnpm extract --check` fails while the catalogs are out of date, for CI; with `--strict` also while anything is
  untranslated.
- **See the production build.** In dev every language is in the scripts. Build it and serve it:

  ```sh
  pnpm build
  pnpm preview     # http://localhost:3000
  ```

  In the browser's network tab, a Slovenian page loads its scripts from `/_nuxt/sl/`, and the footer counts them.
  Search those scripts for "Add an apple" or "Einen Apfel": they aren't there.

## Where the text is

| File | What it shows |
|---|---|
| `app/pages/index.vue` | `t()` in a template and in `useHead`, values, plurals, `<i18n-t>` with a link inside, `$n` and `$d` |
| `app/components/BasketCard.vue` | an `<i18n>` block: "Empty" the verb, where the catalogs have the adjective |
| `app/composables/useGreeting.ts` | `t()` in a composable |
| `app/stores/basket.ts` | `t()` in a Pinia getter, with Slovenian's four plural forms |
| `app/utils/status.ts` | `t()` in a plain function |
| `app/app.vue` | `<NuxtLinkLocale>`, and `useLocaleHead()` for hreflang and the canonical URL |
| `app/components/LanguageSwitcher.vue` | `useI18n()`: `locale`, `locales`, `setLocale` |
| `app/components/OptionsApiNote.vue` | `this.$t()` in a component written with the Options API |
| `server/api/hello.get.ts` | `t()` and `getLocale()` on the server |
| `server/middleware/locale.ts` | the app choosing the visitor's language (`?lang=sl`): `event.context.locale` |
| `i18n/locales/*.json` | the catalogs |

`nuxt.config.ts` also has the other ways to render it, which the e2e tests build: `pnpm exec nuxi build --envName
no-prefix` (the language in a cookie), `pnpm exec nuxi generate --envName static` (every page written ahead of time),
`--envName prefix` (the same with every language prefixed, / only a redirect, under `/base/`) and `--envName spa` (`ssr: false`). Each builds into its own `.output-<name>`.

Changes to the package itself (`../src`) show up here too: see [DEVELOPING.md](../DEVELOPING.md).
