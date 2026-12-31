import { useReactFlow } from '@xyflow/react'
import type { MouseEvent, PointerEvent } from 'react'
import type { Mark } from '@/ipc'
import { distance } from '@/scene/mark-path'
import { MARK_TEXT } from '@/scene/mark-shape'
import { useDrawingStore } from '@/stores/drawing-store'
import { arrow, isTooShort, newMark, put, round } from './edit'
import { followPointer } from './follow-pointer'
import { selectMark, type Tool, useToolStore } from './tool-store'

/** The whole canvas, however far it is moved: the limit of Rust. */
const FARTHEST = 1_000_000
/** Between two points of the pencil, on the screen. */
const STEP = 3
/** The limit of Rust. */
const MAX_POINTS = 5000

interface SketchProps {
  tool: Exclude<Tool, 'select'>
  onDraft: (mark: Mark | null) => void
}

/** Takes the pointer over the whole canvas while a drawing tool is held. A scroll still moves the canvas. */
export function Sketch({ tool, onDraft }: SketchProps) {
  const { screenToFlowPosition, getZoom } = useReactFlow()
  const at = ({ clientX, clientY }: { clientX: number; clientY: number }) =>
    screenToFlowPosition({ x: clientX, y: clientY })

  const handlePointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || tool === 'text') return
    const { color, line } = useToolStore.getState()
    const start = at(event)
    const points = [round(start)]
    let mark =
      tool === 'pencil'
        ? newMark({ type: 'pencil', points }, color)
        : newMark(arrow(line, start, start), color)
    onDraft(mark)
    followPointer(
      event,
      (move) => {
        const to = at(move)
        if (tool === 'arrow') mark = { ...mark, shape: arrow(line, start, to) }
        else {
          const last = points.at(-1) ?? start
          if (distance(last, to) * getZoom() < STEP || points.length >= MAX_POINTS) return
          points.push(round(to))
          mark = { ...mark, shape: { type: 'pencil', points: [...points] } }
        }
        onDraft(mark)
      },
      (isCancelled) => {
        onDraft(null)
        const isNothing = mark.shape.type === 'arrow' && isTooShort(mark.shape, getZoom())
        if (isCancelled || isNothing) return
        const { marks, change } = useDrawingStore.getState()
        change(put(marks, mark))
        // the pencil stays: a drawing has several lines
        if (tool === 'arrow') selectMark(mark.id)
      },
    )
  }

  // a click and not a press, which would take the focus back from the field
  const handleClick = (event: MouseEvent) => {
    event.stopPropagation()
    if (tool !== 'text') return
    const { x, y } = at(event)
    const shape = { type: 'text' as const, at: round({ x, y: y - MARK_TEXT.line / 2 }), text: '' }
    const { color } = useToolStore.getState()
    useToolStore.setState({ tool: 'select', selectedId: null, writing: newMark(shape, color) })
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: drawing needs a pointer, the tools have keys
    <rect
      data-testid="sketch"
      x={-FARTHEST}
      y={-FARTHEST}
      width={2 * FARTHEST}
      height={2 * FARTHEST}
      fill="transparent"
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      className={`nopan pointer-events-auto ${tool === 'text' ? 'cursor-text' : 'cursor-crosshair'}`}
    />
  )
}
