<script setup lang="ts">
// <html lang dir>, and every language's URL of this page for search engines (hreflang, canonical).
useHead(useLocaleHead())
</script>

<template>
  <div class="page">
    <header>
      <nav>
        <nuxt-link-locale to="/">
          {{ t('Home') }}
        </nuxt-link-locale>
        <nuxt-link-locale to="/how-it-works">
          {{ t('How it works') }}
        </nuxt-link-locale>
      </nav>
      <language-switcher />
    </header>
    <main>
      <nuxt-page />
    </main>
    <footer>
      <bundle-info />
    </footer>
  </div>
</template>

<style>
body {
  margin: 0;
  font: 16px/1.5 system-ui, sans-serif;
  color: #1d2433;
  background: #f6f7f9;
}
.page {
  max-width: 44rem;
  margin: 0 auto;
  padding: 1.5rem;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}
nav {
  display: flex;
  gap: 1rem;
}
a {
  color: #2457c5;
}
.card {
  background: white;
  border: 1px solid #dde1e8;
  border-radius: 0.75rem;
  padding: 1rem 1.25rem;
  margin: 1rem 0;
}
footer {
  color: #5b6475;
  font-size: 0.875rem;
}
button,
select,
input {
  font: inherit;
}
</style>
