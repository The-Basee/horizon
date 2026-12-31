import { useEffect } from 'react'
import type { Point } from '@/ipc'
import { takesKeys } from '@/lib/takes-keys'
import { useDrawingStore } from '@/stores/drawing-store'
import { moved, put } from '../edit'
import { selectMark, type Tool, takeTool, useToolStore } from '../tool-store'

const TOOLS: Record<string, Tool> = {
  h: 'hand',
  v: 'select',
  s: 'rectangle',
  d: 'diamond',
  o: 'ellipse',
  r: 'arrow',
  l: 'line',
  p: 'pencil',
  t: 'text',
}
const STEPS: Record<string, Point> = {
  ArrowLeft: { x: -8, y: 0 },
  ArrowRight: { x: 8, y: 0 },
  ArrowUp: { x: 0, y: -8 },
  ArrowDown: { x: 0, y: 8 },
}

/** The keys of the tools, and those of the drawing that is selected. */
export function useDrawKeys(undoChange: () => boolean) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || takesKeys(event.target)) return
      const drawing = useDrawingStore.getState()
      const { tool, selectedId } = useToolStore.getState()
      if (drawing.status !== 'ready') return
      const key = event.key.toLowerCase()
      const use = (action: () => void) => {
        event.preventDefault()
        action()
      }
      if (event.ctrlKey || event.metaKey) {
        if (key === 'y' || (key === 'z' && event.shiftKey)) use(drawing.redo)
        else if (key === 'z') use(() => undoChange() || drawing.undo())
        return
      }
      const next = TOOLS[key]
      if (next && !event.shiftKey) use(() => takeTool(next))
      else if (key === 'escape' && (selectedId || tool !== 'select')) use(() => takeTool('select'))

      const selected = drawing.marks.find(({ id }) => id === selectedId)
      const step = event.shiftKey ? undefined : STEPS[event.key]
      if (!selected) return
      const { shape } = selected
      const turn = event.shiftKey ? { ArrowLeft: -15, ArrowRight: 15 }[event.key] : undefined
      if (turn && shape.type === 'figure') {
        const angle = ((shape.angle ?? 0) + turn + 360) % 360
        use(() => drawing.change(put(drawing.marks, { ...selected, shape: { ...shape, angle } })))
      } else if (step) use(() => drawing.change(put(drawing.marks, moved(selected, step))))
      else if (key === 'delete' || key === 'backspace') {
        use(() => {
          drawing.change(drawing.marks.filter(({ id }) => id !== selectedId))
          selectMark(null)
        })
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [undoChange])
}
