import type { Point } from '@/ipc'
import { boxOf, grow, type Segment, segmentsOf, sharedLength, union } from './shapes.ts'
import type { Rect } from './types.ts'

/**
 * How an arrow is looked for, until there is a way: the space around a component, and how far from the two items.
 * Most ways are short, and a small part of a large diagram is quick to search.
 */
const TRIES = [
  { clearance: 12, reach: 160 },
  { clearance: 12, reach: 480 },
  { clearance: 12, reach: Number.POSITIVE_INFINITY },
  // what the checker asks for, then as close as it can be
  { clearance: 8, reach: Number.POSITIVE_INFINITY },
  { clearance: 4, reach: Number.POSITIVE_INFINITY },
]
/** Between the ends of two arrows on one side, and the least from its corner. */
const END_GAP = 12
/** How many places on one side an arrow can choose from. */
const DOORS = 3
const COST = { bend: 60, crossing: 40, onTop: 400 }

/** Right, down, left, up: the opposite is two further. */
const STEPS = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
] as const

/** Where an arrow can leave an item: on its border, and the point in front of it. */
type Door = { at: Point; out: Point; side: number; cost: number }

export type Around = {
  /** What an arrow goes around: the components and the titles, then the labels. */
  boxes: Rect[]
  labels: Rect[]
  /** The arrows that are there, and where they touch an item. */
  segments: Segment[]
  ends: Point[]
}

/** The path of one arrow with right angles, around the boxes and beside the other arrows. */
export function findRoute(from: Rect, to: Rect, around: Around): Point[] {
  for (const { clearance, reach } of TRIES) {
    const area = grow(union([from, to]), reach)
    const points = search(from, to, near(around, area), { clearance, reach })
    // on another arrow: a little further away, there can be a way beside it
    if (points && (reach !== TRIES[0]?.reach || !isOnArrow(points, around))) return points
  }
  return throughEverything(from, to)
}

function isOnArrow(points: Point[], { segments }: Around): boolean {
  return segmentsOf(points).some((part) =>
    segments.some((other) => sharedLength(part, other, 2) > END_GAP),
  )
}

function near({ boxes, labels, segments, ends }: Around, area: Rect): Around {
  if (area.w === Number.POSITIVE_INFINITY) return { boxes, labels, segments, ends }
  const isNear = (rect: Rect) =>
    rect.x < area.x + area.w &&
    rect.x + rect.w > area.x &&
    rect.y < area.y + area.h &&
    rect.y + rect.h > area.y
  return {
    boxes: boxes.filter(isNear),
    labels: labels.filter(isNear),
    segments: segments.filter((segment) => isNear(boxOf(segment))),
    ends,
  }
}

