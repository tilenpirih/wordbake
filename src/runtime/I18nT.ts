import { defineComponent, Fragment, h } from 'vue'
import { format } from './format'
import { currentLanguage } from './index'

// <i18n-t keypath="…">: a sentence with components in it, each `{name}` filled by the slot of that name. The build has
// already turned keypath into the message itself (in this page's language), plural forms and all.
export default defineComponent({
  name: 'I18nT',
  props: {
    keypath: { type: String, required: true },
    plural: { type: [Number, String], default: undefined },
    tag: { type: String, default: undefined },
    // vue-i18n's; every message is global here.
    scope: { type: String, default: undefined },
  },
  setup(props, { slots }) {
    return () => {
      // The plural form picked, {count} filled and {'…'} literals unescaped; every other {name} left for its slot.
      const text = format(props.keypath, null, props.plural === undefined ? null : Number(props.plural), currentLanguage())
      const children = text.split(/\{(\w+)\}/).map((part, i) => i % 2 ? (slots[part]?.() ?? `{${part}}`) : part)
      return props.tag ? h(props.tag, null, children.flat()) : h(Fragment, null, children.flat())
    }
  },
})
