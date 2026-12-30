import type { Rect } from '@/layout'
import tokens from '../../docs/design/tokens.json'
import type { Paint } from './theme.ts'

interface WellProps {
  rect: Rect
  idPrefix: string
  /** One colour, for an icon that needs it to be readable. */
  square?: Paint
}

/** The square behind an icon. */
export function Well({ rect: { x, y, w, h }, idPrefix, square }: WellProps) {
  const { iconWell, iconWellRadius, radius } = tokens.card
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={Math.min(iconWellRadius * (h / iconWell), radius)}
      fill={square?.color ?? `url(#${idPrefix}-well)`}
    />
  )
}
