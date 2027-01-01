import { useReactFlowStoreApi } from '@xyflow/react'
import { type Dispatch, type SetStateAction, useEffect, useRef } from 'react'
import type { ItemId } from '@/ipc'
import { useDrawingStore } from '@/stores/drawing-store'
import { isMarkSelected, selectMark, selectMarks, useToolStore } from '../draw/tool-store'
import { itemsIn, marksIn } from './items-in'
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
    let keptMarks: string[] = []
    return selectionStore.subscribe(({ userSelectionRect: box }, { userSelectionRect: last }) => {
      if (!box) return
      if (!last) {
        const { marks } = useDrawingStore.getState()
        const isMore = optionsStore.getState().multiSelectionActive
        kept = isMore ? latest.current.selection : []
        keptMarks = isMore
          ? marks.map(({ id }) => id).filter((id) => isMarkSelected(useToolStore.getState(), id))
          : []
        return keptMarks.length > 0 ? selectMarks(keptMarks) : selectMark(null)
      }
      const [x, y, zoom] = viewportStore.getState().transform
      const area = {
        x: (box.x - x) / zoom,
        y: (box.y - y) / zoom,
        w: box.width / zoom,
        h: box.height / zoom,
      }
      const next = [...new Set([...kept, ...itemsIn(latest.current.picture.geometry, area)])]
      onSelect((now) => (now.join() === next.join() ? now : next))
      const found = marksIn(useDrawingStore.getState().marks, area)
      const marks = [...new Set([...keptMarks, ...found])]
      if (marks.join() !== useToolStore.getState().markIds.join()) selectMarks(marks)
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
