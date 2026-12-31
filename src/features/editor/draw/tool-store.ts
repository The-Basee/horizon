import { create } from 'zustand'
import type { ItemId, Mark, Point } from '@/ipc'

export type FigureForm = Extract<Mark['shape'], { type: 'figure' }>['form']
export type Tool = 'select' | 'hand' | 'pencil' | FigureForm | 'arrow' | 'line' | 'text'
export type ArrowLine = Extract<Mark['shape'], { type: 'arrow' }>['line']

/** An arrow that ends on an empty place, while the person chooses what to add there. */
type Dropped = {
  /** Not in the drawing yet. `null` once something was added. */
  mark: Mark | null
  from: ItemId
  /** The group where it ends. */
  group: ItemId | null
  /** On the screen. */
  at: Point
}

type ToolState = {
  tool: Tool
  /** Of the next mark. */
  color: Mark['color']
  line: ArrowLine
  selectedId: string | null
  /** The drawings that are selected together, or with items of the diagram. */
  markIds: string[]
  /** The first end of a link made with the keyboard. */
  linkFrom: ItemId | null
  /** The text that is written now. It may not be in the drawing yet. */
  writing: Mark | null
  dropped: Dropped | null
}

export const useToolStore = create<ToolState>()(() => ({
  tool: 'select',
  color: 'slate',
  line: 'straight',
  selectedId: null,
  markIds: [],
  linkFrom: null,
  writing: null,
  dropped: null,
}))

/** Another tool leaves the selection, which only Select has. */
export function takeTool(tool: Tool) {
  useToolStore.setState({ tool, selectedId: null, markIds: [], linkFrom: null })
}

export function selectMark(selectedId: string | null) {
  useToolStore.setState({ tool: 'select', selectedId, markIds: [], linkFrom: null })
}

/** The drawings that a frame or "Select all" takes. */
export function selectMarks(markIds: string[]) {
  useToolStore.setState({ tool: 'select', selectedId: null, markIds, linkFrom: null })
}

/** Every selected drawing. */
export const isMarkSelected = ({ selectedId, markIds }: ToolState, id: string) =>
  id === selectedId || markIds.includes(id)
