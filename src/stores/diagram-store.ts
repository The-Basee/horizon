import { create } from 'zustand'
import {
  type BatchResult,
  commands,
  type Diagram,
  errorMessage,
  events,
  type Operation,
  type SavedLayout,
} from '@/ipc'

type DiagramState = {
  status: 'loading' | 'ready' | 'error'
  /** Why it cannot be shown. */
  message: string | null
  diagramId: string | null
  diagram: Diagram | null
  revision: number
  /** The saved places as JSON text. `null` when the layout must be computed again. */
  geometry: string | null
  /** Without `geometry`: the last places, which the new ones stay close to. */
  previous: SavedLayout | null
  /** Who made the last change: `user`, or `agent:<name>`. `null` until something changes. */
  actor: string | null
  /** Sends the changes. The screen follows when Rust says that they are saved. */
  apply: (operations: Operation[]) => Promise<BatchResult>
}

const closed = {
  status: 'loading',
  message: null,
  diagramId: null,
  diagram: null,
  revision: 0,
  geometry: null,
  previous: null,
  actor: null,
} as const

/** The open diagram, as Rust last sent it. Never edited by hand: every change is a batch. */
export const useDiagramStore = create<DiagramState>()((_set, get) => ({
  ...closed,
  apply: async (operations) => {
    const { diagramId } = get()
    if (diagramId === null) throw new Error('no diagram is open')
    return commands.applyBatch(diagramId, operations, null)
  },
}))

/** Shows a diagram and follows its changes, whoever makes them. Returns what stops it. */
export function openDiagram(diagramId: string): () => void {
  const { setState, getState } = useDiagramStore
  let isStopped = false
  let isReading = false
  let newest = 0
  let actor: string | null = null

  // events that arrive during a read are covered by one more read
  const read = async () => {
    if (isReading) return
    isReading = true
    let asked: number
    try {
      do {
        asked = newest
        const view = await commands.getDiagram(diagramId)
        if (isStopped) return
        if (getState().status !== 'ready' || view.revision >= getState().revision) {
          const { diagram, revision, geometry = null, previous = null } = view
          setState({
            status: 'ready',
            message: null,
            diagram,
            revision,
            geometry,
            previous,
            actor,
          })
        }
      } while (newest > asked && newest > getState().revision)
    } catch (error) {
      if (!isStopped) setState({ status: 'error', message: errorMessage(error) })
    } finally {
      isReading = false
    }
  }

  setState({ ...closed, diagramId })
  // listening comes first: a change between the first read and the listener would be lost
  const listening = events.diagramChanged.listen(({ payload }) => {
    if (isStopped || payload.diagram_id !== diagramId || payload.revision <= newest) return
    newest = payload.revision
    actor = payload.actor
    if (newest > getState().revision) void read()
  })
  listening.then(read, (error) => {
    if (!isStopped) setState({ status: 'error', message: errorMessage(error) })
  })

  return () => {
    isStopped = true
    // opened again, a diagram is read again: what is here can be old by then
    setState(closed)
    listening.then(
      (stop) => stop(),
      () => {},
    )
  }
}
