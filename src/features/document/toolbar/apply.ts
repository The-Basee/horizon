import type { EditorView } from '@codemirror/view'
import type { Action } from './edit'

/** Does what a button says on the selection, as one step of the history. */
export function apply(view: EditorView, action: Action): boolean {
  const { doc, selection } = view.state
  const { changes, selection: next } = action(doc.toString(), selection.main)
  view.dispatch({
    changes,
    selection: { anchor: next.from, head: next.to },
    scrollIntoView: true,
    userEvent: 'input',
  })
  view.focus()
  return true
}
