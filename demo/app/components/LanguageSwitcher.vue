<script setup lang="ts">
// setLocale keeps the choice in a cookie and reloads the page: the server then sends that language's scripts.
const { locale, locales, setLocale } = useI18n()
</script>

<template>
  <label>
    {{ t('Language') }}
    <select :value="locale" @change="setLocale(($event.target as HTMLSelectElement).value)">
      <option v-for="l in locales" :key="l.code" :value="l.code" :lang="l.language">
        {{ l.name }}
      </option>
    </select>
  </label>
</template>
