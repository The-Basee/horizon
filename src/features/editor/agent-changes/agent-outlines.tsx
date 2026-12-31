import { ViewportPortal } from '@xyflow/react'
import { useEffect, useMemo } from 'react'
import type { Geometry, Rect } from '@/layout'
import { arrowPath } from '@/scene/arrow-path'
import tokens from '../../../../docs/design/tokens.json'
import { Reveal } from '../canvas/reveal'
import { LAYERS } from '../canvas/to-flow'
import { rectOf } from '../draw/item-at'
import { endOutline, endShow, type Outlined, useChangesStore } from './stores/changes-store'

const OUTLINED_MS = 5000
/** With more items than this, one outline goes around all of them. */
const MOST_OUTLINES = 50
/** Between the name and the side of the item. */
const TAG_INSET = 16
const NO_HEADS = { atStart: false, atEnd: false }

/** Around what the agents just changed, for a moment, with their names. The view only moves after Show. */
export function AgentOutlines({ geometry }: { geometry: Geometry }) {
  const outlined = useChangesStore((state) => state.outlined)
  const wanted = useChangesStore((state) => state.wanted)
  // the same rectangle, or the view would go there again
  const place = useMemo(() => wanted && around(geometry, wanted), [geometry, wanted])
  return (
    <>
      {outlined.map((one, index) => (
        <AgentOutline
          key={one.revision}
          outlined={one}
          geometry={geometry}
          isLast={!outlined.slice(index + 1).some(({ by }) => by === one.by)}
        />
      ))}
      {place ? <Reveal rect={place} onDone={endShow} /> : null}
    </>
  )
}

interface AgentOutlineProps {
  outlined: Outlined
  geometry: Geometry
  /** Only the last batch of an agent has its name. */
  isLast: boolean
}

function AgentOutline({ outlined, geometry, isLast }: AgentOutlineProps) {
  const { revision, by, ids } = outlined
  const isAway = useChangesStore((state) => state.isAway)
  useEffect(() => {
    if (isAway) return
    const timer = setTimeout(() => endOutline(revision), OUTLINED_MS)
    return () => clearTimeout(timer)
  }, [revision, isAway])

  const isWhole = ids.length > MOST_OUTLINES
  const one = <Shape,>(id: string, shape: Shape | null | undefined) =>
    shape ? [{ id, shape }] : []
  const rects = isWhole
    ? one('whole', around(geometry, ids))
    : ids.flatMap((id) => one(id, rectOf(geometry, id)))
  const lines = isWhole ? [] : ids.flatMap((id) => one(id, geometry.routes[id]?.points))
  const tagged = isLast ? rects.at(-1)?.shape : undefined
  return (
    <ViewportPortal>
      {/* over the arrows, and under their labels */}
      <svg
        aria-hidden
        width={1}
        height={1}
        className="fade-in pointer-events-none absolute start-0 top-0 animate-in overflow-visible"
        style={{ zIndex: LAYERS.arrow }}
      >
        {lines.map(({ id, shape }) => (
          <path
            key={id}
            data-testid="agent-outline"
            d={arrowPath(shape, NO_HEADS, tokens.spacing.lineRadius).line}
            strokeWidth={2}
            className="fill-none stroke-sky"
          />
        ))}
      </svg>
      <svg
        aria-hidden
        width={1}
        height={1}
        className="fade-in pointer-events-none absolute start-0 top-0 animate-in overflow-visible"
        style={{ zIndex: LAYERS.component + 1 }}
      >
        {rects.map(({ id, shape: { x, y, w, h } }) => (
          <rect
            key={id}
            data-testid="agent-outline"
            x={x}
            y={y}
            width={w}
            height={h}
            rx={14}
            strokeWidth={2}
            className="fill-none stroke-sky"
          />
        ))}
      </svg>
      {tagged ? (
        <span
          aria-hidden
          className="fade-in pointer-events-none absolute animate-in whitespace-nowrap rounded-full bg-sky px-2 py-0.5 font-medium text-primary-foreground text-xs"
          style={{
            zIndex: LAYERS.component + 1,
            left: tagged.x + tagged.w - TAG_INSET,
            top: tagged.y + tagged.h,
            transform: 'translate(-100%, -50%)',
          }}
        >
          {by}
        </span>
      ) : null}
    </ViewportPortal>
  )
}

/** The rectangle around these items, with the lines of the connections. */
function around(geometry: Geometry, ids: string[]): Rect | null {
  const rects = ids.flatMap((id) => rectOf(geometry, id) ?? [])
  const points = [
    ...rects.flatMap(({ x, y, w, h }) => [
      { x, y },
      { x: x + w, y: y + h },
    ]),
    ...ids.flatMap((id) => geometry.routes[id]?.points ?? []),
  ]
  if (points.length === 0) return null
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
