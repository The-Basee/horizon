import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { Annotation, EditorState, Transaction } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { useEffect, useEffectEvent, useRef } from 'react'
import type { ItemId } from '@/ipc'
import { apply } from '../toolbar/apply'
import { bold, italic } from '../toolbar/inline'
import { componentLinks } from './component-links'
import { difference, type LineEnd, lineEndOf, stay } from './line-ends'
import { look } from './look'
import { mention } from './mention'
import { plainSigns } from './plain-signs'
import { writing } from './writing'

/** Marks a text that did not come from the keyboard. */
const fromOutside = Annotation.define<true>()

interface MarkdownEditorProps {
  text: string
  onChange: (text: string) => void
  /** The person goes elsewhere. */
  onLeave: () => void
  /** Gives the editor to the toolbar, then `null`. */
  onReady: (view: EditorView | null) => void
  /** Shows a component on the canvas. */
  onShow: (id: ItemId) => void
}

/** Edits the Markdown itself, with its signs. */
export function MarkdownEditor({ text, onChange, onLeave, onReady, onShow }: MarkdownEditorProps) {
  const parent = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView | null>(null)
  const lineEnd = useRef<LineEnd>('\n')
  /** The text that was last given or received: the same one is not written again. */
  const known = useRef(text)

  const change = useEffectEvent((view: EditorView) => {
    const next = view.state.doc.toString()
    known.current = lineEnd.current === '\r\n' ? next.replaceAll('\n', '\r\n') : next
    onChange(known.current)
  })
  const leave = useEffectEvent(onLeave)
  const ready = useEffectEvent(onReady)
  const show = useEffectEvent(onShow)

  const stateOf = useEffectEvent((doc: string) =>
    EditorState.create({
      doc,
      extensions: [
        // lines that end in two ways keep their own end, as a character of the line
        lineEnd.current === 'mixed' ? EditorState.lineSeparator.of('\n') : [],
        history(),
        keymap.of([
          { key: 'Mod-b', run: (view) => apply(view, bold) },
          { key: 'Mod-i', run: (view) => apply(view, italic) },
          ...historyKeymap,
          ...defaultKeymap,
        ]),
        markdown({ base: markdownLanguage }),
        EditorView.lineWrapping,
        EditorView.perLineTextDirection.of(true),
        EditorView.contentAttributes.of({ 'aria-label': 'arch.md', spellcheck: 'true' }),
        look,
        writing,
        mention,
        componentLinks((id) => show(id)),
        EditorView.updateListener.of(({ docChanged, transactions, view }) => {
          const isOutside = transactions.some((one) => one.annotation(fromOutside))
          if (docChanged && !isOutside) change(view)
        }),
        plainSigns,
        EditorView.domEventHandlers({ blur: () => leave() }),
      ],
    }),
  )

  useEffect(() => {
    if (!parent.current) return
    lineEnd.current = lineEndOf(known.current)
    const view = new EditorView({ parent: parent.current, state: stateOf(known.current) })
    editor.current = view
    ready(view)
    return () => {
      ready(null)
      editor.current = null
      view.destroy()
    }
  }, [])

  useEffect(() => {
    const view = editor.current
    if (!view || text === known.current) return
    known.current = text
    const isOtherEnd = lineEndOf(text) !== lineEnd.current
    lineEnd.current = lineEndOf(text)
    const next = stateOf(text)
    const changes = difference(view.state.doc.toString(), next.doc.toString())
    const { anchor, head } = view.state.selection.main
    const selection = { anchor: stay(anchor, changes), head: stay(head, changes) }
    if (isOtherEnd) {
      // the editor cannot change how it splits lines: it starts again, at the same place
      const scroll = view.scrollSnapshot()
      view.setState(next)
      return view.dispatch({ selection, effects: scroll })
    }
    view.dispatch({
      changes,
      selection,
      // Undo is for what the person wrote
      annotations: [fromOutside.of(true), Transaction.addToHistory.of(false)],
    })
  }, [text])

  return <div ref={parent} className="h-full text-sm" />
}
