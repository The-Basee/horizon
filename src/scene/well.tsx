import type { Rect } from '@/layout'
import tokens from '../../docs/design/tokens.json'

interface WellProps {
  rect: Rect
  idPrefix: string
}

/** The square behind an icon. */
export function Well({ rect: { x, y, w, h }, idPrefix }: WellProps) {
  const { iconWell, iconWellRadius, radius } = tokens.card
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={Math.min(iconWellRadius * (h / iconWell), radius)}
      fill={`url(#${idPrefix}-well)`}
    />
  )
}
