import type { Paint } from './theme.ts'

interface FadeProps {
  id: string
  from: Paint
  to: Paint
}

/** From the top to the bottom of the shape that uses it. */
export function Fade({ id, from, to }: FadeProps) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={from.color} stopOpacity={from.opacity} />
      <stop offset="1" stopColor={to.color} stopOpacity={to.opacity} />
    </linearGradient>
  )
}
