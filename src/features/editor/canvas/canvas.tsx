import { Plus, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { CanvasGrid } from '@/components/canvas-grid'
import { IconButton } from '@/components/icon-button'
import { Button } from '@/components/ui/button'
import type { ItemId } from '@/ipc'
import { useDiagramStore } from '@/stores/diagram-store'
import { AddComponent } from '../add/add-component'
import { useFolder } from '../link/use-folder'
import { DetailsPanel } from '../panel/details-panel'
import { useSave } from '../panel/hooks/use-save'
import { FlowCanvas } from './flow-canvas'
import { useAddImages } from './hooks/use-add-images'
import { useDeletion } from './hooks/use-deletion'
import { usePicture } from './hooks/use-picture'
import { ImportNotice } from './import-notice'
import { Middle } from './middle'
import { Notice } from './notice'

interface CanvasProps {
  projectId: string
  diagramId: string
  /** The linked folder, which holds a picture of the diagram too. */
  folder?: string | null
  isPanelOpen: boolean
  /** Back to the projects, when the diagram cannot be read. */
  onLeave: () => void
}

/** The diagram of a project, always the one that is saved, and the details of what is selected in it. */
export function Canvas({ projectId, diagramId, folder, isPanelOpen, onLeave }: CanvasProps) {
  const pane = useRef<HTMLDivElement>(null)
  const { state, retry } = usePicture(diagramId)
  useFolder(projectId, folder, state.kind === 'shown' ? state.picture : null)
  const [selection, setSelection] = useState<ItemId[]>([])
  const [isAdding, setIsAdding] = useState(false)
  const [newId, setNewId] = useState<ItemId | null>(null)
  const forgetNew = useCallback(() => setNewId(null), [])
  const { save, send, undo, failure, forgetFailure } = useSave()
  const { deletion, forgetDeletion } = useDeletion(selection)
  const { diagram, revision } = useDiagramStore()
  const handleAdded = (ids: ItemId[]) => {
    setSelection(ids)
    setNewId(ids[0] ?? null)
  }
  const { hint, ...dropHandlers } = useAddImages({
    projectId,
    geometry: state.kind === 'shown' ? (state.picture?.geometry ?? null) : null,
    selection,
    send,
    onAdded: handleAdded,
  })

  const focusCanvas = () => pane.current?.focus()
  const hasLost = !isPanelOpen || deletion !== null
  useEffect(() => {
    // the control that had the focus left with the panel, or with its item
    if (hasLost && document.activeElement === document.body) pane.current?.focus()
  }, [hasLost])

  return (
    <div className="relative flex min-h-0 flex-1">
      <div
        ref={pane}
        // the focus comes back here when the box to add closes
        tabIndex={-1}
        aria-busy={state.kind === 'loading'}
        className="relative min-w-0 flex-1 outline-hidden"
        {...dropHandlers}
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
            save={save}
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
            onAdded={(id) => handleAdded([id])}
          />
        )}
        {/* always there, so that a screen reader says the text when it arrives */}
        <div
          role="status"
          className="pointer-events-none absolute inset-x-0 bottom-20 z-10 flex flex-col items-center gap-2 px-4"
        >
          <ImportNotice projectId={projectId} hint={hint} onClose={focusCanvas} />
          {state.kind === 'shown' && state.hasFailed ? (
            <Notice>
              <span>The layout could not be updated. Your changes are saved.</span>
              <Button variant="secondary" onClick={retry}>
                Retry
              </Button>
            </Notice>
          ) : null}
          {deletion ? (
            <Notice>
              <span className="min-w-0 truncate">Deleted by {deletion.by}.</span>
              {/* later, an undo would take back something else */}
              {deletion.revision === revision ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    forgetDeletion()
                    focusCanvas()
                    void undo()
                  }}
                >
                  Undo
                </Button>
              ) : null}
              <IconButton
                icon={X}
                label="Close"
                onClick={() => {
                  forgetDeletion()
                  focusCanvas()
                }}
              />
            </Notice>
          ) : null}
          {failure ? (
            <Notice>
              <span className="wrap-anywhere">Not saved: {failure}</span>
              <IconButton
                icon={X}
                label="Close"
                onClick={() => {
                  forgetFailure()
                  focusCanvas()
                }}
              />
            </Notice>
          ) : null}
        </div>
      </div>
      {isPanelOpen && diagram && state.kind !== 'unreadable' ? (
        <DetailsPanel
          projectId={projectId}
          diagram={diagram}
          geometry={state.kind === 'shown' ? (state.picture?.geometry ?? null) : null}
          selection={selection}
          onSelect={setSelection}
          save={save}
        />
      ) : null}
    </div>
  )
}
