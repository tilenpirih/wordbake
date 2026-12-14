// nuxt-module-build builds src/module and src/runtime; the CLI (wordbake extract) is one more entry. (unbuild reads
// this file; a plain object, as unbuild isn't a dependency of its own here.)
export default {
  entries: ['src/cli'],
}
