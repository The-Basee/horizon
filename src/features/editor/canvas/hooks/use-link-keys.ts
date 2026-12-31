import { type KeyboardEvent, useEffect } from 'react'
import type { Diagram, ItemId, Operation } from '@/ipc'
import { takesKeys } from '@/lib/takes-keys'
import { useToolStore } from '../../draw/tool-store'
import type { Save } from '../../panel/hooks/use-save'

interface LinkKeysOptions {
  diagram: Diagram
  selection: ItemId[]
  save: Save
  /** After the selected links and groups are deleted. */
  onDeleted: () => void
  onLink: (from: ItemId, to: ItemId) => void
}

/** Links without a pointer: with the arrow, Enter on one item and then on another. Delete removes the selected links and groups. */
export function useLinkKeys({ diagram, selection, save, onDeleted, onLink }: LinkKeysOptions) {
  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || takesKeys(event.target)) return
      if (event.key !== 'Delete' && event.key !== 'Backspace') return
      const isSelected = ({ id }: { id: ItemId }) => selection.includes(id)
      const operations: Operation[] = [
        ...(diagram.connections ?? [])
          .filter(isSelected)
          .map(({ id }) => ({ op: 'disconnect' as const, target: id })),
        // what a group holds stays
        ...(diagram.groups ?? [])
          .filter(isSelected)
          .map(({ id }) => ({ op: 'remove_group' as const, target: id })),
      ]
      if (operations.length === 0) return
      event.preventDefault()
      void save(operations).then((isSaved) => isSaved && onDeleted())
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [diagram, selection, save, onDeleted])

  return (event: KeyboardEvent) => {
    const { tool, linkFrom } = useToolStore.getState()
    const node = event.target instanceof Element ? event.target.closest('.react-flow__node') : null
    const id = node?.getAttribute('data-id')
    if (event.key !== 'Enter' || tool !== 'arrow' || !id || takesKeys(event.target)) return
    event.preventDefault()
    event.stopPropagation()
    if (linkFrom) onLink(linkFrom, id)
    else useToolStore.setState({ linkFrom: id })
  }
}
