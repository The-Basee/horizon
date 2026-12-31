import { useLayoutEffect } from 'react'
import type { Mark, Point } from '@/ipc'
import { isShortcut } from '@/lib/shortcuts'
import { takesKeys } from '@/lib/takes-keys'
import { useDrawingStore } from '@/stores/drawing-store'
import { carried, moved, put } from '../edit'
import { isMarkSelected, takeTool, useToolStore } from '../tool-store'
import { TOOLS } from '../tools'

const STEPS: Record<string, Point> = {
  ArrowLeft: { x: -8, y: 0 },
  ArrowRight: { x: 8, y: 0 },
  ArrowUp: { x: 0, y: -8 },
  ArrowDown: { x: 0, y: 8 },
}

/** The keys of the tools, and those that move or turn the selected drawings. */
export function useDrawKeys() {
  useLayoutEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || takesKeys(event.target)) return
      const { status, marks, change } = useDrawingStore.getState()
      const state = useToolStore.getState()
      if (status !== 'ready') return
      const use = (action: () => void) => {
        event.preventDefault()
        action()
      }
      const next = TOOLS.find(({ tool }) => isShortcut(event, tool))
      if (next) return use(() => takeTool(next.tool))
      const hasMarks = state.selectedId !== null || state.markIds.length > 0
      if (event.key === 'Escape' && (hasMarks || state.tool !== 'select')) {
        return use(() => takeTool('select'))
      }

      const isSelected = ({ id }: Mark) => isMarkSelected(state, id)
      const selected = marks.find(({ id }) => id === state.selectedId)
      const step = isShortcut(event, 'move') ? STEPS[event.key] : undefined
      if (step && marks.some(isSelected)) {
        // one that moves alone lets go of what it held on to
        const move = selected ? moved : carried
        use(() => change(marks.map((mark) => (isSelected(mark) ? move(mark, step) : mark))))
      } else if (selected?.shape.type === 'figure' && isShortcut(event, 'turn')) {
        const { shape } = selected
        const turn = event.key === 'ArrowLeft' ? -15 : 15
        const angle = ((shape.angle ?? 0) + turn + 360) % 360
        use(() => change(put(marks, { ...selected, shape: { ...shape, angle } })))
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])
}
