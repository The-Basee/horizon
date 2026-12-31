import { useMemo } from 'react'
import { Export } from '@/features/export'
import { useToolStore } from './draw/tool-store'
import { useShownStore } from './shown-store'

/** Exports what the canvas shows. */
export function ExportButton() {
  const { picture, isCurrent, selection } = useShownStore()
  const markId = useToolStore((state) => state.selectedId)
  const markIds = useToolStore((state) => state.markIds)
  const chosen = useMemo(
    () => [...selection, ...markIds, ...(markId ? [markId] : [])],
    [selection, markIds, markId],
  )
  return <Export picture={picture} isCurrent={isCurrent} chosen={chosen} />
}
