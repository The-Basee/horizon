import { create } from 'zustand'
import type { ItemId } from '@/ipc'
import type { Picture } from './canvas/to-flow'

type ShownState = {
  /** What the canvas shows, or would show beside the document. `null` until there is something. */
  picture: Picture | null
  /** False while the layout of a newer diagram runs, or after it failed. */
  isCurrent: boolean
  selection: ItemId[]
  /** The component of a link of the document, to show on the canvas. */
  wantedItem: ItemId | null
  /** The component to find in the document. */
  wantedLink: ItemId | null
}

/** What the parts of an open project know of the canvas, and ask of it. */
export const useShownStore = create<ShownState>()(() => ({
  picture: null,
  isCurrent: false,
  selection: [],
  wantedItem: null,
  wantedLink: null,
}))
