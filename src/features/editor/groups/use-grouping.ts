import { Group } from 'lucide-react'
import { useCallback, useEffect, useMemo } from 'react'
import type { ItemId } from '@/ipc'
import { takesKeys } from '@/lib/takes-keys'
import { type Command, useCommands } from '@/stores/command-store'
import { useDiagramStore } from '@/stores/diagram-store'
import type { Send } from '../panel/hooks/use-save'
import { groupOperations, isInLimit, MOST_LEVELS, NEW_GROUP } from './make-group'

interface GroupingOptions {
  selection: ItemId[]
  send: Send
  /** Says why nothing was done. */
  refuse: (reason: string) => void
  onGrouped: (id: ItemId) => void
}

/** Puts the selection in a new group, with G or from "Search or run". `null` when nothing can be grouped. */
export function useGrouping({ selection, send, refuse, onGrouped }: GroupingOptions) {
  const diagram = useDiagramStore((state) => state.diagram)
  const operations = useMemo(
    () => (diagram ? groupOperations(diagram, selection) : []),
    [diagram, selection],
  )
  const group = useCallback(async () => {
    const [add] = operations
    if (!diagram || add?.op !== 'add_group') return
    if (!isInLimit(diagram, selection, add.group ?? null, 1)) {
      return refuse(`groups go at most ${MOST_LEVELS} levels deep`)
    }
    const id = (await send(operations))?.[NEW_GROUP.ref]
    if (id) onGrouped(id)
  }, [diagram, selection, operations, send, refuse, onGrouped])
  const canGroup = operations.length > 0

  useEffect(() => {
    if (!canGroup) return
    const handleKeyDown = (event: KeyboardEvent) => {
      const { target, key, metaKey, ctrlKey, altKey, repeat } = event
      if (event.defaultPrevented || repeat || metaKey || ctrlKey || altKey) return
      if (key.toLowerCase() !== 'g' || takesKeys(target)) return
      // or the letter is typed in the field that opens
      event.preventDefault()
      void group()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [canGroup, group])

  useCommands(
    useMemo<Command[]>(
      () =>
        canGroup
          ? [
              {
                id: 'group',
                label: 'Group the selection',
                group: 'Actions',
                icon: Group,
                run: () => void group(),
              },
            ]
          : [],
      [canGroup, group],
    ),
  )
  return canGroup ? group : null
}
