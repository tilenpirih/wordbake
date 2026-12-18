<script setup lang="ts">
// A Pinia store's getters translate too. This component also has its own <i18n> block (below): "Empty" the verb, on
// its button, where the catalogs have "Empty" the adjective. A component's block comes first, then the catalogs.
const basket = useBasketStore()
</script>

<template>
  <div class="card">
    <h2>{{ t('Basket') }}</h2>
    <p>{{ basket.summary }}</p>
    <button :disabled="!basket.apples" @click="basket.empty()">
      {{ t('Empty') }}
    </button>
  </div>
</template>

<!-- Scoped: its styles are named by a hash of the component's source, the same in the server's HTML and the browser's CSS. -->
<style scoped>
h2 {
  margin-top: 0;
}
</style>

<i18n lang="json">
{
  "en": {
    "Empty": "Empty"
  },
  "sl": {
    "Empty": "Izprazni"
  },
  "de": {
    "Empty": "Leeren"
  }
}
</i18n>
