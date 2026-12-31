import { type Action, type Change, isBlank, linesOf, moved } from './edit'

interface LineMark {
  /** What is written at the start of a line. */
  mark: string
  /** A line that already has it. */
  has: RegExp
  /** What it replaces. The first group stays: the spaces that place a line inside a list. */
  replaces: RegExp
  /** Without an empty line after it, the next line would belong to it. */
  isBlock: boolean
}

/** Puts a mark at the start of each selected line, or takes it away when all of them have it. */
function toggle({ mark, has, replaces, isBlock }: LineMark): Action {
  return (text, selection) => {
    const lines = linesOf(text, selection)
    const words = lines.filter((line) => !isBlank(text, line))
    const isOn = words.length > 0 && words.every(({ from, to }) => has.test(text.slice(from, to)))
    // a quote also covers the empty lines between its paragraphs
    const marked = words.length === 0 || mark === '> ' ? lines : words
    const changes = marked.map(({ from, to }): Change => {
      const [found = '', spaces = ''] = replaces.exec(text.slice(from, to)) ?? []
      return { from, to: from + found.length, insert: isOn ? spaces : spaces + mark }
    })
    const from = moved(changes, selection.from, 'before')
    const to = moved(changes, selection.to, 'before')
    const end = lines.at(-1)?.to ?? text.length
    const next = text.slice(end + 1).split('\n', 1)[0] ?? ''
    if (isBlock && !isOn && next.trim() !== '' && !has.test(next)) {
      changes.push({ from: end, to: end, insert: '\n' })
    }
    return { changes, selection: { from, to } }
  }
}

const ITEM = /^(\s*)(?:(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)?/

export const heading = toggle({
  mark: '## ',
  has: /^#{1,6}\s/,
  replaces: /^()(?:#{1,6}\s+)?/,
  isBlock: false,
})
export const list = toggle({
  mark: '- ',
  has: /^\s*[-*+]\s+(?!\[[ xX]\]\s)/,
  replaces: ITEM,
  isBlock: true,
})
export const checklist = toggle({
  mark: '- [ ] ',
  has: /^\s*[-*+]\s+\[[ xX]\]\s/,
  replaces: ITEM,
  isBlock: true,
})
export const quote = toggle({
  mark: '> ',
  has: /^>/,
  replaces: /^()(?:>\s?)?/,
  isBlock: true,
})
