import { Plus } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'

import { CanvasGrid } from '@/components/canvas-grid'
import { Button } from '@/components/ui/button'
import type { ItemId } from '@/ipc'
import { AddComponent } from '../add/add-component'
import { useFolder } from '../link/use-folder'
import { FlowCanvas } from './flow-canvas'
import { usePicture } from './hooks/use-picture'
import { Middle } from './middle'

interface CanvasProps {
  projectId: string
  diagramId: string
  /** The linked folder, which holds a picture of the diagram too. */
  folder?: string | null
  /** Back to the projects, when the diagram cannot be read. */
  onLeave: () => void
}

/** The diagram of a project, always the one that is saved. */
export function Canvas({ projectId, diagramId, folder, onLeave }: CanvasProps) {
  const pane = useRef<HTMLDivElement>(null)
  const { state, retry } = usePicture(diagramId)
  useFolder(projectId, folder, state.kind === 'shown' ? state.picture : null)
  const [selection, setSelection] = useState<ItemId[]>([])
  const [isAdding, setIsAdding] = useState(false)
  const [newId, setNewId] = useState<ItemId | null>(null)
  const forgetNew = useCallback(() => setNewId(null), [])

  return (
    <div
      ref={pane}
      // the focus comes back here when the box to add closes
      tabIndex={-1}
      aria-busy={state.kind === 'loading'}
      className="relative min-h-0 flex-1 outline-hidden"
    >
      {state.kind === 'loading' ? (
        <Middle>
          {/* most diagrams are there before it is seen */}
          <p className="animate-in fade-in fill-mode-both text-muted-foreground delay-150">
            Opening the diagram…
          </p>
        </Middle>
      ) : state.kind === 'unreadable' ? (
        <Middle>
          <h2 className="font-semibold text-base">This diagram cannot be shown</h2>
          <p role="alert" className="text-muted-foreground">
            {state.message}
          </p>
          <div className="mt-2 flex gap-2">
            <Button variant="secondary" onClick={retry}>
              Retry
            </Button>
            <Button variant="ghost" onClick={onLeave}>
              Back to projects
            </Button>
          </div>
        </Middle>
      ) : state.kind === 'empty' ? (
        <Middle>
          <h2 className="font-semibold text-base">Start with a component</h2>
          <p className="text-muted-foreground">Press A and type a name, for example PostgreSQL</p>
          <Button className="mt-2" onClick={() => setIsAdding(true)}>
            <Plus />
            Add
          </Button>
        </Middle>
      ) : state.picture ? (
        <FlowCanvas
          picture={state.picture}
          pane={pane}
          selection={selection}
          onSelect={setSelection}
          newId={newId}
          onRevealed={forgetNew}
        />
      ) : (
        <CanvasGrid />
      )}
      {state.kind === 'unreadable' ? null : (
        <AddComponent
          projectId={projectId}
          selection={selection}
          pane={pane}
          isOpen={isAdding}
          onOpenChange={setIsAdding}
          onAdded={(id) => {
            setSelection([id])
            setNewId(id)
          }}
        />
      )}
      {/* always there, so that a screen reader says the text when it arrives */}
      <div
        role="status"
        className="pointer-events-none absolute inset-x-0 bottom-20 z-10 flex justify-center px-4"
      >
        {state.kind === 'shown' && state.hasFailed ? (
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl border bg-popover py-1.5 ps-4 pe-1.5 shadow-lg">
            <span>The layout could not be updated. Your changes are saved.</span>
            <Button variant="secondary" onClick={retry}>
              Retry
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
