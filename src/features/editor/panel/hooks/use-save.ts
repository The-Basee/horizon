import { useCallback, useState } from 'react'
import { type BatchResult, commands, errorMessage, type Operation } from '@/ipc'
import { useDiagramStore } from '@/stores/diagram-store'
import { hasItem } from '../../has-item'

/** Sends one batch. Answers whether it was saved. */
export type Save = (operations: Operation[]) => Promise<boolean>

/** The same, and answers what it made. `null` when it was refused. */
export type Send = (operations: Operation[]) => Promise<BatchResult | null>

/** Saves the changes of the person, and keeps why the last one was refused. */
export function useSave() {
  const [failure, setFailure] = useState<string | null>(null)
  const send = useCallback<Send>(async (operations) => {
    const { diagram, apply } = useDiagramStore.getState()
    // deleted while it was being edited: there is nothing left to change, and a message already says it
    if (operations.some((change) => 'target' in change && !hasItem(diagram, change.target))) {
      return null
    }
    try {
      const result = await apply(operations)
      setFailure(null)
      return result
    } catch (error) {
      setFailure(errorMessage(error))
      return null
    }
  }, [])
  const save = useCallback<Save>(async (operations) => (await send(operations)) !== null, [send])
  const undo = useCallback(async () => {
    const { diagramId } = useDiagramStore.getState()
    if (diagramId === null) return
    try {
      await commands.undo(diagramId)
      setFailure(null)
    } catch (error) {
      setFailure(errorMessage(error))
    }
  }, [])
  const forgetFailure = useCallback(() => setFailure(null), [])
  return { save, send, undo, failure, forgetFailure }
}
