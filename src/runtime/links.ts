import type { PropType } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { defineComponent, h } from 'vue'
import { useRouter } from '#app'
import { NuxtLink } from '#components'
import { useLocalePath, useSwitchLocalePath } from './routing'

// @nuxtjs/i18n's two links. Every other attribute goes to the NuxtLink.

/** <NuxtLink> to `to` in the page's language (or `locale`'s). */
export const NuxtLinkLocale = defineComponent({
  name: 'NuxtLinkLocale',
  props: {
    to: { type: [String, Object] as PropType<RouteLocationRaw>, default: undefined },
    locale: { type: String, default: undefined },
  },
  setup(props, { slots }) {
    const localePath = useLocalePath()
    return () => h(NuxtLink, { to: props.to === undefined ? undefined : localePath(props.to, props.locale) }, slots)
  },
})

/** A link to this page in `locale`: a plain one, since the other language's page loads its own scripts. */
export const SwitchLocalePathLink = defineComponent({
  name: 'SwitchLocalePathLink',
  props: {
    locale: { type: String, required: true },
  },
  setup(props, { slots }) {
    const switchLocalePath = useSwitchLocalePath()
    const router = useRouter()
    return () => h(NuxtLink, { to: router.resolve(switchLocalePath(props.locale)).href, external: true }, slots)
  },
})
