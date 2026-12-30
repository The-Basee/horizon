/** `mixed` when some lines end like on Windows and others do not. */
export type LineEnd = '\n' | '\r\n' | 'mixed'

/** How the lines of a file end: the editor works with `\n`, and gives back what the file had. */
export function lineEndOf(text: string): LineEnd {
  if (!text.includes('\r')) return '\n'
  return /(^|[^\r])\n|\r(?!\n)/.test(text) ? 'mixed' : '\r\n'
}

/** Where a cursor goes when what is around it is replaced: as far from the start as before. */
export function stay(place: number, { from, to, insert }: ReturnType<typeof difference>): number {
  if (place >= to) return place + insert.length - (to - from)
  return Math.min(place, from + insert.length)
}

/** The one change that makes `next` from `old`: everything around it, the cursor included, stays in place. */
export function difference(old: string, next: string) {
  const most = Math.min(old.length, next.length)
  let start = 0
  while (start < most && old[start] === next[start]) start++
  let end = 0
  while (end < most - start && old.at(-1 - end) === next.at(-1 - end)) end++
  return { from: start, to: old.length - end, insert: next.slice(start, next.length - end) }
}
