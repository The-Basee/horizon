export type Source = {
  text: string
  /** How many lines are before it in the file, so that a message names the right line. */
  linesBefore: number
}

const FENCE = /^([ \t]*)(`{3,}|~{3,})[ \t]*mermaid\b[^\n]*\n([\s\S]*?)^[ \t]*\2[ \t]*$/gm

/** The Mermaid diagrams of a Markdown text. A text without a fence is one diagram. */
export function findSources(file: string): Source[] {
  const text = file.replaceAll('\r\n', '\n')
  const found = [...text.matchAll(FENCE)].map((match): Source => {
    const inside = match[3] ?? ''
    const start = match.index + match[0].indexOf('\n') + 1
    return { text: inside, linesBefore: text.slice(0, start).split('\n').length - 1 }
  })
  return found.length > 0 ? found : [{ text, linesBefore: 0 }]
}