function search(
  from: Rect,
  to: Rect,
  around: Around,
  { clearance, reach: most }: (typeof TRIES)[number],
): Point[] | null {
  const walls = [...around.boxes, from, to].map((box) => grow(box, clearance))
  const labels = around.labels.map((label) => grow(label, 4))
  const isFree = ({ out }: Door) => !walls.some((wall) => isInside(out, wall))
  const starts = doorsOf(from, to, around.ends, clearance).filter(isFree)
  const goals = doorsOf(to, from, around.ends, clearance).filter(isFree)
  if (starts.length === 0 || goals.length === 0) return null

  // two lanes beside each box, so that arrows do not have to share one
  const lanes = (start: number, size: number) => [
    start - END_GAP,
    start,
    start + size,
    start + size + END_GAP,
  ]
  const outs = [...starts, ...goals].map(({ out }) => out)
  // further away, it does not know what is in the way
  const within = (values: number[], a: number, b: number) =>
    sorted(values).filter((value) => value >= a - most && value <= b + most)
  const xs = within(
    [
      ...outs.map(({ x }) => x),
      ...walls.flatMap(({ x, w }) => lanes(x, w)),
      ...labels.flatMap(({ x, w }) => [x, x + w]),
    ],
    Math.min(from.x, to.x),
    Math.max(from.x + from.w, to.x + to.w),
  )
  const ys = within(
    [
      ...outs.map(({ y }) => y),
      ...walls.flatMap(({ y, h }) => lanes(y, h)),
      ...labels.flatMap(({ y, h }) => [y, y + h]),
    ],
    Math.min(from.y, to.y),
    Math.max(from.y + from.h, to.y + to.h),
  )
  const prices = pricesOf(xs, ys, [...walls, ...labels], around.segments)
  const column = new Map(xs.map((x, index) => [x, index]))
  const row = new Map(ys.map((y, index) => [y, index]))
  // a state is a point of the grid and the direction of the arrow there
  const stateOf = ({ x, y }: Point, side: number) =>
    ((row.get(y) ?? 0) * xs.length + (column.get(x) ?? 0)) * 4 + side
  const xOf = (state: number) => xs[(state >> 2) % xs.length] ?? 0
  const yOf = (state: number) => ys[Math.floor((state >> 2) / xs.length)] ?? 0

  const goal = grow(to, clearance)
  const rest = (state: number) => {
    const [x, y] = [xOf(state), yOf(state)]
    const across = Math.max(goal.x - x, 0, x - goal.x - goal.w)
    const down = Math.max(goal.y - y, 0, y - goal.y - goal.h)
    // it has to turn to get there
    const isTurn = (state & 1) === 0 ? down > 0 : across > 0
    return across + down + (isTurn ? COST.bend : 0)
  }
  const best = new Float64Array(xs.length * ys.length * 4).fill(Number.POSITIVE_INFINITY)
  const before = new Int32Array(best.length).fill(-1)
  const done = new Uint8Array(best.length)
  const open = new Heap()
  const reach = (state: number, cost: number, previous: number) => {
    if (cost >= (best[state] ?? 0)) return
    best[state] = cost
    before[state] = previous
    open.push(state, cost + rest(state))
  }
  const doors = new Map(starts.map((door) => [stateOf(door.out, door.side), door]))
  for (const [state, door] of doors) reach(state, door.cost, -1)
  // an arrow arrives in the direction opposite to the side
  const arrivals = new Map(goals.map((door) => [stateOf(door.out, (door.side + 2) % 4), door]))
  let end: { state: number; door: Door; cost: number } | null = null

  for (let next = open.pop(); next; next = open.pop()) {
    const { item: state, cost: least } = next
    if (end && least >= end.cost) break
    if (done[state]) continue
    done[state] = 1
    const cost = best[state] ?? 0
    const door = arrivals.get(state)
    if (door && (!end || cost + door.cost < end.cost)) end = { state, door, cost: cost + door.cost }
    const side = state & 3
    const place = state >> 2
    for (const turn of [0, 1, 3]) {
      const toSide = (side + turn) % 4
      const { x: right, y: down } = STEPS[toSide] ?? STEPS[0]
      const x = (place % xs.length) + right
      const y = Math.floor(place / xs.length) + down
      if (x < 0 || y < 0 || x >= xs.length || y >= ys.length) continue
      const target = place + right + down * xs.length
      const price = (right !== 0 ? prices.across : prices.down)[Math.min(place, target)] ?? 0
      if (price < Number.POSITIVE_INFINITY)
        reach(target * 4 + toSide, cost + price + (turn === 0 ? 0 : COST.bend), state)
    }
  }
  if (!end) return null

  const points = [end.door.at]
  let first = end.state
  for (let state = end.state; state >= 0; state = before[state] ?? -1) {
    points.unshift({ x: xOf(state), y: yOf(state) })
    first = state
  }
  const start = doors.get(first)
  return start ? withoutStraights([start.at, ...points]) : null
}

/** What it costs to go from each point of the grid to the next one, across and down. */
function pricesOf(xs: number[], ys: number[], walls: Rect[], segments: Segment[]) {
  const steps = (values: number[]) =>
    values.map((value, index) => ({ start: value, end: values[index + 1] ?? value }))
  const [columns, rows] = [steps(xs), steps(ys)]
  const across = new Float64Array(xs.length * ys.length)
  const down = new Float64Array(xs.length * ys.length)
  rows.forEach((row, y) => {
    columns.forEach((column, x) => {
      across[y * xs.length + x] = column.end - column.start
      down[y * xs.length + x] = row.end - row.start
    })
  })

  /** Adds to every step across that is on a line within `lines` and meets `span`, or the same down. */
  const add = (
    isAcross: boolean,
    lines: [number, number],
    span: [number, number],
    cost: number,
  ) => {
    const [along, beside] = isAcross ? [columns, ys] : [rows, xs]
    const prices = isAcross ? across : down
    beside.forEach((line, index) => {
      if (line <= lines[0] || line >= lines[1]) return
      along.forEach(({ start, end }, step) => {
        if (start >= span[1] || end <= span[0]) return
        const at = isAcross ? index * xs.length + step : step * xs.length + index
        prices[at] = (prices[at] ?? 0) + cost
      })
    })
  }
  for (const { x, y, w, h } of walls) {
    add(true, [y, y + h], [x, x + w], Number.POSITIVE_INFINITY)
    add(false, [x, x + w], [y, y + h], Number.POSITIVE_INFINITY)
  }
  const gap = END_GAP - 2
  for (const segment of segments) {
    const { x, y, w, h } = boxOf(segment)
    const isAcross = h === 0
    if (isAcross) add(true, [y - gap, y + gap], [x, x + w], COST.onTop)
    else add(false, [x - gap, x + gap], [y, y + h], COST.onTop)
    // one step only: the one that has the line in it, or at its end
    if (isAcross) add(false, [x, x + w], [y - 0.5, y], COST.crossing)
    else add(true, [y, y + h], [x - 0.5, x], COST.crossing)
  }
  return { across, down }
}

