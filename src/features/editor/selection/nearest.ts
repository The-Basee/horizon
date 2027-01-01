import type { ItemId } from '@/ipc'
import type { Rect } from '@/layout'
import { parentsOf } from '@/layout/tree'
import type { Picture } from '../canvas/to-flow'
import { rectOf } from '../draw/item-at'

/** The way of each arrow key. */
const WAYS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}
const middleOf = ({ x, y, w, h }: Rect) => ({ x: x + w / 2, y: y + h / 2 })

/**
 * The closest item in the way of an arrow key, 45 degrees on each side. Not a group that holds the item, nor what the
 * item holds. Without a selection, the first component.
 */
export function nearest(
  { diagram, geometry }: Picture,
  from: ItemId | undefined,
  key: string,
): ItemId | null {
  const way = WAYS[key]
  const rect = from && rectOf(geometry, from)
  if (!way) return null
  if (!from || !rect) return diagram.components?.[0]?.id ?? null
  const parents = parentsOf(diagram)
  const start = middleOf(rect)
  const others = [...(diagram.components ?? []), ...(diagram.groups ?? [])].flatMap(({ id }) => {
    const other = rectOf(geometry, id)
    const isAround = parents.get(from)?.includes(id) || parents.get(id)?.includes(from)
    if (!other || id === from || isAround) return []
    const { x, y } = middleOf(other)
    const by = { x: x - start.x, y: y - start.y }
    const ahead = by.x * way.x + by.y * way.y
    const aside = Math.abs(by.x * way.y) + Math.abs(by.y * way.x)
    return ahead > 0 && aside <= ahead ? [{ id, distance: Math.hypot(by.x, by.y) }] : []
  })
  return others.sort((a, b) => a.distance - b.distance)[0]?.id ?? null
}
