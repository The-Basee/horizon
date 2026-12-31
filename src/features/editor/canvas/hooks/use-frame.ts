import type { ReactFlowInstance } from '@xyflow/react'
import { type MouseEvent, type RefObject, useRef } from 'react'
import type { Point } from '@/ipc'
import { markTextWidth } from '@/lib/mark-text-width'
import { boundsOf } from '@/scene/mark-bounds'
import { useDrawingStore } from '@/stores/drawing-store'
import { selectMarks } from '../../draw/tool-store'
import type { ConnectionEdge, FlowNode } from '../to-flow'

/** The frame that selects what is whole inside it. React Flow finds the items, and this finds the drawings. */
export function useFrame(flow: RefObject<ReactFlowInstance<FlowNode, ConnectionEdge> | null>) {
  const start = useRef<Point | null>(null)
  const pointOf = ({ clientX: x, clientY: y }: MouseEvent) =>
    flow.current?.screenToFlowPosition({ x, y }) ?? null

  return {
    /** React Flow then also selects every connection of an item, even one that goes out of the frame. */
    isFraming: () => start.current !== null,
    onSelectionStart: (event: MouseEvent) => {
      start.current = pointOf(event)
    },
    onSelectionEnd: (event: MouseEvent) => {
      const [from, to] = [start.current, pointOf(event)]
      start.current = null
      if (!from || !to) return
      const [left, right] = [Math.min(from.x, to.x), Math.max(from.x, to.x)]
      const [top, bottom] = [Math.min(from.y, to.y), Math.max(from.y, to.y)]
      const { marks } = useDrawingStore.getState()
      const isInside = (mark: (typeof marks)[number]) => {
        const { x, y, w, h } = boundsOf(mark, markTextWidth)
        return x >= left && y >= top && x + w <= right && y + h <= bottom
      }
      selectMarks(marks.filter(isInside).map(({ id }) => id))
    },
  }
}
