import type { Rect } from '@/layout'

/** As wide as in the design (`w-79`). */
const WIDTH = 316
const GAP = 16

const clamp = (value: number, least: number, most: number) => Math.max(least, Math.min(value, most))

/** The top left of the box: beside the selection, or on the right of the canvas as in the design. Always inside it. */
export function placeBox(selected: Rect | null, pane: Rect): { x: number; y: number } {
  const first = pane.x + GAP
  const last = pane.x + pane.w - WIDTH - GAP
  if (!selected) return { x: Math.max(first, last), y: pane.y + pane.h * 0.4 }
  const after = selected.x + selected.w + GAP
  const before = selected.x - GAP - WIDTH
  const x = after <= last ? after : before >= first ? before : last
  return {
    x: clamp(x, first, last),
    y: clamp(selected.y, pane.y + GAP, pane.y + pane.h - GAP),
  }
}

/** The smallest rectangle around these elements, on the screen. */
export function frameOf(elements: Iterable<Element>): Rect | null {
  const rects = Array.from(elements, (element) => element.getBoundingClientRect())
  if (rects.length === 0) return null
  const x = Math.min(...rects.map(({ left }) => left))
  const y = Math.min(...rects.map(({ top }) => top))
  return {
    x,
    y,
    w: Math.max(...rects.map(({ right }) => right)) - x,
    h: Math.max(...rects.map(({ bottom }) => bottom)) - y,
  }
}
