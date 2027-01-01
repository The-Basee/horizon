import type { Viewport } from '@xyflow/react'
import type { Rect } from '@/layout'

/** How long the view takes to go somewhere. */
export const DURATION_MS = 200
export const ZOOM = { smallest: 0.1, largest: 4 }
/** Smaller than this, a diagram that opens cannot be read. */
export const SMALLEST_AT_OPENING = 0.25
/** The space kept around the diagram, on the screen. */
const MARGIN = 48

type Size = { width: number; height: number }

/** Shows the whole diagram, never larger than its real size. When even `smallest` is too large, shows its top left. */
export function fitTo(bounds: Rect, pane: Size, smallest = ZOOM.smallest): Viewport {
  const room = { w: pane.width - 2 * MARGIN, h: pane.height - 2 * MARGIN }
  const zoom = Math.min(1, Math.max(smallest, Math.min(room.w / bounds.w, room.h / bounds.h)))
  const start = (from: number, length: number, available: number) =>
    MARGIN + Math.max(0, (available - length * zoom) / 2) - from * zoom
  return { x: start(bounds.x, bounds.w, room.w), y: start(bounds.y, bounds.h, room.h), zoom }
}

/** The view still shows the whole diagram: the person did not move it since. */
export function isFitted(view: Viewport, bounds: Rect, pane: Size): boolean {
  return [fitTo(bounds, pane), fitTo(bounds, pane, SMALLEST_AT_OPENING)].some(
    ({ x, y, zoom }) =>
      Math.abs(view.x - x) < 1 && Math.abs(view.y - y) < 1 && Math.abs(view.zoom - zoom) < 0.001,
  )
}

export function isInView({ x, y, w, h }: Rect, view: Viewport, pane: Size): boolean {
  const [left, top] = [x * view.zoom + view.x, y * view.zoom + view.y]
  return (
    left >= 0 &&
    top >= 0 &&
    left + w * view.zoom <= pane.width &&
    top + h * view.zoom <= pane.height
  )
}

/** The view moved just enough to show an item, or `null` when it is already whole on the screen. */
export function reveal(item: Rect, { x, y, zoom }: Viewport, pane: Size): Viewport | null {
  const step = (start: number, length: number, available: number) => {
    if (start >= 0 && start + length <= available) return 0
    // the start wins when the item is larger than the pane
    return Math.max(MARGIN - start, Math.min(0, available - MARGIN - start - length))
  }
  const across = step(item.x * zoom + x, item.w * zoom, pane.width)
  const down = step(item.y * zoom + y, item.h * zoom, pane.height)
  return across === 0 && down === 0 ? null : { x: x + across, y: y + down, zoom }
}

/** The view with an item in its middle, as large as it is now. */
export function centre({ x, y, w, h }: Rect, { zoom }: Viewport, pane: Size): Viewport {
  return { x: pane.width / 2 - (x + w / 2) * zoom, y: pane.height / 2 - (y + h / 2) * zoom, zoom }
}
