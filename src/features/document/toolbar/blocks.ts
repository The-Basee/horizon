import { type Action, isBlank, linesOf } from './edit'

/** Writes a block of its own after the selected lines, with the empty lines that Markdown wants around it. */
export function insert(block: string, select: string): Action {
  return (text, selection) => {
    const line = linesOf(text, selection).at(-1) ?? selection
    const isEmpty = isBlank(text, line)
    const from = isEmpty ? line.from : line.to
    const isApart = /(^|\n[ \t]*\n)$/.test(text.slice(0, from))
    const before = isApart ? '' : isEmpty ? '\n' : '\n\n'
    const after = /^(\n[ \t]*(\n|$)|$)/.test(text.slice(line.to)) ? '' : '\n'
    const start = from + before.length + block.indexOf(select)
    return {
      changes: [{ from, to: line.to, insert: before + block + after }],
      selection: { from: start, to: start + select.length },
    }
  }
}

export const table = insert('| Name | Description |\n| --- | --- |\n|  |  |', 'Name')

/** The picture that a linked folder receives: GitHub shows it too. */
export const DIAGRAM = 'horizon/diagram.svg'
export const insertDiagram = insert(`![Architecture](${DIAGRAM})`, 'Architecture')
