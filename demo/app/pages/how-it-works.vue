<script setup lang="ts">
useHead({ title: () => t('How it works') })
</script>

<template>
  <section>
    <h1>{{ t('How it works') }}</h1>
    <ol>
      <li>{{ t('When the app is built, every t() with a literal key becomes an id.') }}</li>
      <li>{{ t('After the build, the ids in the browser\'s scripts become the words: in place for the default language, in a copy per language for the others, of only the scripts that have words in them.') }}</li>
      <li>{{ t('The page\'s language is in its URL (/sl/, /de/), and the server points the page at its copy.') }}</li>
      <li>{{ t('Server code (API routes, emails) translates with the same t(), in the language of the request.') }}</li>
    </ol>
    <p>{{ t('Switching language reloads the page, which then loads the other language\'s scripts.') }}</p>
    <p>{{ t('Questions? Write to hello{\'@\'}example.com.') }}</p>
    <options-api-note />
  </section>
</template>
