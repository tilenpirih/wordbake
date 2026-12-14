// A composable translates as a component does: t() is there without an import.
export function useGreeting() {
  // The server's hour, kept for the browser so both say the same.
  const hour = useState('hour', () => new Date().getHours())
  return computed(() => hour.value < 12 ? t('Good morning.') : hour.value < 18 ? t('Good afternoon.') : t('Good evening.'))
}
