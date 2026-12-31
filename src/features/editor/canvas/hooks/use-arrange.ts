import type { ReactFlowInstance } from '@xyflow/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ItemId, Mark, Point } from '@/ipc'
import type { Geometry } from '@/layout'
import { moveItems } from '@/layout/pins'
import { takesKeys } from '@/lib/takes-keys'
import { useDrawingStore } from '@/stores/drawing-store'
import { carried } from '../../draw/edit'
import { isMarkSelected, useToolStore } from '../../draw/tool-store'
import { newGroups } from '../../groups/new-groups'
import type { Save } from '../../panel/hooks/use-save'
import { arrange } from '../arrange'
import type { ConnectionEdge, FlowNode, Picture } from '../to-flow'

/** What is moved by hand stops at each 8 px, so that things line up. */
const onGrid = (value: number) => Math.round(value / 8) * 8
/** A step of a drag that takes longer is seen, in milliseconds: the arrows are then simple lines until the drop. */
const SLOW_MS = 12
const NOWHERE: Point = { x: 0, y: 0 }
const STEPS: Record<string, Point> = {
  ArrowLeft: { x: -8, y: 0 },
  ArrowRight: { x: 8, y: 0 },
  ArrowUp: { x: 0, y: -8 },
  ArrowDown: { x: 0, y: 8 },
}

/** What the person moves now. It is shown until the picture with the saved places arrives. */
type Move = {
  /** The revision it started on: a newer one ends it, and not the same one drawn again. */
  of: number
  from: Picture
  /** The one under the pointer first. */
  ids: ItemId[]
  by: Point
  /** How far the selected drawings are from where they are saved. */
  marksBy: Point
  /** On the canvas. `null` with the keys. */
  pointer: Point | null
  geometry: Geometry
  /** One step was slow. */
  isQuick: boolean
}

type Step = Omit<Move, 'geometry' | 'isQuick'>

/** Draws the next step. The same place again, for a pointer that moved less than the grid, is not drawn again. */
function stepTo(step: Step, last: Move | null): Move {
  const isSame = last?.from === step.from && last.ids.join() === step.ids.join()
  if (isSame && last.by.x === step.by.x && last.by.y === step.by.y) return { ...last, ...step }
  const isQuick = isSame && last.isQuick
  const start = performance.now()
  const geometry = moveItems(step.from, step.ids, step.by, isQuick)
  return { ...step, geometry, isQuick: isQuick || performance.now() - start > SLOW_MS }
}

interface ArrangeOptions {
  picture: Picture
  selection: ItemId[]
  save: Save
}

/** Moves components and groups, with the pointer or the arrow keys. */
export function useArrange({ picture, selection, save }: ArrangeOptions) {
  const [move, setMove] = useState<Move | null>(null)
  const isCancelled = useRef(false)
  const flow = useRef<ReactFlowInstance<FlowNode, ConnectionEdge>>(null)
  const current = move?.of === picture.geometry.revision ? move : null
  const shown = useMemo(
    (): Picture => (current ? { ...current.from, geometry: current.geometry } : picture),
    [current, picture],
  )

  const drop = async (move: Move) => {
    const operations = arrange(shown, move.ids, move.pointer)
    if (operations.length === 0) return setMove(null)
    const { marksBy } = move
    const { marks, change } = useDrawingStore.getState()
    const isSelected = ({ id }: Mark) => isMarkSelected(useToolStore.getState(), id)
    const hasMarks = (marksBy.x !== 0 || marksBy.y !== 0) && marks.some(isSelected)
    if (hasMarks) {
      change(marks.map((mark) => (isSelected(mark) ? carried(mark, marksBy) : mark)))
      setMove({ ...move, marksBy: NOWHERE })
    }
    if (await save(operations)) return
    setMove(null)
    if (hasMarks) useDrawingStore.getState().undo()
  }
  // the listeners of the window keep the last ones
  const latest = useRef({ picture, shown, current, selection, drop })
  useEffect(() => {
    latest.current = { picture, shown, current, selection, drop }
  })

  useLayoutEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const { picture, shown, current, selection } = latest.current
      if (event.key === 'Escape') {
        isCancelled.current = true
        return setMove(null)
      }
      const step = STEPS[event.key]
      const isOther = event.shiftKey || event.ctrlKey || event.metaKey || event.altKey
      if (!step || isOther || event.defaultPrevented || takesKeys(event.target)) return
      const { boxes, groups } = picture.geometry
      const ids = selection.filter((id) => boxes[id] || groups[id])
      if (ids.length === 0 || useToolStore.getState().selectedId) return
      event.preventDefault()
      const isSame = current?.ids.join() === ids.join()
      const { from, by, marksBy } =
        isSame && current ? current : { from: shown, by: NOWHERE, marksBy: NOWHERE }
      setMove(
        stepTo(
          {
            of: picture.geometry.revision,
            from,
            ids,
            by: { x: by.x + step.x, y: by.y + step.y },
            marksBy: { x: marksBy.x + step.x, y: marksBy.y + step.y },
            pointer: null,
          },
          current,
        ),
      )
    }
    // a key that is held is one move
    const handleKeyUp = (event: KeyboardEvent) => {
      const { current, drop } = latest.current
      if (STEPS[event.key] && current && !takesKeys(event.target)) void drop(current)
    }
    window.addEventListener('keydown', handleKeyDown, { capture: true })
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true })
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [])

  const start = useRef(shown)
  const pointer = current?.pointer
  return {
    shown,
    /** The group that takes what is dragged, when it is released now. */
    target: (current && pointer && newGroups(shown, current.ids, pointer)[0]?.group) || null,
    isMoving: current !== null,
    marksBy: current?.marksBy ?? null,
    flow,
    handlers: {
      onInit: (instance: ReactFlowInstance<FlowNode, ConnectionEdge>) => {
        flow.current = instance
      },
      onNodeDragStart: () => {
        isCancelled.current = false
        start.current = shown
      },
      onNodeDrag: (event: MouseEvent | TouchEvent, node: FlowNode, nodes: FlowNode[]) => {
        if (isCancelled.current) return
        // a picture that arrived meanwhile has other places
        const from = !current && shown !== start.current ? picture : start.current
        start.current = from
        const { boxes, groups } = from.geometry
        const place = boxes[node.id] ?? groups[node.id]?.frame
        if (!place) return
        const by = {
          x: onGrid(node.position.x) - place.x,
          y: onGrid(node.position.y) - place.y,
        }
        const on = 'touches' in event ? event.touches[0] : event
        const others = nodes.flatMap(({ id }) => (id === node.id ? [] : id))
        setMove(
          stepTo(
            {
              of: picture.geometry.revision,
              from,
              ids: [node.id, ...others],
              by,
              marksBy: by,
              pointer:
                (on && flow.current?.screenToFlowPosition({ x: on.clientX, y: on.clientY })) ??
                null,
            },
            current,
          ),
        )
      },
      onNodeDragStop: () => {
        if (!isCancelled.current && current) void drop(current)
      },
    },
  }
}
