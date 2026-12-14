<script setup lang="ts">
// Every t('…') here is replaced by its text when the app is built: the Slovenian page's scripts have the Slovenian
// words written in, and nothing of the German or English ones.
const name = ref('Ana')
const greeting = useGreeting()
const basket = useBasketStore()
const { data: server } = await useFetch('/api/hello')

useHead({ title: () => t('Wordbake demo') })
</script>

<template>
  <section>
    <h1>{{ t('Hello, {name}!', { name }) }}</h1>
    <p>{{ greeting }}</p>
    <label>
      {{ t('Your name') }}
      <input v-model="name">
    </label>

    <div class="card">
      <h2>{{ t('Plurals, by each language\'s own rules') }}</h2>
      <p>{{ t('{count} apple | {count} apples', { count: basket.apples }) }}</p>
      <p>{{ basket.summary }}</p>
      <button @click="basket.add()">
        {{ t('Add an apple') }}
      </button>
    </div>

    <basket-card />

    <div class="card">
      <h2>{{ t('A sentence with a link in it') }}</h2>
      <i18n-t keypath="Read {page} to see what the build does with these words." tag="p">
        <template #page>
          <nuxt-link-locale to="/how-it-works">
            {{ t('how it works') }}
          </nuxt-link-locale>
        </template>
      </i18n-t>
    </div>

    <div class="card">
      <h2>{{ t('Numbers and dates') }}</h2>
      <p>{{ $n(1234567.5) }} · {{ $d(Date.UTC(2026, 11, 14), { dateStyle: 'long', timeZone: 'UTC' }) }}</p>
    </div>

    <div class="card">
      <h2>{{ t('From the server') }}</h2>
      <p>{{ server?.message }}</p>
      <p>{{ t('Issue #{number} is {status}.', { number: 12, status: statusLabel('open') }) }}</p>
    </div>
  </section>
</template>
