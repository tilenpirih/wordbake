import { defineStore } from 'pinia'

// A Pinia store: t() works in getters and actions like anywhere else.
export const useBasketStore = defineStore('basket', {
  state: () => ({ apples: 1 }),
  getters: {
    summary: state => state.apples
      ? t('There is {count} apple in the basket. | There are {count} apples in the basket.', { count: state.apples })
      : t('Empty'),
  },
  actions: {
    add() {
      this.apples++
    },
    empty() {
      this.apples = 0
    },
  },
})
