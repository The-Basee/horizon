import type { Diagram, ItemId, Point } from '@/ipc'
import type { Size, Sizes, Tokens } from './measure.ts'
import { GAP, isFree, type Room } from './room.ts'
import { contains, enters, grow, overlaps, segmentsOf, union } from './shapes.ts'
import { directionIn } from './tree.ts'
import type { Rect, Route } from './types.ts'

/** The space that the label of an arrow needs around it, between two components: along the arrow, and in its height. */
const LABEL_ROOM = { wide: 48, high: 28 }
/** Two places closer than this are the same one. */
const SAME_PLACE = 48
/** Further ones give no place: a large diagram has too many. */
const MOST_NEIGHBOURS = 15
/** What a place costs, in pixels of arrow. */
const COST = { wrongSide: 200, tooClose: 200, onArrow: 150, push: 400 }

type Link = {
  rect: Rect
  /** The new item comes after it, in the direction of what holds the two. */
  isAfter: boolean
  isDown: boolean
  /** The least space between the two, across and down. */
  gap: Size
}

type Options = { diagram: Diagram; sizes: Sizes; tokens: Tokens; routes: Route[] }

/** Free places for a new item, the best one first: near what it is connected to, else near the last one of its group. */
export function placesFor(id: ItemId, room: Room, options: Options): Rect[] {
  const { diagram, routes, tokens } = options
  const isDown = directionIn(diagram, room.holderOf(id)) === 'TB'
  const size = room.sizeOf(id)
  const links = linksOf(id, room, options)
  const others = room.othersOf(id)
  const inside = room.rects.get(room.holderOf(id))
  const siblings = siblingsOf(id, room)
  const end = (rect: Rect) => (isDown ? rect.y + rect.h : rect.x + rect.w)
  const last = siblings.toSorted((a, b) => end(b) - end(a))[0]

  // an empty group has room for its first member
  const { padding, header } = tokens.group
  const corner = { x: (inside?.x ?? 0) + padding, y: (inside?.y ?? 0) + header, ...size }
  const anchors = links.length > 0 ? links.map(({ rect }) => rect) : last ? [last] : []
  if (anchors.length === 0) return [corner]

  const near = (rect: Rect) => Math.min(...anchors.map((anchor) => apart(anchor, rect)))
  const nearest = (rects: Rect[]) =>
    rects.toSorted((a, b) => near(a) - near(b)).slice(0, MOST_NEIGHBOURS)
  const obstacles = [...nearest(siblings), ...nearest(others), ...(inside ? [corner] : [])]

  const along = (start: number, length: number, own: number, gaps: number[]) => [
    start,
    Math.round(start + (length - own) / 2),
    ...[GAP, ...gaps].flatMap((gap) => [start - own - gap, start + length + gap]),
  ]
  const gaps = { w: links.map(({ gap }) => gap.w), h: links.map(({ gap }) => gap.h) }
  const xs = new Set(obstacles.flatMap(({ x, w }) => along(x, w, size.w, gaps.w)))
  const ys = new Set(obstacles.flatMap(({ y, h }) => along(y, h, size.h, gaps.h)))

  // where a member does not make the frame grow
  const field = inside && {
    x: corner.x,
    y: corner.y,
    w: inside.w - 2 * padding,
    h: inside.h - header - padding,
  }
  const quick = (place: Rect) => toLinks(place) + (field ? outside(field, place) : 0)
  const toLinks = (place: Rect) => {
    if (links.length === 0 && last) return apart(last, place) + distance(last, place) / 4
    return links.reduce((sum, link) => sum + linkCost(link, place), 0)
  }
  const places = [...xs]
    .flatMap((x) => [...ys].map((y) => ({ x, y, ...size })))
    .map((place) => ({ place, cost: quick(place) }))
    .sort((a, b) => a.cost - b.cost || a.place.x - b.place.x || a.place.y - b.place.y)

  // the rest of the cost is slow to find, and only counts for the places that are near
  const best = []
  for (const { place, cost } of places) {
    if (best.length >= 40) break
    if (!isFree(place, others)) continue
    best.push({ place, cost: cost + frameCost(id, place, room) + arrowCost(place, routes) })
  }
  best.sort((a, b) => a.cost - b.cost)
  const chosen: Rect[] = []
  for (const { place } of best)
    if (chosen.every((other) => distance(other, place) >= SAME_PLACE)) chosen.push(place)
  return chosen
}

