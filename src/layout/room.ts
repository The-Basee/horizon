import type { Diagram, ItemId, Point } from '@/ipc'
import type { Size, Sizes, Tokens } from './measure.ts'
import { contains, grow, overlaps, union } from './shapes.ts'
import { parentsOf } from './tree.ts'
import type { Geometry, Rect } from './types.ts'

/** Between an item and what is pushed away from it, or placed beside it. */
export const GAP = 24
const ROOT = 'root'
/** Two items that push each other for ever: a frame and a pinned component, for example. */
const MOST_PUSHES = 1000

/** The boxes and the frames of a diagram while they find their places. */
export class Room {
  readonly rects = new Map<ItemId, Rect>()
  readonly parents: Map<ItemId, ItemId[]>
  readonly #members = new Map<ItemId, ItemId[]>()
  readonly #pinned: Set<ItemId>
  readonly #sizes: Sizes
  readonly #tokens: Tokens

  constructor(diagram: Diagram, sizes: Sizes, tokens: Tokens) {
    this.parents = parentsOf(diagram)
    for (const id of [...this.parents.keys()].sort()) {
      const holder = this.holderOf(id)
      this.#members.set(holder, [...(this.#members.get(holder) ?? []), id])
    }
    this.#pinned = new Set(diagram.components?.flatMap(({ id, pin }) => (pin ? [id] : [])))
    this.#sizes = sizes
    this.#tokens = tokens
  }

  holderOf(id: ItemId): ItemId {
    return this.parents.get(id)?.[0] ?? ROOT
  }

  isGroup(id: ItemId): boolean {
    return this.#sizes.titles.has(id)
  }

  membersOf(holder: ItemId): ItemId[] {
    return this.#members.get(holder) ?? []
  }

  /** The size of a component, or of a group that holds nothing. */
  sizeOf(id: ItemId): Size {
    const { padding, header, labelX } = this.#tokens.group
    const title = this.#sizes.titles.get(id)
    if (title) return { w: title.w + 2 * labelX, h: header + padding }
    return this.#sizes.boxes.get(id) ?? { w: 0, h: 0 }
  }

  /** What an item cannot touch: everything that has a place, but not what holds it, nor what it holds. */
  othersOf(id: ItemId): Rect[] {
    const holders = this.parents.get(id) ?? []
    return [...this.rects].flatMap(([other, rect]) =>
      other === id || holders.includes(other) || this.parents.get(other)?.includes(id)
        ? []
        : [rect],
    )
  }

  /** The smallest frame around the members that have a place, or around these. */
  frameAround(id: ItemId, rects = this.membersOf(id).flatMap((it) => this.rects.get(it) ?? [])) {
    if (rects.length === 0) return undefined
    const { padding, header } = this.#tokens.group
    const { x, y, w, h } = union(rects)
    const least = this.sizeOf(id)
    return {
      x: x - padding,
      y: y - header,
      w: Math.max(w + 2 * padding, least.w),
      h: h + header + padding,
    }
  }

  /** Makes a frame fit its members. It only gets smaller when a member left. */
  fit(id: ItemId, isTight: boolean): boolean {
    const old = this.rects.get(id)
    const { w, h } = this.sizeOf(id)
    const around = this.frameAround(id) ?? (old && { ...old, w, h })
    if (!around || (old && !isTight && contains(old, around))) return false
    const next = old && !isTight ? union([old, around]) : around
    this.rects.set(id, next)
    return !old || !contains(old, next) || !contains(next, old)
  }

  /**
   * Moves away what these items touch, by the missing distance only: to the right or down, whichever is less.
   * Each frame grows with what it holds, then pushes too. `false` when something pinned is in the way.
   */
  push(from: ItemId[]): boolean {
    const waiting = [...from]
    for (let count = 0; waiting.length > 0; count++) {
      if (count > MOST_PUSHES) return false
      const id = waiting.shift() ?? ''
      const rect = this.rects.get(id)
      if (!rect) continue
      const holder = this.holderOf(id)
      for (const other of this.membersOf(holder)) {
        const place = this.rects.get(other)
        if (other === id || !place || !overlaps(rect, place)) continue
        if (this.#isFixed(other)) return false
        const right = rect.x + rect.w + GAP - place.x
        const down = rect.y + rect.h + GAP - place.y
        this.#shift(other, right <= down ? { x: right, y: 0 } : { x: 0, y: down })
        waiting.push(other)
      }
      if (holder !== ROOT && this.fit(holder, false)) waiting.push(holder)
    }
    return true
  }

  /** The components that are where the person put them stay there, so their frames do too. */
  #isFixed(id: ItemId): boolean {
    return this.#pinned.has(id) || this.membersOf(id).some((member) => this.#isFixed(member))
  }

  #shift(id: ItemId, by: Point) {
    const rect = this.rects.get(id)
    if (rect) this.rects.set(id, { ...rect, x: rect.x + by.x, y: rect.y + by.y })
    for (const member of this.membersOf(id)) this.#shift(member, by)
  }

  /** The places of the boxes and of the groups, as a geometry has them. */
  places(): Pick<Geometry, 'boxes' | 'groups'> {
    const { labelX, labelY } = this.#tokens.group
    const boxes: Geometry['boxes'] = {}
    const groups: Geometry['groups'] = {}
    for (const [id, rect] of this.rects) {
      const title = this.#sizes.titles.get(id)
      if (title) {
        groups[id] = { frame: rect, title: { ...title, x: rect.x + labelX, y: rect.y + labelY } }
      } else boxes[id] = rect
    }
    return { boxes, groups }
  }
}

/** With the space that an item keeps from its neighbours. */
export function isFree(place: Rect, others: Rect[]): boolean {
  const around = grow(place, GAP - 1)
  return !others.some((other) => overlaps(around, other))
}
