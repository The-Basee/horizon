import type { Diagram, ItemId, Point } from '@/ipc'
import type { Tokens } from './measure.ts'
import { freePlaces } from './pins.ts'
import { Room } from './room.ts'
import { overlaps } from './shapes.ts'
import type { Geometry, Rect } from './types.ts'

/** What the person drops, and what "Fix" moves, is on this grid. */
const GRID = 8
/** How many of the nearest free places are tried for one component. */
const NEAREST = 20

export type PinConflict = {
  /** The components and the groups that touch and should not. */
  items: ItemId[]
  /** The pinned components that make them touch. */
  pinned: ItemId[]
}

type Places = Map<ItemId, Rect>
type Clash = [ItemId, ItemId]

/**
 * What the layout could not take apart, because the person placed it: two components on top of each other, or one
 * inside the frame of a group that does not hold it. `null` when nothing pinned is in the way.
 */
export function pinConflict(
  diagram: Diagram,
  geometry: Geometry,
  tokens: Tokens,
): PinConflict | null {
  const pins = pinsOf(diagram)
  if (pins.size === 0) return null
  const { room, clashes } = look(diagram, geometry, placesOf(diagram, geometry), tokens)
  const caused = clashes.filter((clash) => causesOf(room, [clash], pins).length > 0)
  if (caused.length === 0) return null
  return { items: [...new Set(caused.flat())], pinned: causesOf(room, caused, pins) }
}

/** The pins alone contradict each other: no layout of the rest can be without a defect. */
export function isImpossible(diagram: Diagram, geometry: Geometry, tokens: Tokens): boolean {
  const pins = pinsOf(diagram)
  const places = [...placesOf(diagram, geometry)].filter(([id]) => pins.has(id))
  return look(diagram, geometry, new Map(places), tokens).clashes.length > 0
}

/**
 * New places for the fewest pinned components, each one near and free, so that nothing touches any more.
 * shortcut: takes the best move one at a time, which can be one more than the fewest in a long chain of conflicts.
 * Try every set of components if that is ever seen.
 */
export function fixPins(
  diagram: Diagram,
  geometry: Geometry,
  tokens: Tokens,
): { id: ItemId; position: Point }[] {
  const pins = pinsOf(diagram)
  const places = placesOf(diagram, geometry)
  const moves = new Map<ItemId, Point>()
  let now = look(diagram, geometry, places, tokens)
  while (now.clashes.length > 0) {
    let best: { id: ItemId; place: Rect; left: number; distance: number } | null = null
    for (const id of causesOf(now.room, now.clashes, pins)) {
      const box = places.get(id)
      if (!box) continue
      for (const place of freePlaces(box, now.room.othersOf(id), GRID).slice(0, NEAREST)) {
        const next = new Map(places).set(id, place)
        const left = look(diagram, geometry, next, tokens).clashes.length
        const distance = Math.hypot(place.x - box.x, place.y - box.y)
        if (!best || left < best.left || (left === best.left && distance < best.distance)) {
          best = { id, place, left, distance }
        }
      }
    }
    if (!best || best.left >= now.clashes.length) break
    places.set(best.id, best.place)
    moves.set(best.id, { x: best.place.x, y: best.place.y })
    now = look(diagram, geometry, places, tokens)
  }
  return [...moves].map(([id, position]) => ({ id, position }))
}

function pinsOf({ components = [] }: Diagram): Set<ItemId> {
  return new Set(components.flatMap(({ id, pin }) => (pin ? [id] : [])))
}

function placesOf({ components = [] }: Diagram, { boxes }: Geometry): Places {
  return new Map(
    components.flatMap(({ id, pin }) => {
      const box = boxes[id]
      return box ? [[id, { ...box, ...pin }] as const] : []
    }),
  )
}

/** These components, the smallest frames around them, and each two of them that touch and should not. */
function look(diagram: Diagram, { groups }: Geometry, places: Places, tokens: Tokens) {
  const titles = Object.entries(groups).map(([id, { title }]) => [id, title] as const)
  const sizes = { boxes: places, titles: new Map(titles), labels: new Map(), text: {} }
  const room = new Room(diagram, sizes, tokens)
  for (const [id, rect] of places) room.rects.set(id, rect)
  const depth = ([id]: (typeof titles)[number]) => room.parents.get(id)?.length ?? 0
  for (const [id] of titles.sort((a, b) => depth(b) - depth(a))) room.fit(id, false)

  const items = [...room.rects]
  const clashes = items.flatMap(([a, rect], index) =>
    items.slice(index + 1).flatMap(([b, other]): Clash[] => {
      const isHeld = room.parents.get(a)?.includes(b) || room.parents.get(b)?.includes(a)
      return !isHeld && overlaps(rect, other) ? [[a, b]] : []
    }),
  )
  return { room, clashes }
}

/** The pinned components of what touches: themselves, or what a group holds. */
function causesOf({ parents }: Room, clashes: Clash[], pins: Set<ItemId>): ItemId[] {
  const items = new Set(clashes.flat())
  return [...pins].filter((id) => [id, ...(parents.get(id) ?? [])].some((item) => items.has(item)))
}
