export type Measure = (text: string) => number

const ELLIPSIS = '…'
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** Cuts the end of a line that is too long, with `…`. Never in the middle of a character. */
export function cutToWidth(line: string, width: number, measure: Measure): string {
  if (measure(line) <= width) return line
  const parts = [...graphemes.segment(line)].map(({ segment }) => segment)
  let fits = 0
  let tooLong = parts.length
  // each try measures the whole line: letters are joined in Arabic, so widths cannot be added up
  while (tooLong - fits > 1) {
    const middle = Math.floor((fits + tooLong) / 2)
    if (measure(parts.slice(0, middle).join('').trimEnd() + ELLIPSIS) <= width) fits = middle
    else tooLong = middle
  }
  return parts.slice(0, fits).join('').trimEnd() + ELLIPSIS
}

/** Breaks a text between words. What does not fit in the last line is cut. */
export function wrap(
  text: string,
  { width, maxLines, measure }: { width: number; maxLines: number; measure: Measure },
): { lines: string[]; cut: boolean } {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  while (words.length > 0 && lines.length < maxLines - 1) {
    let count = 1
    while (count < words.length && measure(words.slice(0, count + 1).join(' ')) <= width) count++
    const line = words.slice(0, count).join(' ')
    // a word longer than the line is cut here: the rest of the text would read as if it were whole
    if (measure(line) > width) break
    lines.push(line)
    words.splice(0, count)
  }
  if (words.length === 0) return { lines, cut: false }
  const rest = words.join(' ')
  const last = cutToWidth(rest, width, measure)
  return { lines: [...lines, last], cut: last !== rest }
}

/**
 * The label of an arrow is never cut (layout rule 4). Two lines when it is long, broken where the
 * longest line is the shortest.
 */
export function balance(text: string, width: number, measure: Measure): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const whole = words.join(' ')
  let best = { lines: whole ? [whole] : [], width: measure(whole) }
  if (best.width <= width) return best.lines
  for (let count = 1; count < words.length; count++) {
    const lines = [words.slice(0, count).join(' '), words.slice(count).join(' ')]
    const longest = Math.max(...lines.map(measure))
    if (longest < best.width) best = { lines, width: longest }
  }
  return best.lines
}
