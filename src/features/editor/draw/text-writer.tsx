import { useRef, useState } from 'react'
import type { Mark } from '@/ipc'
import { markTextWidth } from '@/lib/mark-text-width'
import { boundsOf } from '@/scene/mark-bounds'
import { MARK_TEXT, markPaint } from '@/scene/mark-shape'
import { themes } from '@/scene/theme'
import { useDrawingStore } from '@/stores/drawing-store'
import { put } from './edit'
import { selectMark, useToolStore } from './tool-store'

/** The limit of Rust. */
const MAX_TEXT = 2000

// outside the component: a new function at each render would take the focus back each time
function focusAndSelect(field: HTMLTextAreaElement | null) {
  field?.focus({ preventScroll: true })
  field?.select()
}

/** Writes a text at its place on the canvas. Enter is a new line; Escape or a click elsewhere keeps the text. */
export function TextWriter({ mark }: { mark: Mark }) {
  const { shape, color } = mark
  const [text, setText] = useState(shape.type === 'text' ? shape.text : '')
  const isDone = useRef(false)
  if (shape.type !== 'text') return null

  const finish = () => {
    // Escape removes the field, which then loses the focus
    if (isDone.current) return
    isDone.current = true
    const { marks, change } = useDrawingStore.getState()
    const written = text.trimEnd()
    useToolStore.setState({ writing: null })
    if (written === '') {
      if (shape.text) change(marks.filter(({ id }) => id !== mark.id))
      return
    }
    if (written !== shape.text) change(put(marks, { ...mark, shape: { ...shape, text: written } }))
    selectMark(mark.id)
  }

  const { w, h } = boundsOf({ ...mark, shape: { ...shape, text } }, markTextWidth)
  return (
    <textarea
      aria-label="Text on the canvas"
      ref={focusAndSelect}
      value={text}
      maxLength={MAX_TEXT}
      spellCheck={false}
      onChange={(event) => setText(event.target.value)}
      onBlur={finish}
      onKeyDown={(event) => {
        const isEnd = event.key === 'Enter' && (event.ctrlKey || event.metaKey)
        if (event.key !== 'Escape' && !isEnd) return
        event.preventDefault()
        event.stopPropagation()
        finish()
      }}
      className="nopan nowheel pointer-events-auto absolute start-0 top-0 resize-none overflow-hidden whitespace-pre bg-transparent outline-hidden"
      style={{
        // room for the next letter
        width: w + MARK_TEXT.size,
        height: h,
        transform: `translate(${shape.at.x}px, ${shape.at.y}px)`,
        fontSize: MARK_TEXT.size,
        lineHeight: `${MARK_TEXT.line}px`,
        fontWeight: MARK_TEXT.weight,
        color: markPaint(color, themes.dark).color,
        zIndex: 1101,
      }}
    />
  )
}
