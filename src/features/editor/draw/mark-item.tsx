import { useReactFlow } from '@xyflow/react'
import { memo, type PointerEvent } from 'react'
import type { Mark } from '@/ipc'
import { markTextWidth } from '@/lib/mark-text-width'
import { boundsOf } from '@/scene/mark-bounds'
import { markPath } from '@/scene/mark-path'
import { MarkShape } from '@/scene/mark-shape'
import { themes } from '@/scene/theme'
import { useDrawingStore } from '@/stores/drawing-store'
import { moved, put } from './edit'
import { followPointer } from './follow-pointer'
import { selectMark, useToolStore } from './tool-store'

/** The name of a mark, for a screen reader. */
function nameOf(shape: Mark['shape']): string {
  if (shape.type === 'text') return `Text: ${shape.text}`
  if (shape.type === 'pencil') return 'Drawing'
  if (shape.type === 'arrow') return shape.head === false ? 'Line' : 'Arrow'
  return { rectangle: 'Rectangle', diamond: 'Diamond', ellipse: 'Circle' }[shape.form]
}

interface MarkItemProps {
  mark: Mark
  /** How wide the line is for the pointer. */
  touch: number
  onDraft: (mark: Mark | null) => void
  onTake: () => void
}

/** One drawing: a press selects it and moves it, a double click writes in a text. */
export const MarkItem = memo(function MarkItem({ mark, touch, onDraft, onTake }: MarkItemProps) {
  const { screenToFlowPosition } = useReactFlow()
  const { shape } = mark
  const take = () => {
    onTake()
    selectMark(mark.id)
  }

  const handlePointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return
    take()
    const from = screenToFlowPosition({ x: event.clientX, y: event.clientY })
    let next: Mark | null = null
    followPointer(
      event,
      ({ clientX, clientY }) => {
        const to = screenToFlowPosition({ x: clientX, y: clientY })
        next = moved(mark, { x: to.x - from.x, y: to.y - from.y })
        onDraft(next)
      },
      (isCancelled) => {
        onDraft(null)
        const { marks, change } = useDrawingStore.getState()
        if (next && !isCancelled) change(put(marks, next))
      },
    )
  }

  const { x, y, w, h } = boundsOf(mark, markTextWidth)
  return (
    // biome-ignore lint/a11y/useSemanticElements: a button cannot be inside an SVG
    <g
      role="button"
      tabIndex={0}
      aria-label={nameOf(shape)}
      onPointerDown={handlePointerDown}
      onFocus={take}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={() => {
        if (shape.type === 'text') useToolStore.setState({ writing: mark, selectedId: null })
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || shape.type !== 'text') return
        event.preventDefault()
        useToolStore.setState({ writing: mark, selectedId: null })
      }}
      className="nopan pointer-events-auto cursor-move outline-hidden"
    >
      <MarkShape mark={mark} theme={themes.dark} />
      {shape.type === 'text' ? (
        <rect x={x} y={y} width={w} height={h} fill="transparent" />
      ) : (
        <path
          d={markPath(shape)}
          fill="none"
          stroke="transparent"
          strokeWidth={touch}
          strokeLinecap="round"
        />
      )}
    </g>
  )
})
