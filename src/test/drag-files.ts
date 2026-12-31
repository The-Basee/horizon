import { act } from '@testing-library/react'
import { type DroppedFile, events, type FilesDragged } from '@/ipc'

async function drag(over: Element, payload: FilesDragged) {
  // jsdom has no layout
  document.elementFromPoint = () => over
  await act(() => events.filesDragged.emit(payload))
}

/** Holds files over an element, as the system tells it. */
export const holdFiles = (over: Element) => drag(over, { kind: 'over', x: 0, y: 0 })

/** Drops files on an element. The id of each one is its place in the list. */
export function dropFiles(on: Element, ...names: string[]) {
  const files: DroppedFile[] = names.map((name, id) => ({ id, name }))
  return drag(on, { kind: 'dropped', x: 0, y: 0, files })
}
