import { useCallback, useState } from 'react'
import { commands, errorMessage, type Operation } from '@/ipc'
import { useDiagramStore } from '@/stores/diagram-store'
import { hasItem } from '../../has-item'

/** Sends one batch. Answers whether it was saved. */
export type Save = (operations: Operation[]) => Promise<boolean>

/** Saves the changes of the person, and keeps why the last one was refused. */
export function useSave() {
  const [failure, setFailure] = useState<string | null>(null)
  const save = useCallback<Save>(async (operations) => {
    const { diagram, apply } = useDiagramStore.getState()
    // deleted while it was being edited: there is nothing left to change, and a message already says it
    if (operations.some((change) => 'target' in change && !hasItem(diagram, change.target))) {
      return false
    }
    try {
      await apply(operations)
      setFailure(null)
      return true
    } catch (error) {
      setFailure(errorMessage(error))
      return false
    }
  }, [])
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
  return { save, undo, failure, forgetFailure }
}
