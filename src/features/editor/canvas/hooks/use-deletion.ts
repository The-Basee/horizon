import { useCallback, useEffect, useRef, useState } from 'react'
import type { ItemId } from '@/ipc'
import { agentOf } from '@/lib/agent-name'
import { useDiagramStore } from '@/stores/diagram-store'
import { hasItem } from '../../has-item'

export type Deletion = {
  /** The agent, as people know it. */
  by: string
  /** One undo brings the item back only while this is the last change. `null`: it never was. */
  revision: number | null
}

/** Tells when an agent deletes what the person selected. */
export function useDeletion(selection: ItemId[]) {
  const [deletion, setDeletion] = useState<Deletion | null>(null)
  const selected = useRef(selection)
  useEffect(() => {
    selected.current = selection
  }, [selection])

  useEffect(
    () =>
      useDiagramStore.subscribe((now, before) => {
        const by = agentOf(now.actor)
        if (!by || !now.diagram || now.diagramId !== before.diagramId) return
        // an item that was just added is selected before it is in the diagram: only a loss counts
        const isLost = (id: ItemId) => hasItem(before.diagram, id) && !hasItem(now.diagram, id)
        if (!selected.current.some(isLost)) return
        // several changes read at once: the last one may not be the deletion
        const isOnlyChange = now.revision === before.revision + 1
        setDeletion({ by, revision: isOnlyChange ? now.revision : null })
      }),
    [],
  )
  return { deletion, forgetDeletion: useCallback(() => setDeletion(null), []) }
}
