import type { Diagram, ItemId, Point } from '@/ipc'
import { type Change, diff, movedItems, type Placed } from './changes.ts'
import { checkLayout } from './check/check-layout.ts'
import type { Sizes, Tokens } from './measure.ts'
import { placesFor } from './nearby.ts'
import { reroute } from './reroute.ts'
import { Room } from './room.ts'
import type { Geometry, Rect, Route } from './types.ts'

/** Above this part of the items, the diagram is another one: it is placed whole. */
const LARGE_CHANGE = 0.3
/** Up to this many items are placed one by one, even in a small diagram. */
const SMALL_CHANGE = 3
/** How many places are looked at for something new, while others have to move for it, and how many are drawn. */
const CHOICES = 6
const DRAWINGS = 3

type Options = {
  revision: number
  sizes: { before: Sizes; next: Sizes }
  tokens: Tokens
}

export type Attempt = { geometry: Geometry; defects: number; moved: number }

/**
 * The places of a diagram that changed a little: what was there stays as much as it can. `null` when the change is
 * too large. A result with defects is the best one that was found.
 */
export function placeChange(
  previous: Placed,
  next: Diagram,
  { revision, sizes, tokens }: Options,
): Attempt | null {
  const change = diff(previous, next, sizes)
  const { added, removed, resized, regrouped, isTurned } = change
  const changed = new Set([...added, ...removed, ...resized, ...regrouped]).size
  const all = (next.components?.length ?? 0) + (next.groups?.length ?? 0)
  if (isTurned || changed > Math.max(SMALL_CHANGE, all * LARGE_CHANGE)) return null

  const work = { previous, next, change, sizes, tokens }
  const rooms: { room: Room; isDone: boolean; moved: number }[] = []
  const tryPlaces = (reseated: ItemId[]) => {
    for (let choice = 0; choice < CHOICES; choice++) {
      const { room, isDone, hasChoice } = arrange(work, choice, reseated)
      const moved = movedItems(previous.geometry, room.places()).length
      rooms.push({ room, isDone, moved })
      const still = rooms.filter((room) => room.isDone && room.moved === 0)
      if (!hasChoice || still.length === DRAWINGS) break
    }
  }
  tryPlaces([])
  // in another group, a component can stay where it is, or go beside the others
  if (regrouped.length > 0) tryPlaces(regrouped)
  // a frame with a pin in it cannot move away from another pin, but the rest of what it holds can
  const [first] = rooms
  if (first && !rooms.some(({ isDone }) => isDone)) {
    const stuck = first.room.stuck()
    if (stuck.length > 0) tryPlaces(stuck)
  }
  // the arrows are the slow part: first those of the places where nothing overlaps and the least moves
  rooms.sort((a, b) => Number(b.isDone) - Number(a.isDone) || a.moved - b.moved)
  let best: Attempt | null = null
  for (const { room, moved } of rooms.slice(0, DRAWINGS)) {
    const { geometry, defects } = drawArrows(previous, next, { room, change, sizes, revision })
    if (!best || defects < best.defects) best = { geometry, defects, moved }
    if (defects === 0) break
  }
  return best
}

type Work = {
  previous: Placed
  next: Diagram
  change: Change
  sizes: { before: Sizes; next: Sizes }
  tokens: Tokens
}

/**
 * Gives a place to everything. `choice`: which place something new takes, from the best one. `reseated`: the
 * components that lose theirs and take another one, when they are not pinned.
 */
function arrange(work: Work, choice: number, reseated: ItemId[]) {
  const { previous, next, change, sizes, tokens } = work
  const { geometry } = previous
  const room = new Room(next, sizes.next, tokens)
  const pins = new Map(next.components?.map(({ id, pin }) => [id, pin]))
  const isComponent = (id: ItemId) => pins.has(id)
  const waiting = new Set([
    ...change.added.filter((id) => isComponent(id) || room.membersOf(id).length === 0),
    ...reseated.filter((id) => isComponent(id) && !pins.get(id)),
  ])

  for (const id of room.parents.keys()) {
    const pin = pins.get(id)
    const box = geometry.boxes[id]
    const size = room.sizeOf(id)
    if (pin) {
      room.rects.set(id, { ...pin, ...(box ? resized(box, id, sizes) : size) })
      waiting.delete(id)
    } else if (waiting.has(id)) continue
    else if (box) room.rects.set(id, { ...box, ...resized(box, id, sizes) })
    else {
      const frame = geometry.groups[id]?.frame
      if (frame) room.rects.set(id, frame)
    }
  }

  // a frame gets smaller only when it lost a member, and not when that leaves a defect
  const depth = (id: ItemId) => room.parents.get(id)?.length ?? 0
  const before = new Map(
    [...(previous.diagram.groups ?? []), ...(previous.diagram.components ?? [])].map(
      ({ id, group }) => [id, group],
    ),
  )
  const lost = [...change.removed, ...change.regrouped, ...change.moved]
  const left = new Set([
    ...(choice === 0 ? lost.map((id) => before.get(id)) : []),
    ...reseated.filter((id) => !change.regrouped.includes(id)).map((id) => room.holderOf(id)),
  ])
  const groups = (next.groups ?? []).map(({ id }) => id).sort((a, b) => depth(b) - depth(a))
  for (const id of groups) {
    if (waiting.has(id)) continue
    const holder = room.parents.get(id)?.[0]
    if (room.fit(id, left.has(id)) && left.has(id) && holder) left.add(holder)
  }
  const isChanged = (id: ItemId) => !isSame(room.rects.get(id), rectIn(geometry, id))
  let isDone = room.push([...room.rects.keys()].filter(isChanged))

  let hasChoice = lost.some((id) => before.get(id))
  const routes = Object.values(geometry.routes)
  while (waiting.size > 0) {
    const id = mostKnown([...waiting], next, room)
    waiting.delete(id)
    const places = placesFor(id, room, { diagram: next, sizes: sizes.next, tokens, routes })
    hasChoice ||= places.length > 1
    const place = places[Math.min(choice, places.length - 1)]
    if (place) room.rects.set(id, place)
    isDone = room.push([id]) && isDone
  }
  return { room, isDone, hasChoice }
}

