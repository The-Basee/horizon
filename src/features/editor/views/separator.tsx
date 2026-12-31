import type { KeyboardEvent, PointerEvent } from 'react'

/** The part of the width that the document can take, in percent. Rust has the same limits. */
const SMALLEST = 25
const LARGEST = 75
/** One press of an arrow key. */
const STEP = 2

const inLimits = (width: number) => Math.min(LARGEST, Math.max(SMALLEST, Math.round(width)))

interface SeparatorProps {
  /** The width of the document, in percent. */
  width: number
  /** While the mouse moves it. */
  onMove: (width: number) => void
  /** When it stays where it is. */
  onPlace: (width: number) => void
}

/** The line between the document and the canvas. The mouse or the arrow keys move it, a double-click puts it in the middle. */
export function Separator({ width, onMove, onPlace }: SeparatorProps) {
  const handleMove = ({ currentTarget, pointerId, clientX }: PointerEvent<HTMLElement>) => {
    const row = currentTarget.parentElement
    if (!row || !currentTarget.hasPointerCapture(pointerId)) return
    const { left, width: all } = row.getBoundingClientRect()
    onMove(inLimits(((clientX - left) / all) * 100))
  }
  const handleKey = (event: KeyboardEvent) => {
    const places: Record<string, number> = {
      ArrowLeft: width - STEP,
      ArrowRight: width + STEP,
      Home: SMALLEST,
      End: LARGEST,
    }
    const place = places[event.key]
    if (place === undefined) return
    event.preventDefault()
    onPlace(inLimits(place))
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: an <hr> cannot be moved
    <div
      role="separator"
      aria-label="Width of the document"
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuemin={SMALLEST}
      aria-valuemax={LARGEST}
      tabIndex={0}
      onPointerDown={({ currentTarget, pointerId }) => currentTarget.setPointerCapture(pointerId)}
      onPointerMove={handleMove}
      onLostPointerCapture={() => onPlace(width)}
      onDoubleClick={() => onPlace(50)}
      onKeyDown={handleKey}
      // one pixel is seen, and more of it can be taken
      className="relative z-10 w-px shrink-0 cursor-col-resize touch-none bg-border outline-hidden after:absolute after:inset-y-0 after:-inset-x-1 hover:bg-ring/50 focus-visible:bg-ring focus-visible:ring-1 focus-visible:ring-ring"
    />
  )
}
