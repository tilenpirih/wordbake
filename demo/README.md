# The demo

A small Nuxt app that uses wordbake from this repository, in English, Slovenian and German.

```sh
pnpm install     # once, in the repository's root or here
pnpm dev         # http://localhost:3000
```

## Things to try

- **Switch the language** in the menu at the top. The choice goes in a cookie, and the page reloads in that language.
  Without a cookie, the browser's languages decide.
- **Edit a translation** in `i18n/locales/sl.json` and reload: it's there without a restart.
- **Write new text.** Add `<p>{{ t('Something new') }}</p>` to `app/pages/index.vue` and save. The key appears in
  all three catalogs, in `sl.json` and `de.json` as `TODO_TRANSLATION: Something new`, and the page shows the English
  until you translate it.
- **Tidy the catalogs.** Remove that line again and run `pnpm extract`: keys nothing uses any more are taken out.
  `pnpm extract --check` fails while anything is untranslated, for CI.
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
| `app/pages/index.vue` | `t()` in a template and in `useHead`, values, plurals, `<i18n-t>` with a link inside |
| `app/components/BasketCard.vue` | an `<i18n>` block: "Empty" the verb, where the catalogs have the adjective |
| `app/composables/useGreeting.ts` | `t()` in a composable |
| `app/stores/basket.ts` | `t()` in a Pinia getter, with Slovenian's four plural forms |
| `app/utils/status.ts` | `t()` in a plain function |
| `app/components/LanguageSwitcher.vue` | `useI18n()`: `locale`, `locales`, `setLocale` |
| `server/api/hello.get.ts` | `t()` and `getLocale()` on the server |
| `i18n/locales/*.json` | the catalogs |

Changes to the package itself (`../src`) show up here too: see [DEVELOPING.md](../DEVELOPING.md).
