// The app deciding a visitor's language itself (a signed-in user's setting, the domain): here `?lang=sl`. It wins over
// the cookie and the browser's languages, for API routes and for where `/` sends a visitor. A value that isn't one of
// the locales is ignored.
export default defineEventHandler((event) => {
  const lang = getQuery(event).lang
  if (typeof lang === 'string')
    event.context.locale = lang
})
