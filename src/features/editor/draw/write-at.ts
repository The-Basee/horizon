import type { Point } from '@/ipc'
import { MARK_TEXT } from '@/scene/mark-shape'
import { newMark, round } from './edit'
import { useToolStore } from './tool-store'

/** Starts a new text, whose first line is at this place. */
export function writeAt({ x, y }: Point) {
  const { color } = useToolStore.getState()
  const at = round({ x, y: y - MARK_TEXT.line / 2 })
  const writing = newMark({ type: 'text', at, text: '' }, color)
  useToolStore.setState({ tool: 'select', selectedId: null, markIds: [], writing })
}
