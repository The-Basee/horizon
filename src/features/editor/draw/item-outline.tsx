import { useViewportStore } from '@xyflow/react'
import type { Rect } from '@/layout'

const PADDING = 4

/** Around an item that the arrow will link. */
export function ItemOutline({ rect: { x, y, w, h } }: { rect: Rect }) {
  const zoom = useViewportStore(({ transform }) => transform[2])
  const padding = PADDING / zoom
  return (
    <rect
      data-testid="link-end"
      x={x - padding}
      y={y - padding}
      width={w + 2 * padding}
      height={h + 2 * padding}
      rx={12}
      strokeWidth={2 / zoom}
      className="pointer-events-none fill-none stroke-foreground/50"
    />
  )
}
