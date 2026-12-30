import type { Geometry, Rect } from '@/layout'

/**
 * The places between two geometries, from 0 to 1. What is new is at its place at once, and the arrows
 * are the new ones: they are not deformed. Whole pixels, as in every geometry.
 */
export function mix(from: Geometry, to: Geometry, progress: number): Geometry {
  const between = (a: Rect | undefined, b: Rect): Rect => {
    if (!a) return b
    const at = (start: number, end: number) => Math.round(start + (end - start) * progress)
    return { x: at(a.x, b.x), y: at(a.y, b.y), w: at(a.w, b.w), h: at(a.h, b.h) }
  }
  return {
    ...to,
    boxes: Object.fromEntries(
      Object.entries(to.boxes).map(([id, box]) => [id, between(from.boxes[id], box)]),
    ),
    groups: Object.fromEntries(
      Object.entries(to.groups).map(([id, { frame, title }]) => {
        const before = from.groups[id]
        return [id, { frame: between(before?.frame, frame), title: between(before?.title, title) }]
      }),
    ),
  }
}
