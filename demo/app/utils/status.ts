// A plain util: the same t(), auto-imported.
export function statusLabel(status: 'open' | 'closed') {
  return status === 'open' ? t('open') : t('closed')
}
