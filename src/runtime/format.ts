// The message format, the same in the browser and on the server: `{name}` takes params.name, `{'@'}` is a literal
// (as vue-i18n writes them), and `a | b` are plural forms picked by the language's own rules (Intl: Slovenian has four).

const rules = new Map<string, { select: (n: number) => string, order: string[] }>()
const CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other']

/** Which of `forms` forms `count` takes; a message with fewer forms than the language has uses its last one for the rest. */
export function pluralIndex(locale: string, count: number, forms: number) {
  let rule = rules.get(locale)
  if (!rule) {
    const intl = new Intl.PluralRules(locale)
    const have = intl.resolvedOptions().pluralCategories as string[]
    rule = { select: n => intl.select(n), order: CATEGORIES.filter(c => have.includes(c)) }
    rules.set(locale, rule)
  }
  return Math.min(Math.max(rule.order.indexOf(rule.select(Math.abs(count))), 0), forms - 1)
}

const PLACEHOLDER = /\{'([^']*)'\}|\{(\w+)\}/g

/**
 * `text` with its placeholders filled. With `count` (or without, as one) a message with `|` takes the form the count
 * asks for, and `{count}` and `{n}` default to it. A placeholder nobody gave stays as it is, to be seen.
 */
export function format(text: string, params: Record<string, unknown> | unknown[] | null | undefined, count: number | null | undefined, locale: string) {
  if (text.includes('|')) {
    const forms = text.split('|')
    text = forms[pluralIndex(locale, count ?? 1, forms.length)]!.trim()
  }
  if (!text.includes('{'))
    return text
  return text.replace(PLACEHOLDER, (match, literal: string | undefined, name: string) => {
    if (literal !== undefined)
      return literal
    const value = params ? (params as Record<string, unknown>)[name] : undefined
    if (value !== undefined)
      return String(value)
    return count != null && (name === 'count' || name === 'n') ? String(count) : match
  })
}

/** vue-i18n's call shapes, t(key), t(key, count), t(key, params), t(key, params, count), and t(key, { count }). */
export function formatCall(text: string, a: unknown, b: unknown, locale: string) {
  if (typeof a === 'number')
    return format(text, null, a, locale)
  const params = a as Record<string, unknown> | null | undefined
  const count = typeof b === 'number' ? b : typeof params?.count === 'number' ? params.count : null
  return format(text, params, count, locale)
}
