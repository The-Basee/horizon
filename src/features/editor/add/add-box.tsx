import type { ItemId } from '@/ipc'
import { useDiagramStore } from '@/stores/diagram-store'
import { connectDrop } from '../draw/drop'
import { useToolStore } from '../draw/tool-store'
import type { Apply } from '../panel/hooks/use-save'
import { addOperations, NEW } from './operations'
import { SearchBox } from './search-box'

interface AddBoxProps {
  projectId: string
  selection: ItemId[]
  apply: Apply
  onAdded: (id: ItemId) => void
  onClose: () => void
}

/** Adds what is typed, beside the selection or at the end of the arrow that was just drawn. */
export function AddBox({ projectId, selection, apply, onAdded, onClose }: AddBoxProps) {
  const diagram = useDiagramStore((state) => state.diagram)
  const dropped = useToolStore((state) => state.dropped)
  // an item that was removed meanwhile is left out
  const from = dropped
    ? [dropped.from]
    : selection.filter((id) => diagram?.components?.some((item) => item.id === id))
  return (
    <SearchBox
      mode="add"
      label="Add a component"
      placeholder="Type a name: PostgreSQL, Redis, API…"
      projectId={projectId}
      connects={dropped ? 'always' : from.length > 0 ? 'with-shift' : 'never'}
      onChoose={async ({ text, hit, isConnected }) => {
        const operations = addOperations({ text, hit, from: isConnected ? from : [] })
        const { [NEW]: id } = await apply(operations)
        connectDrop()
        if (id) onAdded(id)
      }}
      onClose={onClose}
    />
  )
}
