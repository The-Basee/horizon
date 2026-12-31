import { useCallback, useRef, useState } from 'react'
import { commands, errorMessage, type ItemId, type Operation } from '@/ipc'
import { useDiagramStore } from '@/stores/diagram-store'
import { useDrawingStore } from '@/stores/drawing-store'
import { hasItem } from '../../has-item'

/** Sends one batch. Answers whether it was saved. */
export type Save = (operations: Operation[]) => Promise<boolean>

/** Sends one batch, and answers with the ids of what it created. It throws why it was refused. */
export type Apply = (operations: Operation[]) => Promise<Record<string, ItemId>>

/** The same, and answers the new ids by their `ref`. `null` when it was not saved. */
export type Send = (operations: Operation[]) => Promise<Record<string, ItemId> | null>
/** Connects two items. */
export type Link = (from: ItemId, to: ItemId) => Promise<ItemId | null>

/** Saves the changes of the person, and keeps why the last one was refused. */
export function useSave() {
  const [failure, setFailure] = useState<string | null>(null)
  /** The last connection, when its two ends already had the same one. */
  const [repeated, setRepeated] = useState<ItemId | null>(null)
  /** The changes of the person in a row, at the end of the history, and the drawing they were made over. */
  const last = useRef({ revision: -1, count: 0, marks: useDrawingStore.getState().marks })
  const isLast = useCallback(() => {
    const { revision, count, marks } = last.current
    const isNewest = useDiagramStore.getState().revision <= revision
    return count > 0 && isNewest && useDrawingStore.getState().marks === marks
  }, [])

  const apply = useCallback<Apply>(
    async (operations) => {
      const count = isLast() ? last.current.count : 0
      const { revision, created } = await useDiagramStore.getState().apply(operations)
      const { marks } = useDrawingStore.getState()
      last.current = { revision, count: count + 1, marks }
      setFailure(null)
      return created
    },
    [isLast],
  )
  const send = useCallback<Send>(
    async (operations) => {
      const { diagram } = useDiagramStore.getState()
      // deleted while it was being edited: there is nothing left to change, and a message already says it
      if (operations.some((change) => 'target' in change && !hasItem(diagram, change.target))) {
        return null
      }
      try {
        return await apply(operations)
      } catch (error) {
        setFailure(errorMessage(error))
        return null
      }
    },
    [apply],
  )
  const save = useCallback<Save>(async (operations) => (await send(operations)) !== null, [send])
  /** Answers with the id of the new connection. */
  const link = useCallback<Link>(
    async (from, to) => {
      const { connections } = useDiagramStore.getState().diagram ?? {}
      const isRepeated = connections?.some((other) => other.from === from && other.to === to)
      const id = (await send([{ op: 'connect', ref: 'link', from, to }]))?.link ?? null
      setRepeated(isRepeated ? id : null)
      return id
    },
    [send],
  )
  const undo = useCallback(async () => {
    const { diagramId } = useDiagramStore.getState()
    if (diagramId === null) return
    try {
      const step = await commands.undo(diagramId)
      if (step) last.current = { ...last.current, revision: step.revision }
      setFailure(null)
    } catch (error) {
      setFailure(errorMessage(error))
    }
  }, [])
  const undoChange = useCallback(() => {
    if (!isLast()) return false
    last.current.count -= 1
    void undo()
    return true
  }, [isLast, undo])
  const forgetFailure = useCallback(() => setFailure(null), [])
  return {
    apply,
    save,
    send,
    link,
    repeated,
    undo,
    undoChange,
    failure,
    /** Says why a change was not sent. */
    refuse: setFailure,
    forgetFailure,
  }
}
