import { create } from 'zustand'
import { commands, errorMessage, type KitList } from '@/ipc'

type KitState = {
  /** Every icon, without the pictures. `null` until it is read. */
  list: KitList | null
  /** Why it could not be read. */
  failure: string | null
}

export const useKitStore = create<KitState>(() => ({ list: null, failure: null }))

let lastRequest = 0

/** Reads the icons of the kit, and those of this project. */
export async function loadKit(projectId: string | null): Promise<void> {
  lastRequest += 1
  const request = lastRequest
  let next: Partial<KitState>
  try {
    next = { list: await commands.listKit(projectId), failure: null }
  } catch (error) {
    next = { failure: errorMessage(error) }
  }
  // an old answer never replaces a newer one
  if (request === lastRequest) useKitStore.setState(next)
}
