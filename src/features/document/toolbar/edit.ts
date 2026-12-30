export type Range = { from: number; to: number }
export type Change = Range & { insert: string }
/** What one button does to the text. The changes are in order and do not overlap. */
export type Edit = { changes: Change[]; selection: Range }
export type Action = (text: string, selection: Range) => Edit

/** The lines that a selection touches. One that ends at the start of a line does not touch it. */
export function linesOf(text: string, { from, to }: Range): Range[] {
  const lines: Range[] = []
  let start = from === 0 ? 0 : text.lastIndexOf('\n', from - 1) + 1
  while (true) {
    const next = text.indexOf('\n', start)
    const end = next === -1 ? text.length : next
    lines.push({ from: start, to: end })
    if (next === -1 || end + 1 >= to) return lines
    start = end + 1
  }
}

export const isBlank = (text: string, { from, to }: Range) => text.slice(from, to).trim() === ''

/** Where a place is after the changes. What is inserted at this very place goes before it or after it. */
export function moved(changes: Change[], place: number, insertedGoes: 'before' | 'after'): number {
  let shift = 0
  for (const { from, to, insert } of changes) {
    if (from > place || (from === place && to === place && insertedGoes === 'after')) break
    if (to > place) return from + shift + insert.length
    shift += insert.length - (to - from)
  }
  return place + shift
}
