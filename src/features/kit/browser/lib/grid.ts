import type { Section } from './sections'

/** In pixels, as in the design. */
export const TILE = 88
export const GAP = 12
export const TITLE = 30
const ROW = TILE + GAP
const AFTER = 26
const NARROWEST_TILE = 115

export type Placed = Section & {
  top: number
  height: number
  /** The place of its first icon among all of them. */
  first: number
}

export function columnsIn(width: number): number {
  return Math.max(1, Math.floor((width + GAP) / (NARROWEST_TILE + GAP)))
}

/** Every height is known, so that only what is seen has to be drawn. */
export function place(sections: Section[], columns: number): Placed[] {
  let top = 0
  let first = 0
  return sections.map((section) => {
    const height = TITLE + Math.ceil(section.icons.length / columns) * ROW - GAP + AFTER
    const placed = { ...section, top, height, first }
    top += height
    first += section.icons.length
    return placed
  })
}

/** The rows of a section between two heights of the page: the first one, and the one after the last. */
export function rowsBetween(section: Placed, columns: number, from: number, to: number) {
  const rows = Math.ceil(section.icons.length / columns)
  const start = section.top + TITLE
  const clamp = (row: number) => Math.max(0, Math.min(row, rows))
  return {
    start: clamp(Math.floor((from - start) / ROW)),
    end: clamp(Math.ceil((to - start) / ROW)),
  }
}

/** Where an icon is on the page, with the title above it when it is in the first row. */
export function spanOf(sections: Placed[], columns: number, at: number) {
  const section = sections.findLast(({ first }) => first <= at)
  if (!section) return { top: 0, bottom: 0 }
  const row = Math.floor((at - section.first) / columns)
  const top = section.top + TITLE + row * ROW
  return { top: row === 0 ? section.top : top, bottom: top + TILE }
}

/** The icon that a key goes to, or `null` when the key does not move. */
export function moveTo(
  sections: Placed[],
  columns: number,
  at: number,
  key: string,
): number | null {
  const index = sections.findLastIndex(({ first }) => first <= at)
  const section = sections[index]
  const last = sections.at(-1)
  if (!section || !last) return null
  const end = last.first + last.icons.length - 1
  const column = (at - section.first) % columns
  switch (key) {
    case 'ArrowLeft':
      return Math.max(0, at - 1)
    case 'ArrowRight':
      return Math.min(end, at + 1)
    case 'Home':
      return 0
    case 'End':
      return end
    case 'ArrowDown': {
      const lastRow = Math.floor((section.icons.length - 1) / columns) * columns
      if (at - section.first < lastRow) {
        return Math.min(at + columns, section.first + section.icons.length - 1)
      }
      const next = sections[index + 1]
      return next ? next.first + Math.min(column, next.icons.length - 1) : at
    }
    case 'ArrowUp': {
      if (at - section.first >= columns) return at - columns
      const before = sections[index - 1]
      if (!before) return at
      const lastRow = Math.floor((before.icons.length - 1) / columns) * columns
      return before.first + Math.min(lastRow + column, before.icons.length - 1)
    }
    default:
      return null
  }
}
