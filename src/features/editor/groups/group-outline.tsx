import { ViewportPortal } from '@xyflow/react'
import type { Rect } from '@/layout'
import { LAYERS } from '../canvas/to-flow'
import { ItemOutline } from '../draw/item-outline'

/** Around the group that takes what is dragged. After a moment, so that a group that is only crossed does not blink. */
export function GroupOutline({ rect }: { rect: Rect }) {
  return (
    <ViewportPortal>
      <svg
        aria-hidden
        width={1}
        height={1}
        className="fade-in absolute start-0 top-0 animate-in overflow-visible fill-mode-both delay-150"
        style={{ zIndex: LAYERS.component + 1 }}
      >
        <ItemOutline rect={rect} />
      </svg>
    </ViewportPortal>
  )
}
