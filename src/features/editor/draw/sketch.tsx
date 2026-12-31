import { useReactFlow } from '@xyflow/react'
import { type MouseEvent, type PointerEvent, useState } from 'react'
import type { ItemId, Mark, Point } from '@/ipc'
import { parentsOf } from '@/layout/tree'
import type { Target } from '@/scene/attach'
import { distance } from '@/scene/mark-path'
import { MARK_TEXT } from '@/scene/mark-shape'
import { useDrawingStore } from '@/stores/drawing-store'
import type { Picture } from '../canvas/to-flow'
import { arrow, figure, isTooShort, newMark, put, round } from './edit'
import { followPointer } from './follow-pointer'
import { WHOLE } from './hand-area'
import { canLink, connectionAt, itemAt, rectOf } from './item-at'
import { type Hit, targetAt } from './target-at'
import { TargetOutline } from './target-outline'
import { selectMark, type Tool, takeTool, useToolStore } from './tool-store'

/** Between two points of the pencil, on the screen. */
const STEP = 3
/** How far from a connection a click still means it, on the screen. */
const REACH = 8
/** The limit of Rust. */
const MAX_POINTS = 5000

interface SketchProps {
  tool: Exclude<Tool, 'select' | 'hand'>
  picture: Picture
  targets: Target[]
  onDraft: (mark: Mark | null) => void
  onLink: (from: ItemId, to: ItemId) => void
  onWriteOn: (id: ItemId) => void
}

/** Takes the pointer over the whole canvas while a drawing tool is held. A scroll still moves the canvas. */
export function Sketch({ tool, picture, targets, onDraft, onLink, onWriteOn }: SketchProps) {
  const { screenToFlowPosition, getZoom } = useReactFlow()
  const { diagram, geometry } = picture
  const isArrow = tool === 'arrow' || tool === 'line'
  /** What the arrow holds on to if it is pressed or released now. */
  const [ends, setEnds] = useState<Hit[]>([])
  const at = ({ clientX, clientY }: { clientX: number; clientY: number }) =>
    screenToFlowPosition({ x: clientX, y: clientY })

  const handlePointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || tool === 'text') return
    const { color, line } = useToolStore.getState()
    const start = at(event)
    const points = [round(start)]
    const hold = isArrow ? targetAt(targets, start, getZoom()) : null
    let held: Hit | null = null
    /** An arrow links the item where it is, also from deep in a group. */
    const itemOf = (hit: Hit | null, place: Point) =>
      hit ? (rectOf(geometry, hit.target.id) ? hit.target.id : null) : itemAt(geometry, place)
    const from = tool === 'arrow' ? itemOf(hold, start) : null
    let to: ItemId | null = null
    /** Where the arrow ends when nothing is there: an item can be added, in this group. */
    let empty: { group: ItemId | null; at: Point } | null = null
    let hasLeft = false
    const shapeTo = (to: Point, isEqual: boolean): Mark['shape'] => {
      if (tool === 'pencil') return { type: 'pencil', points: [...points] }
      if (tool === 'arrow' || tool === 'line') {
        const ends = { from: hold?.attached ?? null, to: held?.attached ?? null }
        const [first, last] = [hold?.point ?? start, held?.point ?? to]
        return { ...arrow(line, first, last, tool === 'arrow'), ...ends }
      }
      return figure(tool, start, to, isEqual)
    }
    let mark = newMark(shapeTo(start, false), color)
    onDraft(mark)
    followPointer(
      event,
      (move) => {
        const place = at(move)
        if (isArrow) {
          held = targetAt(targets, place, getZoom(), hold?.target.id)
          const under = itemOf(held, place)
          // back on the item where it starts, only an arrow that went out of it is meant
          hasLeft ||= under !== from
          to = hasLeft && canLink(diagram, from, under) ? under : null
          const isInOwnGroup = from && under && parentsOf(diagram).get(from)?.includes(under)
          const isEmpty = under ? isInOwnGroup : !held
          empty = isEmpty ? { group: under, at: { x: move.clientX, y: move.clientY } } : null
          setEnds([hold, held].flatMap((hit) => hit ?? []))
        } else if (tool === 'pencil') {
          const last = points.at(-1) ?? start
          if (distance(last, place) * getZoom() < STEP || points.length >= MAX_POINTS) return
          points.push(round(place))
        }
        mark = { ...mark, shape: shapeTo(place, move.shiftKey) }
        onDraft(mark)
      },
      (isCancelled) => {
        onDraft(null)
        setEnds([])
        if (!isCancelled && from && to) return onLink(from, to)
        const { shape } = mark
        const isNothing =
          (shape.type === 'arrow' || shape.type === 'figure') && isTooShort(shape, getZoom())
        if (isCancelled || isNothing) return
        if (from && empty) {
          const dropped = { mark, from, ...empty }
          return useToolStore.setState({ tool: 'select', selectedId: mark.id, dropped })
        }
        const { marks, change } = useDrawingStore.getState()
        change(put(marks, mark))
        // the pencil stays: a drawing has several lines
        if (tool !== 'pencil') selectMark(mark.id)
      },
    )
  }

  const handleHover = (event: PointerEvent) => {
    if (!isArrow || event.buttons !== 0) return
    const hit = targetAt(targets, at(event), getZoom())
    if (hit || ends.length > 0) setEnds(hit ? [hit] : [])
  }

  // a click and not a press, which would take the focus back from the field
  const handleClick = (event: MouseEvent) => {
    event.stopPropagation()
    if (tool !== 'text') return
    const { x, y } = at(event)
    const under = itemAt(geometry, { x, y })
    const id =
      under && geometry.boxes[under] ? under : connectionAt(geometry, { x, y }, REACH / getZoom())
    if (id) {
      takeTool('select')
      return onWriteOn(id)
    }
    const shape = { type: 'text' as const, at: round({ x, y: y - MARK_TEXT.line / 2 }), text: '' }
    const { color } = useToolStore.getState()
    useToolStore.setState({ tool: 'select', selectedId: null, writing: newMark(shape, color) })
  }

  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: drawing needs a pointer, the tools have keys */}
      <rect
        data-testid="sketch"
        {...WHOLE}
        fill="transparent"
        onPointerDown={handlePointerDown}
        onPointerMove={handleHover}
        onPointerLeave={(event) => event.buttons === 0 && setEnds([])}
        onClick={handleClick}
        className={`nopan pointer-events-auto ${tool === 'text' ? 'cursor-text' : 'cursor-crosshair'}`}
      />
      {ends.map((hit) => (
        <TargetOutline key={hit.target.id} {...hit} />
      ))}
    </>
  )
}
