import { syntaxTree } from '@codemirror/language'
import type { Range } from '@codemirror/state'
import {
  Decoration,
  type DecorationSet,
  type EditorView,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view'

/** Each line has the direction of its own text. */
const line = Decoration.line({ attributes: { dir: 'auto' } })
/** Code is not a language that the system can correct, and it always goes from left to right. */
const codeLine = Decoration.line({ attributes: { dir: 'ltr', spellcheck: 'false' } })
const code = Decoration.mark({ attributes: { spellcheck: 'false' } })

function read(view: EditorView): DecorationSet {
  const found: Range<Decoration>[] = []
  const tree = syntaxTree(view.state)
  for (const { from, to } of view.visibleRanges) {
    const codeLines = new Set<number>()
    tree.iterate({
      from,
      to,
      enter: ({ name, from: start, to: end }) => {
        if (name === 'InlineCode') found.push(code.range(start, end))
        if (name !== 'FencedCode' && name !== 'CodeBlock') return
        let at = view.state.doc.lineAt(Math.max(start, from)).from
        while (at <= Math.min(end, to)) {
          codeLines.add(at)
          at = view.state.doc.lineAt(at).to + 1
        }
      },
    })
    let at = from
    while (at <= to) {
      const { from: start, to: end } = view.state.doc.lineAt(at)
      found.push((codeLines.has(start) ? codeLine : line).range(start))
      at = end + 1
    }
  }
  return Decoration.set(found, true)
}

/** The direction and the spelling correction of what is on the screen. */
export const writing = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = read(view)
    }
    update({ view, docChanged, viewportChanged, startState, state }: ViewUpdate) {
      // the rest of a long text is read a little later
      const isRead = syntaxTree(startState) !== syntaxTree(state)
      if (docChanged || viewportChanged || isRead) this.decorations = read(view)
    }
  },
  { decorations: (plugin) => plugin.decorations },
)
