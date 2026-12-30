import type { ItemId, Point } from '@/ipc'

export type Rect = { x: number; y: number; w: number; h: number }

/** The lines to draw. `cut` when a part of the text did not fit and ends with `…`. */
export type TextLines = { name: string[]; subtitle: string[]; cut: boolean }

export type Route = { points: Point[]; label?: { rect: Rect; lines: string[] } }

/**
 * Where everything is, for one revision of a diagram. Used by the layout, the drawing and the
 * database. All positions are absolute.
 */
export type Geometry = {
  revision: number
  bounds: Rect
  boxes: Record<ItemId, Rect>
  groups: Record<ItemId, { frame: Rect; title: Rect }>
  routes: Record<ItemId, Route>
  text: Record<ItemId, TextLines>
}
