/** Lines shown before and after the part that is not the same. */
const AROUND = 2

/** The part where two texts are not the same, by lines, with a little of what is around it. */
export function compare(mine: string, other: string) {
  const [a, b] = [mine.split(/\r?\n/), other.split(/\r?\n/)]
  const most = Math.min(a.length, b.length)
  let start = 0
  while (start < most && a[start] === b[start]) start++
  let end = 0
  while (end < most - start && a.at(-1 - end) === b.at(-1 - end)) end++
  const cut = (lines: string[]) => {
    const from = Math.max(0, start - AROUND)
    return {
      /** The number of the first line. */
      line: from + 1,
      text: lines.slice(from, lines.length - Math.max(0, end - AROUND)).join('\n'),
    }
  }
  return { mine: cut(a), other: cut(b) }
}
