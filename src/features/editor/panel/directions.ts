import type { Direction } from '@/ipc'

export const DIRECTIONS: { value: Direction; label: string }[] = [
  { value: 'LR', label: 'Left to right' },
  { value: 'TB', label: 'Top to bottom' },
]
