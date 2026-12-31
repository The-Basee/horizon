import { useReactFlowStoreApi } from '@xyflow/react'
import { type Dispatch, type SetStateAction, useEffect, useRef } from 'react'
import type { ItemId } from '@/ipc'
import { selectMark } from '../draw/tool-store'
import { itemsIn } from './items-in'
import type { Picture } from './to-flow'

interface SelectionBoxProps {
  picture: Picture
  selection: ItemId[]
  onSelect: Dispatch<SetStateAction<ItemId[]>>
}

/**
 * Selects what is in the box that React Flow draws. By itself it would also take a group that is only touched, and
 * every arrow of what is selected: Delete would then remove them.
 */
export function SelectionBox({ picture, selection, onSelect }: SelectionBoxProps) {
  const { selectionStore, viewportStore, optionsStore } = useReactFlowStoreApi()
  const latest = useRef({ picture, selection })
  useEffect(() => {
    latest.current = { picture, selection }
  })

  useEffect(() => {
    /** With Shift, what was selected before stays. */
    let kept: ItemId[] = []
    return selectionStore.subscribe(({ userSelectionRect: box }, { userSelectionRect: last }) => {
      if (!box) return
      if (!last) {
        kept = optionsStore.getState().multiSelectionActive ? latest.current.selection : []
        return selectMark(null)
      }
      const [x, y, zoom] = viewportStore.getState().transform
      const found = itemsIn(latest.current.picture, {
        x: (box.x - x) / zoom,
        y: (box.y - y) / zoom,
        w: box.width / zoom,
        h: box.height / zoom,
      })
      const next = [...new Set([...kept, ...found])]
      onSelect((now) => (now.join() === next.join() ? now : next))
    })
  }, [selectionStore, viewportStore, optionsStore, onSelect])

  useEffect(() => {
    // WebKit also selects text with this drag, up to the panel at the side, and paints it blue
    const handleSelectStart = (event: Event) => {
      if (selectionStore.getState().userSelectionRect) event.preventDefault()
    }
    document.addEventListener('selectstart', handleSelectStart)
    return () => document.removeEventListener('selectstart', handleSelectStart)
  }, [selectionStore])
  return null
}