/** What is beside it in its group, or beside its group when that is new too. */
function siblingsOf(id: ItemId, room: Room): Rect[] {
  const holder = room.holderOf(id)
  const siblings = room
    .membersOf(holder)
    .flatMap((other) => (other === id ? [] : (room.rects.get(other) ?? [])))
  const isEnd = siblings.length > 0 || room.rects.has(holder) || !room.parents.has(holder)
  return isEnd ? siblings : siblingsOf(holder, room)
}

function linksOf(id: ItemId, room: Room, { diagram, sizes }: Options): Link[] {
  const holders = room.parents.get(id) ?? []
  return (diagram.connections ?? []).flatMap((connection): Link[] => {
    const { from, to } = connection
    const other = from === id ? to : to === id ? from : id
    const rect = room.rects.get(other)
    if (other === id || !rect) return []
    const around = room.parents.get(other) ?? []
    const both = holders.find((group) => around.includes(group))
    const isDown = directionIn(diagram, both) === 'TB'
    const label = sizes.labels.get(connection.id)
    const least = { w: isDown ? GAP : 2 * GAP, h: isDown ? 2 * GAP : GAP }
    const gap = label
      ? { w: label.w + LABEL_ROOM.wide, h: Math.max(least.h, label.h + LABEL_ROOM.high) }
      : least
    return [{ rect, isAfter: to === id, isDown, gap }]
  })
}

/** About the length of the arrow, and more when it would go back or has no room for its label. */
function linkCost({ rect, isAfter, isDown, gap }: Link, place: Rect): number {
  const turn = ({ x, y, w, h }: Rect): Rect =>
    isDown ? { x: y, y: x, w: h, h: w } : { x, y, w, h }
  const [from, to] = isAfter ? [turn(rect), turn(place)] : [turn(place), turn(rect)]
  const least = isDown ? { x: gap.h, y: gap.w } : { x: gap.w, y: gap.h }
  const space = to.x - from.x - from.w
  const across = Math.abs(from.y + from.h / 2 - to.y - to.h / 2)
  const isAhead = space >= 0
  const beside = Math.max(to.y - from.y - from.h, from.y - to.y - to.h)
  const isClose = isAhead ? space < least.x : beside < least.y
  const side = (isAhead ? 0 : COST.wrongSide) + (isClose ? COST.tooClose : 0)
  return apart(from, to) + across + side
}

/** How much wider and higher it must be to hold the place. */
function outside({ x, y, w, h }: Rect, place: Rect): number {
  return (
    Math.max(0, x - place.x) +
    Math.max(0, y - place.y) +
    Math.max(0, place.x + place.w - x - w) +
    Math.max(0, place.y + place.h - y - h)
  )
}

/** What the frames around it must grow, and what they would push. */
function frameCost(id: ItemId, place: Rect, room: Room): number {
  let cost = 0
  let held = place
  for (const group of room.parents.get(id) ?? []) {
    const frame = room.rects.get(group)
    const around = room.frameAround(group, [held])
    if (!around || (frame && contains(frame, around))) break
    held = frame ? union([frame, around]) : around
    // the closest one is counted already
    if (frame && group !== room.holderOf(id)) cost += outside(frame, held)
    const next = held
    cost += COST.push * room.othersOf(group).filter((other) => overlaps(other, next)).length
  }
  return cost
}

/** The arrows that would have to go around it. */
function arrowCost(place: Rect, routes: Route[]): number {
  const around = grow(place, 8)
  const crossed = routes.filter(
    ({ points, label }) =>
      segmentsOf(points).some((part) => enters(part, around)) ||
      (label !== undefined && overlaps(label.rect, around)),
  )
  return COST.onArrow * crossed.length
}

/** The space between two boxes, across and down. */
function apart(a: Rect, b: Rect): number {
  const between = (p: number, pw: number, q: number, qw: number) =>
    Math.max(0, q - p - pw, p - q - qw)
  return between(a.x, a.w, b.x, b.w) + between(a.y, a.h, b.y, b.h)
}

function distance(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}
