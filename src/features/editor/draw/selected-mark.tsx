import { useViewportStore } from '@xyflow/react'
import { useState } from 'react'
import type { Mark, Point } from '@/ipc'
import { markTextWidth } from '@/lib/mark-text-width'
import type { Target } from '@/scene/attach'
import { boundsOf } from '@/scene/mark-bounds'
import { bendOf } from '@/scene/mark-path'
import { type Handle, withHandle } from './edit'
import { useShapeDrag } from './hooks/use-shape-drag'
import { SelectedFigure } from './selected-figure'
import { type Hit, targetAt } from './target-at'
import { TargetOutline } from './target-outline'

/** Around a selected drawing, on the screen. */
export const PADDING = 6

interface SelectedMarkProps {
  mark: Mark
  /** What the ends of an arrow can hold on to. */
  targets: Target[]
  onDraft: (mark: Mark | null) => void
}

/** The outline of the selected drawing, and its points, which can be dragged. */
export function SelectedMark({ mark, targets, onDraft }: SelectedMarkProps) {
  const zoom = useViewportStore(({ transform }) => transform[2])
  const drag = useShapeDrag(mark, onDraft)
  const [hit, setHit] = useState<Hit | null>(null)
  const { shape } = mark
  if (shape.type === 'figure') return <SelectedFigure mark={mark} shape={shape} onDraft={onDraft} />

  const change = (handle: Handle, to: Point): Mark['shape'] => {
    if (shape.type !== 'arrow' || (handle !== 'start' && handle !== 'end')) {
      return withHandle(shape, handle, to)
    }
    const other = handle === 'start' ? shape.to : shape.from
    const next = targetAt(targets, to, zoom, other?.id)
    setHit(next)
    const attached = next && { [handle === 'start' ? 'from' : 'to']: next.attached }
    return { ...withHandle(shape, handle, next?.point ?? to), ...attached } as Mark['shape']
  }
  const handles: [Handle, Point][] =
    shape.type === 'arrow'
      ? [
          ['start', shape.start],
          ['end', shape.end],
          ['bend', bendOf(shape)],
        ]
      : []
  const { x, y, w, h } = boundsOf(mark, markTextWidth)
  const padding = PADDING / zoom

  return (
    <>
      {hit ? <TargetOutline {...hit} /> : null}
      <g strokeWidth={1.5 / zoom} className="stroke-foreground/50">
        <rect
          x={x - padding}
          y={y - padding}
          width={w + 2 * padding}
          height={h + 2 * padding}
          rx={4 / zoom}
          className="fill-none"
        />
        {handles.map(([handle, at]) => (
          <circle
            key={handle}
            data-handle={handle}
            cx={at.x}
            cy={at.y}
            r={5.5 / zoom}
            onPointerDown={(event) =>
              drag(
                event,
                at,
                (to) => change(handle, to),
                () => setHit(null),
              )
            }
            className="nopan pointer-events-auto cursor-pointer fill-background"
          />
        ))}
      </g>
    </>
  )
}
