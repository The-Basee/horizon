import { useViewportStore } from '@xyflow/react'
import type { Mark, Point } from '@/ipc'
import { middle, turned } from '@/scene/mark-path'
import { type Figure, facing, type Handle, withHandle } from './edit'
import { useShapeDrag } from './hooks/use-shape-drag'

/** On the screen: around the shape, and from there to the handle that turns it. */
const PADDING = 6
const TURN = 22

interface SelectedFigureProps {
  mark: Mark
  shape: Figure
  onDraft: (mark: Mark | null) => void
}

/** The box of the selected shape: its corners change the size, the circle over it turns it. */
export function SelectedFigure({ mark, shape, onDraft }: SelectedFigureProps) {
  const zoom = useViewportStore(({ transform }) => transform[2])
  const drag = useShapeDrag(mark, onDraft)
  const { start, end, angle = 0 } = shape
  const center = middle(start, end)
  const padding = PADDING / zoom
  const [w, h] = [Math.abs(end.x - start.x) / 2 + padding, Math.abs(end.y - start.y) / 2 + padding]
  const top = { x: center.x, y: center.y - h - TURN / zoom }
  const corners: [Handle, Point][] = [
    ['start', start],
    ['end', end],
    ['left', { x: start.x, y: end.y }],
    ['right', { x: end.x, y: start.y }],
  ]
  const size = 10 / zoom

  return (
    <g
      strokeWidth={1.5 / zoom}
      transform={`rotate(${angle} ${center.x} ${center.y})`}
      className="fill-background stroke-foreground/50"
    >
      <rect x={center.x - w} y={center.y - h} width={2 * w} height={2 * h} className="fill-none" />
      {corners.map(([handle, corner]) => (
        <rect
          key={handle}
          data-handle={handle}
          x={center.x + (corner.x < center.x ? -w : w) - size / 2}
          y={center.y + (corner.y < center.y ? -h : h) - size / 2}
          width={size}
          height={size}
          rx={2.5 / zoom}
          onPointerDown={(event) =>
            drag(event, turned(corner, center, angle), (to) => withHandle(shape, handle, to))
          }
          className="nopan pointer-events-auto cursor-pointer"
        />
      ))}
      <circle
        data-handle="turn"
        cx={top.x}
        cy={top.y}
        r={5.5 / zoom}
        onPointerDown={(event) =>
          drag(event, turned(top, center, angle), (to, isShift) => ({
            ...shape,
            angle: facing(center, to, isShift),
          }))
        }
        className="nopan pointer-events-auto cursor-grab active:cursor-grabbing"
      />
    </g>
  )
}