function doorsOf(rect: Rect, other: Rect, ends: Point[], clearance: number): Door[] {
  return STEPS.flatMap((step, side) => {
    const isAcross = step.x !== 0
    const start = isAcross ? rect.y : rect.x
    const length = isAcross ? rect.h : rect.w
    const center = Math.round(start + length / 2)
    const opposite = Math.round(isAcross ? other.y + other.h / 2 : other.x + other.w / 2)
    const border = isAcross
      ? rect.x + (step.x > 0 ? rect.w : 0)
      : rect.y + (step.y > 0 ? rect.h : 0)
    const isUsed = (place: number) =>
      ends.some(({ x, y }) =>
        isAcross
          ? x === border && Math.abs(y - place) < END_GAP - 2
          : y === border && Math.abs(x - place) < END_GAP - 2,
      )
    // in front of the other item, an arrow is straight
    const places = [opposite, center]
    for (let away = END_GAP; away < length / 2; away += END_GAP) {
      places.push(center - away, center + away)
    }
    return [...new Set(places)]
      .filter((place) => place >= start + END_GAP && place <= start + length - END_GAP)
      .filter((place) => !isUsed(place))
      .slice(0, DOORS)
      .map((place) => {
        const at = isAcross ? { x: border, y: place } : { x: place, y: border }
        const out = { x: at.x + step.x * clearance, y: at.y + step.y * clearance }
        return { at, out, side, cost: Math.abs(place - center) / 2 }
      })
  })
}

/** When there is no way: from side to side, over what is there. */
export function throughEverything(from: Rect, to: Rect): Point[] {
  const middle = ({ x, y, w, h }: Rect) => ({
    x: Math.round(x + w / 2),
    y: Math.round(y + h / 2),
  })
  const [a, b] = [middle(from), middle(to)]
  if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) {
    const start = { x: b.x >= a.x ? from.x + from.w : from.x, y: a.y }
    const end = { x: b.x >= a.x ? to.x : to.x + to.w, y: b.y }
    const x = Math.round((start.x + end.x) / 2)
    return withoutStraights([start, { x, y: a.y }, { x, y: b.y }, end])
  }
  const start = { x: a.x, y: b.y >= a.y ? from.y + from.h : from.y }
  const end = { x: b.x, y: b.y >= a.y ? to.y : to.y + to.h }
  const y = Math.round((start.y + end.y) / 2)
  return withoutStraights([start, { x: a.x, y }, { x: b.x, y }, end])
}

/** Only the ends and the corners. Two points at least. */
function withoutStraights(points: Point[]): Point[] {
  const different = points.filter((point, index) => {
    const last = points[index - 1]
    return !last || last.x !== point.x || last.y !== point.y
  })
  const corners = different.filter((point, index) => {
    const [last, next] = [different[index - 1], different[index + 1]]
    if (!last || !next) return true
    return (
      !(last.x === point.x && point.x === next.x) && !(last.y === point.y && point.y === next.y)
    )
  })
  return corners.length > 1 ? corners : points.slice(0, 2)
}

function isInside({ x, y }: Point, rect: Rect): boolean {
  return x > rect.x && x < rect.x + rect.w && y > rect.y && y < rect.y + rect.h
}

function sorted(values: number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b)
}

/** Gives the cheapest item first. */
class Heap {
  #items: { item: number; cost: number }[] = []

  push(item: number, cost: number) {
    const items = this.#items
    let index = items.length
    items.push({ item, cost })
    while (index > 0) {
      const parent = (index - 1) >> 1
      if ((items[parent]?.cost ?? 0) <= cost) break
      this.#swap(index, parent)
      index = parent
    }
  }

  pop(): { item: number; cost: number } | undefined {
    const items = this.#items
    const [first] = items
    const last = items.pop()
    if (!last || items.length === 0) return first
    items[0] = last
    let index = 0
    while (true) {
      const costAt = (at: number) => items[at]?.cost ?? Number.POSITIVE_INFINITY
      const left = 2 * index + 1
      const child = costAt(left) <= costAt(left + 1) ? left : left + 1
      if (costAt(child) >= last.cost) return first
      this.#swap(index, child)
      index = child
    }
  }

  #swap(a: number, b: number) {
    const [one, two] = [this.#items[a], this.#items[b]]
    if (one && two) [this.#items[a], this.#items[b]] = [two, one]
  }
}
