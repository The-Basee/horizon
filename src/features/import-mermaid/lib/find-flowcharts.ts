export type Source = {
  text: string
  /** How many lines are before it in the file, so that a message names the right line. */
  linesBefore: number
}

const OPEN = /^[ \t]*(`{3,}|~{3,})[ \t]*mermaid\b/

/** The Mermaid diagrams of a Markdown text. A text without a fence is one diagram. */
export function findSources(file: string): Source[] {
  const text = file.replaceAll('\r\n', '\n')
  const lines = text.split('\n')
  const found: Source[] = []
  // line by line: one expression for the whole text takes minutes when many fences are never closed
  let fence: string | undefined
  let start = 0
  lines.forEach((line, index) => {
    if (fence === undefined) {
      fence = OPEN.exec(line)?.[1]
      start = index + 1
    } else if (line.trim() === fence) {
      const inside = lines.slice(start, index).map((other) => `${other}\n`)
      found.push({ text: inside.join(''), linesBefore: start })
      fence = undefined
    }
  })
  return found.length > 0 ? found : [{ text, linesBefore: 0 }]
}
