import type { Diagram, ItemId, Point } from '@/ipc'
import type { Tokens } from './measure.ts'
import { reroute, simpleLines } from './reroute.ts'
import { grow, overlaps, union } from './shapes.ts'
import { parentsOf } from './tree.ts'
import type { Geometry, Rect } from './types.ts'

/** Between a component that Horizon places and what the person arranged. */
const GAP = 24

const shifted = (rect: Rect, by: Point): Rect => ({ ...rect, x: rect.x + by.x, y: rect.y + by.y })

/**
 * The same picture with some items and all they hold moved, and their arrows drawn again. `isQuick`: as simple lines,
 * over what is there.
 */
export function moveItems(
  { diagram, geometry }: { diagram: Diagram; geometry: Geometry },
  items: ItemId[],
  by: Point,
  isQuick = false,
): Geometry {
  const moved = new Set(items)
  for (const [id, parents] of parentsOf(diagram)) {
    if (parents.some((parent) => items.includes(parent))) moved.add(id)
  }
  const boxes = Object.entries(geometry.boxes).map(([id, box]) => [
    id,
    moved.has(id) ? shifted(box, by) : box,
  ])
  const groups = Object.entries(geometry.groups).map(([id, { frame, title }]) => [
    id,
    moved.has(id) ? { frame: shifted(frame, by), title: shifted(title, by) } : { frame, title },
  ])
  const next = { boxes: Object.fromEntries(boxes), groups: Object.fromEntries(groups) }
  return (isQuick ? simpleLines : reroute)(diagram, { ...geometry, ...next }, moved)
}

/**
 * What the person placed is where they put it, whatever the layout says. The others stay beside what they are
 * connected to, out of the way, and each frame goes around its members.
 */
export function placePins(diagram: Diagram, automatic: Geometry, tokens: Tokens): Geometry {
  const components = diagram.components ?? []
  if (!components.some(({ pin }) => pin)) return automatic
  const parents = parentsOf(diagram)
  const boxes: Record<ItemId, Rect> = {}
  for (const { id, pin } of components) {
    const box = automatic.boxes[id]
    if (pin && box) boxes[id] = { ...box, ...pin }
  }

  const pinned = components.filter(({ id }) => boxes[id])
  const neighbours = (id: ItemId) =>
    (diagram.connections ?? []).flatMap(({ from, to }) =>
      from === id ? [to] : to === id ? [from] : [],
    )
  for (const { id, group } of components) {
    const box = automatic.boxes[id]
    if (boxes[id] || !box) continue
    const near = neighbours(id)
    const beside =
      pinned.find((other) => near.includes(other.id)) ??
      pinned.find((other) => group && other.group === group) ??
      pinned[0]
    const [before, now] = beside ? [automatic.boxes[beside.id], boxes[beside.id]] : []
    const by = before && now ? { x: now.x - before.x, y: now.y - before.y } : { x: 0, y: 0 }
    const others = Object.entries(framesOf(diagram, automatic, boxes, tokens))
      .filter(([other]) => !parents.get(id)?.includes(other))
      .map(([, { frame }]) => frame)
    boxes[id] = freePlace(shifted(box, by), [...Object.values(boxes), ...others])
  }

  const groups = framesOf(diagram, automatic, boxes, tokens)
  const isSame = (a?: Rect, b?: Rect) =>
    a && b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
  const changed = new Set([
    ...Object.keys(boxes).filter((id) => !isSame(boxes[id], automatic.boxes[id])),
    ...Object.keys(groups).filter((id) => !isSame(groups[id]?.frame, automatic.groups[id]?.frame)),
  ])
  return reroute(diagram, { ...automatic, boxes, groups }, changed)
}

/** Each frame around the members that have a place. An empty group stays where the layout puts it. */
function framesOf(
  diagram: Diagram,
  automatic: Geometry,
  boxes: Record<ItemId, Rect>,
  { group: { padding, header, labelX, labelY } }: Tokens,
): Geometry['groups'] {
  const parents = parentsOf(diagram)
  const depth = (id: ItemId) => parents.get(id)?.length ?? 0
  const rects: Record<ItemId, Rect> = { ...boxes }
  const frames: Geometry['groups'] = {}
  // the inside first: a frame goes around the frames that it holds
  const inside = [...(diagram.groups ?? [])].sort((a, b) => depth(b.id) - depth(a.id))
  for (const { id } of inside) {
    const place = automatic.groups[id]
    if (!place) continue
    const members = Object.keys(rects).filter((item) => parents.get(item)?.[0] === id)
    if (members.length === 0) {
      frames[id] = place
      rects[id] = place.frame
      continue
    }
    const { x, y, w, h } = union(members.flatMap((item) => rects[item] ?? []))
    const frame = {
      x: x - padding,
      y: y - header,
      w: Math.max(w + 2 * padding, place.title.w + 2 * labelX),
      h: h + header + padding,
    }
    frames[id] = { frame, title: { ...place.title, x: frame.x + labelX, y: frame.y + labelY } }
    rects[id] = frame
  }
  return frames
}

/** The closest place that touches nothing: here, or beside one of the others. */
function freePlace(box: Rect, others: Rect[]): Rect {
  return freePlaces(box, others)[0] ?? box
}

/** Every place beside one of the others that touches nothing, the closest first. On a grid of `step` pixels. */
export function freePlaces(box: Rect, others: Rect[], step = 1): Rect[] {
  const around = others.map((other) => grow(other, GAP - 1))
  const isFree = (place: Rect) => !around.some((other) => overlaps(other, place))
  const before = (value: number) => Math.floor(value / step) * step
  const after = (value: number) => Math.ceil(value / step) * step
  const xs = others.flatMap(({ x, w }) => [before(x - box.w - GAP), after(x + w + GAP)])
  const ys = others.flatMap(({ y, h }) => [before(y - box.h - GAP), after(y + h + GAP)])
  const distance = ({ x, y }: Rect) => Math.hypot(x - box.x, y - box.y)
  return [...new Set([box.x, ...xs])]
    .flatMap((x) => [...new Set([box.y, ...ys])].map((y) => ({ ...box, x, y })))
    .filter(isFree)
    .sort((a, b) => distance(a) - distance(b))
}
