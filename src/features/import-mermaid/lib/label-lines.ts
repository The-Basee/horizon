/** The lines of a label. HTML gives its text only: it is read by a document that runs and loads nothing. */
export function labelLines(label: string, isMarkdown = false): string[] {
  const text = label.replaceAll(/<br\s*\/?>|\\n/gi, '\n').replaceAll(/\bfa[a-z]?:fa-[\w-]+/g, '')
  const page = new DOMParser().parseFromString(text, 'text/html')
  for (const element of page.querySelectorAll('script, style')) element.remove()
  const content = page.body.textContent ?? ''
  return (isMarkdown ? content.replaceAll(/\*\*|__|[*`]/g, '') : content)
    .split('\n')
    .map((line) => line.replaceAll(/\s+/g, ' ').trim())
    .filter(Boolean)
}
