import { create } from 'zustand'
import type { ItemId } from '@/ipc'
import type { Picture } from './canvas/to-flow'

type ShownState = {
  /** What the canvas shows, or would show beside the document. `null` until there is something. */
  picture: Picture | null
  /** False while the layout of a newer diagram runs, or after it failed. */
  isCurrent: boolean
  selection: ItemId[]
}

/** What the title bar knows of the canvas under it. */
export const useShownStore = create<ShownState>()(() => ({
  picture: null,
  isCurrent: false,
  selection: [],
}))
