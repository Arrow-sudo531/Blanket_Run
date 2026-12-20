const LOCALE = 'en-IN'

export const formatNumber = (value: number) => value.toLocaleString(LOCALE)

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export const formatTime = (at: number) =>
  new Date(at).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' })

/** Always says that it is not a distance by road. */
export const formatKm = (km: number) => `About ${km < 10 ? km.toFixed(1) : Math.round(km)} km in a straight line`

export function formatAgo(iso: string, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`
  return formatDateTime(iso)
}

/** Minutes and seconds, such as 9:05. */
export const formatCountdown = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export const formatHours = (hours: { open: string; close: string }) => `${hours.open} to ${hours.close}`
