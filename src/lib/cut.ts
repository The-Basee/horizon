const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** At most `longest` characters, the `…` included. Never in the middle of a character. */
export function cut(text: string, longest: number): string {
  const letters = [...graphemes.segment(text)]
  if (letters.length <= longest) return text
  const start = letters.slice(0, longest - 1).map(({ segment }) => segment)
  return `${start.join('').trimEnd()}…`
}
