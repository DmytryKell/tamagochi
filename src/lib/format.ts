const rtf = new Intl.RelativeTimeFormat('uk', { numeric: 'auto' })

export function timeAgo(iso: string, now: number = Date.now()) {
  const sec = Math.round((new Date(iso).getTime() - now) / 1000)
  const abs = Math.abs(sec)
  if (abs < 60) return rtf.format(sec, 'second')
  if (abs < 3600) return rtf.format(Math.round(sec / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(sec / 3600), 'hour')
  return rtf.format(Math.round(sec / 86400), 'day')
}

export const nf = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 1 })

/** Request time for Server Components (rendered once per request). */
export function requestTime() {
  return Date.now()
}
