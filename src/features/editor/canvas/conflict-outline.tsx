import { ViewportPortal } from '@xyflow/react'
import type { ItemId } from '@/ipc'
import type { Geometry } from '@/layout'
import { rectOf } from '../draw/item-at'
import { LAYERS } from './to-flow'

interface ConflictOutlineProps {
  geometry: Geometry
  items: ItemId[]
}

/** Around the items that touch because of what is pinned. */
export function ConflictOutline({ geometry, items }: ConflictOutlineProps) {
  return (
    <ViewportPortal>
      <svg
        aria-hidden
        width={1}
        height={1}
        className="pointer-events-none absolute start-0 top-0 overflow-visible"
        style={{ zIndex: LAYERS.component + 1 }}
      >
        {items.map((id) => {
          const rect = rectOf(geometry, id)
          return rect ? (
            <rect
              key={id}
              data-testid="pin-conflict"
              x={rect.x}
              y={rect.y}
              width={rect.w}
              height={rect.h}
              rx={12}
              strokeWidth={2}
              strokeDasharray="6 4"
              className="fill-none stroke-destructive"
            />
          ) : null
        })}
      </svg>
    </ViewportPortal>
  )
}
