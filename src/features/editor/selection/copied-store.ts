import { create } from 'zustand'
import type { Copied } from './copied'

/**
 * What was copied, for every project. It stays in the app: the clipboard only has its names, so nothing that
 * another program put there is ever read as a part of a diagram.
 */
export const useCopiedStore = create<{ copied: Copied | null }>(() => ({ copied: null }))

/** Windows ends the lines of a text in its own way. */
export const isCopied = (text: string) =>
  text.replaceAll('\r\n', '\n') === useCopiedStore.getState().copied?.text
