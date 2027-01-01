import { useViewportStore } from '@xyflow/react'
import type { Rect } from '@/layout'

/** From the edges of the canvas, and from the item, on the screen. */
const GAP = 8
const WIDTH = 320
/** What the longest texts take: under this, there is no place over the item. */
const MOST_HEIGHT = 190

interface BubbleProps {
  /** What it is about, on the canvas. */
  rect: Rect
  name: string
  subtitle: string | null | undefined
}

/** Always at its own size: a canvas that is far away is where names cannot be read. */
export function Bubble({ rect, name, subtitle }: BubbleProps) {
  const [left, top, zoom] = useViewportStore(({ transform }) => transform)
  const middle = left + (rect.x + rect.w / 2) * zoom
  const start = top + rect.y * zoom
  const end = start + rect.h * zoom
  return (
    <div
      // the name of the item already says it to a screen reader
      aria-hidden
      className="pointer-events-none absolute z-10 flex justify-center"
      style={{
        width: WIDTH,
        maxWidth: `calc(100% - ${2 * GAP}px)`,
        left: `clamp(${GAP}px, ${middle - WIDTH / 2}px, max(${GAP}px, 100% - ${WIDTH + GAP}px))`,
        ...(start > MOST_HEIGHT
          ? { bottom: `calc(100% - ${start - GAP}px)` }
          : // over the item when there is no place under it
            { top: `max(${GAP}px, min(${end + GAP}px, 100% - ${MOST_HEIGHT + GAP}px))` }),
      }}
    >
      <div className="wrap-anywhere min-w-0 rounded-lg border bg-popover px-3 py-2 shadow-lg">
        {/* each text in its own direction */}
        <p dir="auto" className="font-medium">
          {name}
        </p>
        {subtitle ? (
          <p dir="auto" className="text-muted-foreground text-xs">
            {subtitle}
          </p>
        ) : null}
      </div>
    </div>
  )
}
