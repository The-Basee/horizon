import { useReactFlow, useViewportStore } from '@xyflow/react'
import type { PointerEvent } from 'react'
import type { Mark } from '@/ipc'
import { markTextWidth } from '@/lib/mark-text-width'
import { boundsOf } from '@/scene/mark-bounds'
import { useDrawingStore } from '@/stores/drawing-store'
import { type Handle, handlesOf, put, withHandle } from './edit'
import { followPointer } from './follow-pointer'

const PADDING = 6

interface SelectedMarkProps {
  mark: Mark
  onDraft: (mark: Mark | null) => void
}

/** The outline of the selected drawing, and its points, which can be dragged. */
export function SelectedMark({ mark, onDraft }: SelectedMarkProps) {
  const { screenToFlowPosition } = useReactFlow()
  const zoom = useViewportStore(({ transform }) => transform[2])
  const { shape } = mark
  const { x, y, w, h } = boundsOf(mark, markTextWidth)
  const padding = PADDING / zoom

  const handlePointerDown = (event: PointerEvent, handle: Handle) => {
    if (event.button !== 0) return
    event.stopPropagation()
    let next: Mark | null = null
    followPointer(
      event,
      ({ clientX, clientY }) => {
        const to = screenToFlowPosition({ x: clientX, y: clientY })
        next = { ...mark, shape: withHandle(shape, handle, to) }
        onDraft(next)
      },
      (isCancelled) => {
        onDraft(null)
        const { marks, change } = useDrawingStore.getState()
        if (next && !isCancelled) change(put(marks, next))
      },
    )
  }

  return (
    <g strokeWidth={1.5 / zoom} className="stroke-foreground/50">
      <rect
        x={x - padding}
        y={y - padding}
        width={w + 2 * padding}
        height={h + 2 * padding}
        rx={4 / zoom}
        className="fill-none"
      />
      {handlesOf(shape).map(({ handle, at }) => (
        <circle
          key={handle}
          data-handle={handle}
          cx={at.x}
          cy={at.y}
          r={5.5 / zoom}
          onPointerDown={(event) => handlePointerDown(event, handle)}
          className="nopan pointer-events-auto cursor-pointer fill-background"
        />
      ))}
    </g>
  )
}
