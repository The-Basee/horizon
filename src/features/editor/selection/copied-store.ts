import { create } from 'zustand'

/** The last copy, for every project: as another program sees it, and as Horizon does. */
export const useCopiedStore = create<{ copied: { text: string; json: string } | null }>(() => ({
  copied: null,
}))