/** A card can be larger than its text, to have room for its arrows: it keeps that room. */
function resized(box: Rect, id: ItemId, { before, next }: Work['sizes']) {
  const [old, size] = [before.boxes.get(id), next.boxes.get(id)]
  if (!old || !size) return { w: box.w, h: box.h }
  return { w: size.w + Math.max(0, box.w - old.w), h: size.h + Math.max(0, box.h - old.h) }
}

/** The new item with the most connections to what has a place. The same one whatever the order. */
function mostKnown(ids: ItemId[], { connections = [] }: Diagram, room: Room): ItemId {
  const known = (id: ItemId) =>
    connections.filter(
      ({ from, to }) => (from === id && room.rects.has(to)) || (to === id && room.rects.has(from)),
    ).length
  const [best = ''] = ids
    .map((id) => ({ id, count: known(id) }))
    .sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1))
    .map(({ id }) => id)
  return best
}

type Drawing = { room: Room; change: Change; sizes: Work['sizes']; revision: number }

/** Draws the arrows that changed, then once more with those that have a defect. */
function drawArrows(previous: Placed, next: Diagram, drawing: Drawing) {
  const { room, change, sizes, revision } = drawing
  const { geometry: old } = previous
  const places = room.places()
  const changed = new Set(
    [...room.rects.keys()].filter((id) => !isSame(room.rects.get(id), rectIn(old, id))),
  )
  const connections = next.connections ?? []
  const unplaced = (id: ItemId): Route => {
    const label = sizes.next.labels.get(id)
    return {
      points: [],
      ...(label && { label: { rect: { x: 0, y: 0, w: label.w, h: label.h }, lines: label.lines } }),
    }
  }
  const routes = Object.fromEntries(
    connections.map(({ id, from, to }) => {
      const [start, end] = [from, to].map((item) => moveOf(rectIn(old, item), room.rects.get(item)))
      const kept = change.edges.includes(id) ? undefined : keptRoute(old.routes[id], start, end)
      return [id, kept ?? unplaced(id)]
    }),
  )
  const { text } = sizes.next
  const draw = (geometry: Geometry, changed: Set<ItemId>) => {
    const drawn = reroute(next, geometry, changed, new Set())
    return { geometry: drawn, found: checkLayout(next, drawn).defects }
  }

  const first = draw({ ...old, ...places, revision, text, routes }, changed)
  if (first.found.length === 0) return { geometry: first.geometry, defects: 0 }
  const again = first.found.flatMap(({ items }) => items).filter((id) => routes[id])
  const second = draw(
    {
      ...first.geometry,
      routes: {
        ...first.geometry.routes,
        ...Object.fromEntries(again.map((id) => [id, unplaced(id)])),
      },
    },
    new Set(),
  )
  const best = second.found.length < first.found.length ? second : first
  return { geometry: best.geometry, defects: best.found.length }
}

/** How far an item moved. `null` when its size is another one. */
function moveOf(before?: Rect, after?: Rect): Point | null {
  if (!before || !after || before.w !== after.w || before.h !== after.h) return null
  return { x: after.x - before.x, y: after.y - before.y }
}

const shifted = <T extends Point>(place: T, { x, y }: Point): T => ({
  ...place,
  x: place.x + x,
  y: place.y + y,
})

export function shiftedRoute({ points, label }: Route, by: Point): Route {
  return {
    points: points.map((point) => shifted(point, by)),
    ...(label && { label: { ...label, rect: shifted(label.rect, by) } }),
  }
}

/** The path of an arrow whose two ends moved together. */
function keptRoute(route?: Route, start?: Point | null, end?: Point | null): Route | undefined {
  if (!route || !start || !end || start.x !== end.x || start.y !== end.y) return undefined
  return shiftedRoute(route, start)
}

/** The same picture, moved as a whole to where most of it was before. */
export function overlay(before: Geometry, after: Geometry): Geometry {
  const moves = Object.entries(after.boxes).flatMap(([id, { x, y }]) => {
    const old = before.boxes[id]
    return old ? [{ x: old.x - x, y: old.y - y }] : []
  })
  const middle = (values: number[]) =>
    values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0
  const by = { x: middle(moves.map(({ x }) => x)), y: middle(moves.map(({ y }) => y)) }
  const each = <T>(items: Record<ItemId, T>, move: (item: T) => T) =>
    Object.fromEntries(Object.entries(items).map(([id, item]) => [id, move(item)]))
  return {
    ...after,
    bounds: shifted(after.bounds, by),
    boxes: each(after.boxes, (box) => shifted(box, by)),
    groups: each(after.groups, ({ frame, title }) => ({
      frame: shifted(frame, by),
      title: shifted(title, by),
    })),
    routes: each(after.routes, (route) => shiftedRoute(route, by)),
  }
}

function rectIn({ boxes, groups }: Geometry, id: ItemId): Rect | undefined {
  return boxes[id] ?? groups[id]?.frame
}

function isSame(a?: Rect, b?: Rect): boolean {
  return (
    a !== undefined && b !== undefined && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
  )
}
