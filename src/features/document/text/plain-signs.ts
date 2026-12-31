import { EditorView } from '@codemirror/view'

/** macOS writes “ for ", and — for --, a moment after the key. In Markdown and in code, that is another text. */
export const plainSigns = EditorView.domEventHandlers({
  beforeinput: (event) => {
    if (event.inputType !== 'insertReplacementText') return false
    const next = event.data ?? event.dataTransfer?.getData('text/plain') ?? ''
    if (!/[“”‘’«»„–—…]/.test(next)) return false
    event.preventDefault()
    return true
  },
})
