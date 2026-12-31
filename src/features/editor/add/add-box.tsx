import type { ItemId } from '@/ipc'
import { useDiagramStore } from '@/stores/diagram-store'
import { addOperations, around, NEW } from './operations'
import { SearchBox } from './search-box'

interface AddBoxProps {
  projectId: string
  selection: ItemId[]
  onAdded: (id: ItemId) => void
  onClose: () => void
}

/** Adds what is typed, beside the selection. */
export function AddBox({ projectId, selection, onAdded, onClose }: AddBoxProps) {
  const { diagram, apply } = useDiagramStore()
  const { group, from } = around(diagram ?? {}, selection)
  return (
    <SearchBox
      mode="add"
      label="Add a component"
      placeholder="Type a name: PostgreSQL, Redis, API…"
      projectId={projectId}
      canConnect={from.length > 0}
      onChoose={async ({ text, hit, isConnected }) => {
        const operations = addOperations({ text, hit, group, from: isConnected ? from : [] })
        const { created } = await apply(operations)
        const id = created[NEW]
        if (id) onAdded(id)
      }}
      onClose={onClose}
    />
  )
}
