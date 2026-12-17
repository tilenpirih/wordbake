# Working on wordbake

How to run it, change it, try it in another project and release it.

## What's where

```
src/              the package
  module.ts       the Nuxt module: options, auto-imports, the Vite plugins, the server's catalogs
  transform.ts    t('…') → __t('__WB_<id>__', …), in each file Vite loads
  specialize.ts   after the build: ids → words, a copy of the chunks per language
  extract.ts      what `wordbake extract` does to the catalogs
  cli.ts          the `wordbake` command
  options.ts      options and catalogs, shared by the module and the CLI
  runtime/        what runs in the app: t, useI18n, setLocale, <i18n-t>, the plugins, the server's t
    detect.ts     a visitor's language and where to send them, shared by the server, the app and static pages
    routing.ts    useLocalePath and the rest of @nuxtjs/i18n's routing composables; links.ts its two links
    server/       the request's language, the script tags, redirects, the server's t
demo/             a Nuxt app that uses the package from this folder
test/unit/        the transform, the format, detection, extract (plain node, fast)
test/e2e/         builds the demo in each rendering mode and checks what it serves (static.test.ts in Chromium),
                  runs it in nuxi dev (dev.test.ts), and the packed package in an app's node_modules, as npm installs
                  it, in dev and built (installed.test.ts: the demo links this folder, which hides what differs)
bench/            the benchmark (bench/README.md), its results in bench/results/
dist/             what the build makes, and what npm gets (not in git)
```

## Getting started

Node 26 (`nvm use`, from `.nvmrc`) and pnpm (`corepack enable` once; package.json says which pnpm).

```sh
pnpm install
pnpm dev          # the demo, on http://localhost:3000
```

Or from the demo's folder: `cd demo && pnpm dev`. Both do the same.

### What `pnpm dev` does

A Nuxt app finds a module through its `package.json`, which points at `dist/`. Normally `dist/` holds the built
package. `pnpm stub` (which `pnpm dev` runs first) writes small files into `dist/` that load `src/` directly instead,
and links `dist/runtime` to `src/runtime`. So there's no build step while you work:

- **A change in `src/runtime/`** (what runs in the page): the page reloads with it, as any file of the app does.
- **A change in the rest of `src/`** (the module, the transform: what runs while Nuxt builds): stop `pnpm dev` and
  start it again.

The demo depends on the package as `"wordbake": "workspace:*"`: pnpm links this folder into `demo/node_modules`.

### Seeing what production does

In dev, every language is in the scripts, so a change to a catalog shows without a rebuild. The split, a set of
scripts per language, happens only in a production build:

```sh
pnpm dev:build      # builds the demo
pnpm dev:preview    # serves it on http://localhost:3000
```

Switch the language and look at the browser's network tab: the scripts come from `/_nuxt/sl/` or `/_nuxt/de/`, all
but the one every language shares. The build's log says how many chunks it copied: "3 of 7 chunks have words or load
some: a copy of each for sl, de".

## Checks

```sh
pnpm test         # unit tests, a few seconds
pnpm test:e2e     # builds the demo four ways and checks what each serves, runs it in nuxi dev, then the packed
                  # package installed in an app, ~40 seconds;
                  # the static and SPA pages open in Chromium (playwright's, /usr/bin/chromium or CHROMIUM=…;
                  # skipped without one)
pnpm lint         # pnpm lint:fix fixes what it can
pnpm typecheck
pnpm bench        # the benchmark: Linux, Chromium, ~5 minutes (bench/README.md)
```

## Trying it in another project

Two ways, from that project's folder:

```sh
# 1. A link: the project uses this folder as it is. Run `pnpm stub` (or `pnpm build`) here first.
pnpm add link:../wordbake

# 2. The package exactly as npm would get it:
cd ../wordbake && pnpm pack        # builds dist/ and writes wordbake-0.1.0.tgz
cd -   && pnpm add ../wordbake/wordbake-0.1.0.tgz
```

The link is for working on both at once. The tarball is the test before publishing: if it works from the `.tgz`, it
works from npm. `pnpm pack` leaves a real build in `dist/`; `pnpm stub` (or `pnpm dev`) puts the stub back.

## Releasing

First a section for the version in [CHANGELOG.md](CHANGELOG.md), `## 0.2.0`, for the people who use the package:
what might need a change on their side, what's new, what's fixed. Commit it, then:

```sh
npm version minor          # 0.1.0 → 0.2.0 (patch: fixes, minor: features, major: breaking); commits and tags v0.2.0
git push --follow-tags
```

The tag starts [CI](.github/workflows/ci.yml): the checks, then `npm publish` from GitHub Actions, with
[provenance](https://docs.npmjs.com/generating-provenance-statements), then a GitHub release with the version's section
of CHANGELOG.md as its notes. No npm token is kept anywhere: npm trusts that one workflow (the package's settings on
npmjs.com → Trusted publishing: `tilenpirih/wordbake`, `ci.yml`). Renaming the workflow file breaks that, so change it
there too. If the tag doesn't match package.json's version, nothing is published.

`npm pack --dry-run` lists what would go up: only `dist/`, `package.json`, the README and the license (`files` in
package.json). Before 1.0, a minor version may break things; after it, only a major one should.
