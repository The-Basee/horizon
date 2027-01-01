import { create } from 'zustand'
import { commands, errorMessage, type Mark } from '@/ipc'

/** The drawing before a change, or after it, and when that change was made. */
type Step = { marks: Mark[]; at: number }

type DrawingState = {
  /** After an error nothing can be drawn: a save would replace what could not be read. */
  status: 'loading' | 'ready' | 'error'
  diagramId: string | null
  marks: Mark[]
  /** What Undo and Redo go back to, since the project was opened. */
  past: Step[]
  future: Step[]
  /** Why the drawing was not read or not saved. */
  failure: string | null
  change: (marks: Mark[]) => void
  undo: () => void
  redo: () => void
  forgetFailure: () => void
}

const closed = {
  status: 'loading',
  diagramId: null,
  marks: [],
  past: [],
  future: [],
  failure: null,
} as const

const UNDO_STEPS = 100

/** One request at a time: a drawing that is opened again is read after its last save. */
let queue: Promise<unknown> = Promise.resolve()
function inOrder<T>(work: () => Promise<T>): Promise<T> {
  const answer = queue.then(work)
  queue = answer.catch(() => {})
  return answer
}

/** What the person drew over the open diagram. It is on the screen at once, and saved after. */
export const useDrawingStore = create<DrawingState>()((set, get) => {
  const show = (next: Pick<DrawingState, 'marks' | 'past' | 'future'>) => {
    const { status, diagramId } = get()
    if (status !== 'ready' || diagramId === null) return
    set({ ...next, failure: null })
    inOrder(() => commands.saveDrawing(diagramId, next.marks)).catch((error) => {
      if (get().diagramId === diagramId) set({ failure: `Not saved: ${errorMessage(error)}` })
    })
  }
  return {
    ...closed,
    marks: [],
    past: [],
    future: [],
    change: (marks) =>
      show({
        marks,
        past: [...get().past, { marks: get().marks, at: Date.now() }].slice(-UNDO_STEPS),
        future: [],
      }),
    undo: () => {
      const { past, marks, future } = get()
      const before = past.at(-1)
      if (!before) return
      show({
        marks: before.marks,
        past: past.slice(0, -1),
        future: [{ marks, at: before.at }, ...future],
      })
    },
    redo: () => {
      const { past, marks, future } = get()
      const [after, ...rest] = future
      if (after)
        show({ marks: after.marks, past: [...past, { marks, at: after.at }], future: rest })
    },
    forgetFailure: () => set({ failure: null }),
  }
})

/** Reads the drawing of a diagram. Returns what closes it. */
export function openDrawing(diagramId: string): () => void {
  const { setState } = useDrawingStore
  let isClosed = false
  setState({ ...closed, marks: [], past: [], future: [], diagramId })
  read(diagramId, () => isClosed)
  return () => {
    isClosed = true
  }
}

/** Reads it again after Rust changed it, when it is still the open one. */
export function reloadDrawing(diagramId: string) {
  read(diagramId, () => useDrawingStore.getState().diagramId !== diagramId)
}

function read(diagramId: string, isClosed: () => boolean) {
  const { setState } = useDrawingStore
  inOrder(() => commands.getDrawing(diagramId)).then(
    (marks) => {
      if (!isClosed()) setState({ status: 'ready', marks })
    },
    (error) => {
      if (isClosed()) return
      setState({ status: 'error', failure: `The drawing cannot be shown: ${errorMessage(error)}` })
    },
  )
}
