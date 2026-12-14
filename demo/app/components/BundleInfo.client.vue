<script setup lang="ts">
// Where this page's scripts came from: in a production build, those with words in them from /_nuxt/<code>/ (for every
// language but the default), the rest shared by all.
const { locale, locales } = useI18n()
const dev = import.meta.dev
const scripts = ref({ total: 0, own: 0, folder: '' })

onMounted(() => {
  const js = performance.getEntriesByType('resource').map(e => new URL(e.name).pathname).filter(p => p.endsWith('.js'))
  const folder = `/_nuxt/${locale.value}/`
  scripts.value = { total: js.length, own: js.filter(p => p.startsWith(folder)).length, folder }
})
</script>

<template>
  <p v-if="dev">
    {{ t('Dev mode: every language is in the scripts. Build it (pnpm dev:build, pnpm dev:preview) to see a page load only its own.') }}
  </p>
  <p v-else-if="locale === locales[0]?.code">
    {{ t('This page loaded {total} scripts, the default language\'s words written in.', { total: scripts.total }) }}
  </p>
  <p v-else>
    {{ t('This page loaded {total} scripts: {own} of them from {folder}, with this language\'s words written in, the rest shared by every language.', scripts) }}
  </p>
</template>
