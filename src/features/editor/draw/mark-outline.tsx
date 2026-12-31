import { useViewportStore } from '@xyflow/react'
import type { Mark } from '@/ipc'
import { markTextWidth } from '@/lib/mark-text-width'
import { boundsOf } from '@/scene/mark-bounds'
import { PADDING } from './selected-mark'

/** Around a drawing that is selected with others. Alone, it has handles too: `SelectedMark`. */
export function MarkOutline({ mark }: { mark: Mark }) {
  const zoom = useViewportStore(({ transform }) => transform[2])
  const { x, y, w, h } = boundsOf(mark, markTextWidth)
  const padding = PADDING / zoom
  return (
    <rect
      data-testid="selected-drawing"
      x={x - padding}
      y={y - padding}
      width={w + 2 * padding}
      height={h + 2 * padding}
      rx={4 / zoom}
      strokeWidth={1.5 / zoom}
      className="pointer-events-none fill-none stroke-foreground/50"
    />
  )
}
