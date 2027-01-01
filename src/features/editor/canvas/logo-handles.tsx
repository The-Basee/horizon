import { useReactFlow, useViewportStore, ViewportPortal } from '@xyflow/react'
import type { PointerEvent } from 'react'
import type { Point } from '@/ipc'
import type { Rect } from '@/layout'
import type { Corner } from './hooks/use-resize'
import { LAYERS } from './to-flow'

const CORNERS: (Corner & { name: string; cursor: string })[] = [
  { name: 'top-left', x: -1, y: -1, cursor: 'cursor-nwse-resize' },
  { name: 'top-right', x: 1, y: -1, cursor: 'cursor-nesw-resize' },
  { name: 'bottom-left', x: -1, y: 1, cursor: 'cursor-nesw-resize' },
  { name: 'bottom-right', x: 1, y: 1, cursor: 'cursor-nwse-resize' },
]
/** Over the drawings. */
const LAYER = { zIndex: LAYERS.component + 200 }

interface LogoHandlesProps {
  box: Rect
  onDrag: (event: PointerEvent, corner: Corner, toBoard: (at: Point) => Point) => void
}

/** The corners of the selected logo: a drag changes its size. The keys are `>` and `<`. */
export function LogoHandles({ box: { x, y, w, h }, onDrag }: LogoHandlesProps) {
  const zoom = useViewportStore(({ transform }) => transform[2])
  const { screenToFlowPosition } = useReactFlow()
  const size = 10 / zoom
  return (
    <ViewportPortal>
      <svg
        aria-hidden
        width={1}
        height={1}
        className="pointer-events-none absolute start-0 top-0 overflow-visible"
        style={LAYER}
      >
        {CORNERS.map(({ name, cursor, ...corner }) => (
          <rect
            key={name}
            data-handle={name}
            x={x + (corner.x > 0 ? w : 0) - size / 2}
            y={y + (corner.y > 0 ? h : 0) - size / 2}
            width={size}
            height={size}
            rx={2.5 / zoom}
            strokeWidth={1.5 / zoom}
            onPointerDown={(event) => onDrag(event, corner, screenToFlowPosition)}
            className={`nopan nodrag pointer-events-auto fill-background stroke-foreground/50 ${cursor}`}
          />
        ))}
      </svg>
    </ViewportPortal>
  )
}
