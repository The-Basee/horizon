const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS

/** "Just now", "12 min ago", "3 hours ago", "Yesterday", "Monday", "Last week", then the date. */
export function timeAgo(dateMs: number, nowMs = Date.now()): string {
  const date = new Date(dateMs)
  const midnight = new Date(nowMs).setHours(0, 0, 0, 0)
  // rounded, because a day has 23 or 25 hours when the clock changes
  const days = Math.round((midnight - new Date(dateMs).setHours(0, 0, 0, 0)) / (24 * HOUR_MS))
  const ago = nowMs - dateMs

  if (ago < MINUTE_MS) return 'Just now'
  if (ago < HOUR_MS) return `${Math.floor(ago / MINUTE_MS)} min ago`
  if (days === 0) {
    const hours = Math.floor(ago / HOUR_MS)
    return hours === 1 ? '1 hour ago' : `${hours} hours ago`
  }
  if (days === 1) return 'Yesterday'
  if (days < 7) return date.toLocaleDateString('en', { weekday: 'long' })
  if (days < 14) return 'Last week'
  return date.toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })
}
