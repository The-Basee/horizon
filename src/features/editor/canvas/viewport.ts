import type { Viewport } from '@xyflow/react'
import type { Rect } from '@/layout'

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
