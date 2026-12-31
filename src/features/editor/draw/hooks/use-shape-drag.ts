import { useReactFlow } from '@xyflow/react'
import type { PointerEvent } from 'react'
import type { Mark, Point } from '@/ipc'
import { useDrawingStore } from '@/stores/drawing-store'
import { put } from '../edit'
import { followPointer } from '../follow-pointer'

/** Changes the shape of a mark with a drag, and saves it at the end. */
export function useShapeDrag(mark: Mark, onDraft: (mark: Mark | null) => void) {
  const { screenToFlowPosition } = useReactFlow()
  /** `held` is the point of the shape that was pressed: it stays as far from the pointer. */
  return (
    event: PointerEvent,
    held: Point,
    change: (to: Point, isShift: boolean) => Mark['shape'],
    onEnd?: () => void,
  ) => {
    if (event.button !== 0) return
    event.stopPropagation()
    const from = screenToFlowPosition({ x: event.clientX, y: event.clientY })
    let next: Mark | null = null
    followPointer(
      event,
      ({ clientX, clientY, shiftKey }) => {
        const { x, y } = screenToFlowPosition({ x: clientX, y: clientY })
        const to = { x: x + held.x - from.x, y: y + held.y - from.y }
        next = { ...mark, shape: change(to, shiftKey) }
        onDraft(next)
      },
      (isCancelled) => {
        onDraft(null)
        onEnd?.()
        const { marks, change: save } = useDrawingStore.getState()
        if (next && !isCancelled) save(put(marks, next))
      },
    )
  }
}
