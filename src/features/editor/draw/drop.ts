import { useDrawingStore } from '@/stores/drawing-store'
import { put } from './edit'
import { useToolStore } from './tool-store'

/** What is added at the end of an arrow is connected by the diagram: the drawn arrow is not needed. */
export function connectDrop() {
  useToolStore.setState(({ dropped }) => ({
    selectedId: null,
    dropped: dropped && { ...dropped, mark: null },
  }))
}

/** Nothing more is added at the end of the arrow. When nothing was, it is a drawing like any other. */
export function endDrop() {
  const { dropped } = useToolStore.getState()
  if (!dropped) return
  useToolStore.setState({ dropped: null })
  const { marks, change } = useDrawingStore.getState()
  if (dropped.mark) change(put(marks, dropped.mark))
}
