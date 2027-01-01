import type { Diagram, ItemId, Point } from '@/ipc'
import { findRoute, throughEverything } from './router.ts'
import { enters, grow, overlaps, segmentsOf, union } from './shapes.ts'
import type { Geometry, Rect, Route } from './types.ts'

/** The space that an arrow keeps from a component that is not its own. */
const CLEARANCE = 8
/** Where a label can be on a part of its arrow. */
const LABEL_PLACES = [0.5, 0.35, 0.65, 0.2, 0.8]
/** Between an arrow and a label that has no room on it. */
const BESIDE = 2

/**
 * Draws the arrows that have no path, and those that what changed its place is now in the way of.
 * `loose`: the items whose own arrows are drawn again too.
 */
export function reroute(
  diagram: Diagram,
  geometry: Geometry,
  changed: Set<ItemId>,
  loose = changed,
): Geometry {
  const { boxes, groups, routes } = geometry
  const titles = Object.fromEntries(Object.entries(groups).map(([id, { title }]) => [id, title]))
  const rectOf = (id: ItemId) => boxes[id] ?? groups[id]?.frame
  const moved = [...changed].flatMap((id) => boxes[id] ?? titles[id] ?? [])
  const isInTheWay = ({ points, label }: Route) =>
    moved.some(
      (rect) =>
        segmentsOf(points).some((part) => enters(part, grow(rect, CLEARANCE))) ||
        (label !== undefined && overlaps(label.rect, rect)),
    )

  const isOld = (id: ItemId, from: ItemId, to: ItemId) => {
    const route = routes[id]
    if (!route?.points.length || loose.has(from) || loose.has(to)) return true
    return isInTheWay(withoutEnds(route))
  }
  const connections = diagram.connections ?? []
  const old = connections.filter(({ id, from, to }) => isOld(id, from, to))
  const oldIds = new Set(old.map(({ id }) => id))
  const kept = Object.entries(routes).filter(([id]) => !oldIds.has(id))

  const next = Object.fromEntries(kept)
  const segments = kept.flatMap(([, { points }]) => segmentsOf(points))
  const ends = kept.flatMap(([, { points }]) => endsOf(points))
  const labels = kept.flatMap(([, { label }]) => label?.rect ?? [])
  const items = [...Object.values(boxes), ...Object.values(titles)]
  const length = (from: ItemId, to: ItemId) => {
    const [a, b] = [rectOf(from), rectOf(to)]
    return a && b ? Math.abs(a.x - b.x) + Math.abs(a.y - b.y) : 0
  }
  // the short ones first: they have the fewest ways to go
  old.sort((a, b) => length(a.from, a.to) - length(b.from, b.to) || (a.id < b.id ? -1 : 1))
  for (const { id, from, to } of old) {
    const [start, end] = [rectOf(from), rectOf(to)]
    if (!start || !end) continue
    const points = findRoute(start, end, { boxes: items, labels, segments, ends })
    segments.push(...segmentsOf(points))
    ends.push(...endsOf(points))
    const label = routes[id]?.label
    if (!label) {
      next[id] = { points }
      continue
    }
    const rect = labelPlace(points, label.rect, [...items, ...labels])
    labels.push(rect)
    next[id] = { points, label: { ...label, rect } }
  }

  const bounds = union([
    ...Object.values(boxes),
    ...Object.values(groups).map(({ frame }) => frame),
    ...Object.values(next).flatMap(({ points, label }) => [
      ...points.map((point) => ({ ...point, w: 0, h: 0 })),
      ...(label ? [label.rect] : []),
    ]),
  ])
  return { ...geometry, bounds, routes: next }
}

/** The arrows of these items as simple lines, over what is there: quick enough to follow the pointer. */
export function simpleLines(diagram: Diagram, geometry: Geometry, moved: Set<ItemId>): Geometry {
  const { boxes, groups } = geometry
  const routes = { ...geometry.routes }
  for (const { id, from, to } of diagram.connections ?? []) {
    const [start, end] = [from, to].map((item) => boxes[item] ?? groups[item]?.frame)
    if (!start || !end || !(moved.has(from) || moved.has(to))) continue
    const points = throughEverything(start, end)
    const label = routes[id]?.label
    routes[id] = {
      points,
      ...(label && { label: { ...label, rect: labelPlace(points, label.rect, []) } }),
    }
  }
  return { ...geometry, routes }
}

const endsOf = (points: Point[]) => [points[0], points.at(-1)].flatMap((point) => point ?? [])

/** An arrow touches its own items: only what is between them can be in the way. */
function withoutEnds(route: Route): Route {
  const points = route.points.map((point) => ({ ...point }))
  const pull = (end: Point | undefined, next: Point | undefined) => {
    if (!end || !next) return
    const by = Math.min(CLEARANCE, Math.abs(next.x - end.x) + Math.abs(next.y - end.y))
    end.x += Math.sign(next.x - end.x) * by
    end.y += Math.sign(next.y - end.y) * by
  }
  pull(points[0], points[1])
  pull(points.at(-1), points.at(-2))
  return { ...route, points }
}

/**
 * On the longest part of the arrow that has a free place, first one that the label does not hide. When there is none,
 * just beside the arrow.
 */
function labelPlace(points: Point[], { w, h }: Rect, taken: Rect[]): Rect {
  const parts = segmentsOf(points)
    .map(({ a, b }) => {
      const length = Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
      return { a, b, length, isLong: length > (a.y === b.y ? w : h) + 2 * CLEARANCE }
    })
    .sort((a, b) => Number(b.isLong) - Number(a.isLong) || b.length - a.length)
  const placesAt = (side: number) =>
    parts.flatMap(({ a, b }) =>
      LABEL_PLACES.map((at) => ({
        x: Math.round(a.x + (b.x - a.x) * at - w / 2 + (a.y === b.y ? 0 : side * (w / 2 + BESIDE))),
        y: Math.round(a.y + (b.y - a.y) * at - h / 2 + (a.y === b.y ? side * (h / 2 + BESIDE) : 0)),
        w,
        h,
      })),
    )
  const places = [0, -1, 1].flatMap(placesAt)
  const free = places.find((place) => !taken.some((rect) => overlaps(rect, place)))
  return free ?? places[0] ?? { x: 0, y: 0, w, h }
}
