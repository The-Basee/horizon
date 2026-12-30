import { expect, it } from 'vitest'
import { timeAgo } from './time-ago'

// a Wednesday
const now = new Date(2026, 6, 15, 14, 0).getTime()

it.each([
  [new Date(2026, 6, 15, 13, 59, 30), 'Just now'],
  [new Date(2026, 6, 15, 14, 5), 'Just now'],
  [new Date(2026, 6, 15, 13, 48), '12 min ago'],
  [new Date(2026, 6, 15, 12, 50), '1 hour ago'],
  [new Date(2026, 6, 15, 0, 5), '13 hours ago'],
  [new Date(2026, 6, 14, 9, 0), 'Yesterday'],
  [new Date(2026, 6, 13, 23, 0), 'Monday'],
  [new Date(2026, 6, 8, 9, 0), 'Last week'],
  [new Date(2026, 5, 1, 9, 0), 'Jun 1, 2026'],
])('%s is "%s"', (date, text) => {
  expect(timeAgo(date.getTime(), now)).toBe(text)
})
