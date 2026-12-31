import { useCallback, useRef } from 'react'
import { commands, errorMessage, type HistoryStep, type ItemId } from '@/ipc'
import { agentOf } from '@/lib/agent-name'
import { useDiagramStore } from '@/stores/diagram-store'
import { useDrawingStore } from '@/stores/drawing-store'

/** "Undone: 8 changes by Claude Code", or what the person did. */
function textOf(what: string, { change }: HistoryStep, count: number): string {
  const agent = agentOf(change.actor)
  if (!agent || count === 0) return `${what}: ${change.text}`
  return `${what}: ${count} ${count === 1 ? 'change' : 'changes'} by ${agent}`
}

interface HistoryOptions {
  /** Says what was done. */
  say: (text: string) => void
  /** Says why nothing was done. */
  refuse: (reason: string) => void
}

/**
 * One history for the diagram, which Rust keeps, and for the drawing over it: the last of both is undone first,
 * whoever made it. The functions stay the same between renders.
 */
export function useHistory({ say, refuse }: HistoryOptions) {
  /** What was undone since the project was opened, the last at the end. */
  const undone = useRef<('diagram' | 'drawing')[]>([])
  /** A key that is held asks again before the answer. */
  const queue = useRef<Promise<void>>(Promise.resolve())
  const inOrder = useCallback(
    (work: (diagramId: string) => Promise<void>) => {
      queue.current = queue.current.then(async () => {
        const { diagramId } = useDiagramStore.getState()
        if (diagramId === null) return
        try {
          await work(diagramId)
        } catch (error) {
          refuse(errorMessage(error))
        }
      })
      return queue.current
    },
    [refuse],
  )

  const undo = useCallback(
    () =>
      inOrder(async (diagramId) => {
        const [last] = await commands.recentChanges(diagramId, 1)
        const drawing = useDrawingStore.getState()
        const drawnAt = drawing.past.at(-1)?.at
        if (drawnAt !== undefined && (!last || drawnAt >= last.at)) {
          drawing.undo()
          undone.current.push('drawing')
          return say('Undone: drawing')
        }
        const step = await commands.undo(diagramId)
        if (!step) return
        undone.current.push('diagram')
        say(textOf('Undone', step, step.changed_ids.length))
      }),
    [inOrder, say],
  )

  /** Takes back the last batches, while all of them are of this agent. */
  const undoBatches = useCallback(
    (actor: string, batches: number) =>
      inOrder(async (diagramId) => {
        const last = await commands.recentChanges(diagramId, batches)
        if (last.length < batches || last.some((change) => change.actor !== actor)) return
        const changed = new Set<ItemId>()
        for (let left = batches; left > 0; left -= 1) {
          const step = await commands.undo(diagramId)
          if (!step) return
          undone.current.push('diagram')
          for (const id of step.changed_ids) changed.add(id)
          if (left === 1) say(textOf('Undone', step, changed.size))
        }
      }),
    [inOrder, say],
  )

  const redo = useCallback(
    () =>
      inOrder(async (diagramId) => {
        // a change after an undo leaves nothing to do again on its side
        for (let next = undone.current.pop(); next; next = undone.current.pop()) {
          const drawing = useDrawingStore.getState()
          if (next === 'drawing' && drawing.future.length > 0) {
            drawing.redo()
            return say('Done again: drawing')
          }
          const step = next === 'diagram' ? await commands.redo(diagramId) : null
          if (step) return say(textOf('Done again', step, step.changed_ids.length))
        }
      }),
    [inOrder, say],
  )
  return { undo, undoBatches, redo }
}
