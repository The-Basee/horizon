import { syntaxTree } from '@codemirror/language'
import { type Range, StateEffect } from '@codemirror/state'
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view'
import type { ItemId } from '@/ipc'
import { isMac, shortcut } from '@/lib/platform'
import { useDiagramStore } from '@/stores/diagram-store'
import { componentOf, MISSING } from '../links'

const diagramChanged = StateEffect.define<null>()

function read(view: EditorView): DecorationSet {
  const { diagram } = useDiagramStore.getState()
  const there = new Set(diagram?.components?.map(({ id }) => id))
  const found: Range<Decoration>[] = []
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from,
      to,
      enter: ({ name, from: start, to: end, node }) => {
        const address = name === 'Link' ? node.getChild('URL') : null
        const id = address && componentOf(view.state.sliceDoc(address.from, address.to))
        // until the diagram is there, no link is a broken one
        if (!id || !diagram) return
        const isMissing = !there.has(id)
        found.push(
          Decoration.mark({
            class: isMissing ? 'underline decoration-destructive decoration-wavy' : '',
            attributes: isMissing
              ? { title: MISSING }
              : { title: `${shortcut('click')} shows it on the canvas`, 'data-component': id },
          }).range(start, end),
        )
      },
    })
  }
  return Decoration.set(found, true)
}

/** Marks the links whose component left the diagram. The others go to the canvas. */
export const componentLinks = (onShow: (id: ItemId) => void) => [
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      stop: () => void
      constructor(view: EditorView) {
        this.decorations = read(view)
        this.stop = useDiagramStore.subscribe(({ diagram }, before) => {
          if (diagram !== before.diagram) view.dispatch({ effects: diagramChanged.of(null) })
        })
      }
      update({ view, docChanged, viewportChanged, startState, state, transactions }: ViewUpdate) {
        const isRead = syntaxTree(startState) !== syntaxTree(state)
        const isOther = transactions.some(({ effects }) =>
          effects.some((effect) => effect.is(diagramChanged)),
        )
        if (docChanged || viewportChanged || isRead || isOther) this.decorations = read(view)
      }
      destroy() {
        this.stop()
      }
    },
    { decorations: (plugin) => plugin.decorations },
  ),
  EditorView.domEventHandlers({
    mousedown: ({ metaKey, ctrlKey, target }) => {
      if (!(isMac ? metaKey : ctrlKey) || !(target instanceof Element)) return false
      const link = target.closest<HTMLElement>('[data-component]')
      if (!link?.dataset.component) return false
      onShow(link.dataset.component)
      return true
    },
  }),
]
