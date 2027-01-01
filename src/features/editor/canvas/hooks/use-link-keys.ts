import type { KeyboardEvent } from 'react'
import type { ItemId } from '@/ipc'
import { takesKeys } from '@/lib/takes-keys'
import { useToolStore } from '../../draw/tool-store'

/** Links without a pointer: with the arrow, Enter on one item and then on another. */
export function useLinkKeys(onLink: (from: ItemId, to: ItemId) => void) {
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
