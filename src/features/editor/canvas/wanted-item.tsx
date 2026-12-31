import { useCallback, useEffect } from 'react'
import type { ItemId } from '@/ipc'
import type { Geometry } from '@/layout'
import { rectOf } from '../draw/item-at'
import { useShownStore } from '../shown-store'
import { Reveal } from './reveal'

interface WantedItemProps {
  geometry: Geometry
  onSelect: (ids: ItemId[]) => void
}

/** Selects the component of a link of the document, and puts it in the middle. */
export function WantedItem({ geometry, onSelect }: WantedItemProps) {
  const id = useShownStore((state) => state.wantedItem)
  const rect = id ? rectOf(geometry, id) : undefined
  const isThere = rect !== undefined
  useEffect(() => {
    if (id && isThere) onSelect([id])
  }, [id, isThere, onSelect])
  const forget = useCallback(() => useShownStore.setState({ wantedItem: null }), [])
  return rect ? <Reveal rect={rect} isCentred onDone={forget} /> : null
}
