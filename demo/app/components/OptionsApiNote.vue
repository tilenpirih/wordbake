<script lang="ts">
// Written the vue-i18n way, with the Options API: this.$t() is built in as t() is.
export default defineComponent({
  computed: {
    note() {
      return this.$t('A component written with the Options API translates with this.$t() too.')
    },
  },
})
</script>

<template>
  <p id="options-api">
    {{ note }}
  </p>
</template>
