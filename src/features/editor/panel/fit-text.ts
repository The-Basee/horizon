const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const split = (text: string) => Array.from(graphemes.segment(text), ({ segment }) => segment)

/** Visible characters, as the core counts them: an emoji is one. */
export const lengthOf = (text: string) => split(text).length

/**
 * The text on one line and inside its limit. What was just written ends at the caret: it is what is cut,
 * and never the text after it.
 */
export function fitText(text: string, caret: number, limit: number) {
  const line = text.replace(/[\r\n\u2028\u2029]/g, ' ')
  const after = line.slice(caret)
  const room = Math.max(0, limit - lengthOf(after))
  const before = split(line.slice(0, caret)).slice(0, room).join('')
  return { text: before + after, caret: before.length }
}
