// On the server, t() answers in the language of the request (the cookie, else the browser's languages).
export default defineEventHandler(() => ({
  message: t('Hello from the server. This text was translated there, in your language ({locale}).', { locale: getLocale() }),
}))
