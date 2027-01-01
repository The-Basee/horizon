import { useRef } from 'react'
import type { Diagram, ItemId } from '@/ipc'
import type { Geometry } from '@/layout'
import { hasItem } from '../has-item'
import { ComponentPanel } from './component-panel'
import { ConnectionPanel } from './connection-panel'
import { DiagramPanel } from './diagram-panel'
import { GroupPanel } from './group-panel'
import type { Save } from './hooks/use-save'
import { SeveralPanel } from './several-panel'

interface DetailsPanelProps {
  projectId: string
  diagram: Diagram
  geometry: Geometry | null
  selection: ItemId[]
  onSelect: (selection: ItemId[]) => void
  save: Save
  /** `null` when the selection cannot be grouped. */
  onGroup: (() => void) | null
}

/** What can be changed on the selection, at the side of the canvas. In a narrow window, over it. */
export function DetailsPanel({
  projectId,
  diagram,
  geometry,
  selection,
  onSelect,
  save,
  onGroup,
}: DetailsPanelProps) {
  const panel = useRef<HTMLElement>(null)
  // an item that was removed is not selected any more
  const present = selection.filter((id) => hasItem(diagram, id))
  const [id] = present
  const component = diagram.components?.find((item) => item.id === id)
  const group = diagram.groups?.find((item) => item.id === id)
  const connection = diagram.connections?.find((item) => item.id === id)

  /** What had the focus is about to leave. */
  const selectAndFocus = (next: ItemId[]) => {
    onSelect(next)
    panel.current?.focus()
  }

  return (
    <aside
      ref={panel}
      aria-label="Details"
      tabIndex={-1}
      // the web view of macOS paints the whole canvas again when what is in here changes: the first drag waited seconds
      className="contain-paint flex w-72 shrink-0 flex-col gap-5 overflow-y-auto border-s bg-background p-5 outline-hidden max-[1100px]:absolute max-[1100px]:inset-y-0 max-[1100px]:end-0 max-[1100px]:z-20"
    >
      {present.length > 1 ? (
        <SeveralPanel diagram={diagram} selection={present} save={save} onGroup={onGroup} />
      ) : component ? (
        <ComponentPanel
          key={id}
          projectId={projectId}
          diagram={diagram}
          component={component}
          geometry={geometry}
          save={save}
          onOpen={(next) => selectAndFocus([next])}
        />
      ) : group ? (
        <GroupPanel
          key={id}
          projectId={projectId}
          group={group}
          save={save}
          onDeleted={() => selectAndFocus([])}
        />
      ) : connection ? (
        <ConnectionPanel
          key={id}
          diagram={diagram}
          connection={connection}
          save={save}
          onDeleted={() => selectAndFocus([])}
        />
      ) : (
        <DiagramPanel diagram={diagram} save={save} />
      )}
    </aside>
  )
}
