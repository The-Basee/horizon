import { syntaxTree } from '@codemirror/language'
import { type EditorState, Prec, StateEffect, StateField } from '@codemirror/state'
import { EditorView, keymap, showTooltip, type TooltipView } from '@codemirror/view'
import type { Component } from '@/ipc'
import { useDiagramStore } from '@/stores/diagram-store'
import { linkTo } from '../links'

const LIST = 'document-components'
const MOST = 8
/** An `@` that starts a word, and what is typed after it. An email address has none. */
const TYPED = /(?:^|[\s([|])@([^@\n]{0,80})$/

/** The list under an `@`. */
type Mention = { from: number; options: Component[]; active: number }

const close = StateEffect.define<null>()
const move = StateEffect.define<number>()

/** The components whose name has what was typed, those that start with it first. */
function find(state: EditorState, isOpen: boolean): Mention | null {
  const { head, empty } = state.selection.main
  const line = state.doc.lineAt(head)
  const typed = TYPED.exec(state.sliceDoc(line.from, head))?.[1]
  // it opens with the @ only: after Escape, it stays closed
  if (!empty || typed === undefined || (typed !== '' && !isOpen)) return null
  if (/Code/.test(syntaxTree(state).resolveInner(head, -1).name)) return null
  const text = typed.toLowerCase()
  const place = ({ name }: Component) => name.toLowerCase().indexOf(text)
  const options = (useDiagramStore.getState().diagram?.components ?? [])
    .filter((component) => place(component) !== -1)
    .sort(
      (a, b) => Number(place(a) > 0) - Number(place(b) > 0) || a.name.localeCompare(b.name, 'en'),
    )
    .slice(0, MOST)
  return options.length === 0 ? null : { from: head - typed.length - 1, options, active: 0 }
}

const mentioned = StateField.define<Mention | null>({
  create: () => null,
  update: (open, transaction) => {
    for (const effect of transaction.effects) {
      if (effect.is(close)) return null
      if (effect.is(move) && open) {
        const { length } = open.options
        return { ...open, active: (open.active + effect.value + length) % length }
      }
    }
    if (!transaction.docChanged && !transaction.selection) return open
    if (!open && !transaction.isUserEvent('input.type')) return null
    return find(transaction.state, open !== null)
  },
  provide: (field) => [
    showTooltip.from(field, (open) => open && { pos: open.from, create: list }),
    EditorView.contentAttributes.from(field, (open): Record<string, string> => {
      const active = open?.options[open.active]
      return active
        ? { 'aria-controls': LIST, 'aria-activedescendant': `${LIST}-${active.id}` }
        : {}
    }),
  ],
})

function choose(view: EditorView, component?: Component): boolean {
  const open = view.state.field(mentioned)
  const chosen = component ?? open?.options[open.active]
  if (!open || !chosen) return false
  const insert = linkTo(chosen)
  view.dispatch({
    changes: { from: open.from, to: view.state.selection.main.head, insert },
    selection: { anchor: open.from + insert.length },
    effects: close.of(null),
    userEvent: 'input.complete',
  })
  return true
}

function list(view: EditorView): TooltipView {
  const dom = document.createElement('div')
  const box = document.createElement('div')
  box.id = LIST
  box.role = 'listbox'
  box.ariaLabel = 'Components'
  box.className = 'max-w-80 rounded-md border bg-popover p-1 text-foreground text-sm shadow-lg'
  dom.append(box)
  const draw = () => {
    const open = view.state.field(mentioned)
    const lines = open?.options.map((component, index) => {
      const line = document.createElement('div')
      line.id = `${LIST}-${component.id}`
      line.role = 'option'
      line.ariaSelected = String(index === open.active)
      line.dir = 'auto'
      line.className =
        'cursor-default truncate rounded-sm px-2 py-0.5 hover:bg-muted aria-selected:bg-accent'
      line.textContent = component.name
      // the focus stays in the text
      line.addEventListener('mousedown', (event) => {
        event.preventDefault()
        choose(view, component)
      })
      return line
    })
    box.replaceChildren(...(lines ?? []))
  }
  draw()
  return { dom, update: draw }
}

const step = (by: number) => (view: EditorView) => {
  if (!view.state.field(mentioned)) return false
  view.dispatch({ effects: move.of(by) })
  return true
}
const leave = (view: EditorView) => {
  if (!view.state.field(mentioned)) return false
  view.dispatch({ effects: close.of(null) })
  return true
}

/** `@` opens the list of the components: the one that is chosen becomes a link. */
export const mention = [
  mentioned,
  // before the keys that move the cursor
  Prec.highest(
    keymap.of([
      { key: 'ArrowDown', run: step(1) },
      { key: 'ArrowUp', run: step(-1) },
      { key: 'Enter', run: choose },
      { key: 'Tab', run: choose },
      { key: 'Escape', run: leave },
    ]),
  ),
  EditorView.domEventHandlers({ blur: (_, view) => leave(view) && false }),
  EditorView.theme({ '.cm-tooltip': { border: 'none', backgroundColor: 'transparent' } }),
]
