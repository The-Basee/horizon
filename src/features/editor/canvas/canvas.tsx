import { Plus, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { CanvasGrid } from '@/components/canvas-grid'
import { IconButton } from '@/components/icon-button'
import { Button } from '@/components/ui/button'
import type { ItemId } from '@/ipc'
import { pinConflict } from '@/layout/pin-conflicts'
import { useDiagramStore } from '@/stores/diagram-store'
import { useDrawingStore } from '@/stores/drawing-store'
import tokens from '../../../../docs/design/tokens.json'
import { AddComponent } from '../add/add-component'
import { DrawBar } from '../draw/draw-bar'
import { useToolStore } from '../draw/tool-store'
import { useGrouping } from '../groups/use-grouping'
import { DetailsPanel } from '../panel/details-panel'
import { useSave } from '../panel/hooks/use-save'
import { QuickEntry } from '../quick-entry/quick-entry'
import { useShownStore } from '../shown-store'
import { AlreadyTidy, PinQuestion, TidyProposal } from '../tidy/tidy-notices'
import { useProposal } from '../tidy/use-proposal'
import { useTidy } from '../tidy/use-tidy'
import { ConflictNotice } from './conflict-notice'
import { FlowCanvas } from './flow-canvas'
import { useAddImages } from './hooks/use-add-images'
import { useDeletion } from './hooks/use-deletion'
import type { CanvasState } from './hooks/use-picture'
import { ImportNotice } from './import-notice'
import { Middle } from './middle'
import { Notice } from './notice'
import { EMPTY } from './to-flow'

interface CanvasProps {
  projectId: string
  state: CanvasState
  /** Reads the diagram or lays it out again. */
  retry: () => void
  isPanelOpen: boolean
  /** Back to the projects, when the diagram cannot be read. */
  onLeave: () => void
}

/** The diagram of a project, always the one that is saved, and the details of what is selected in it. */
export function Canvas({ projectId, state, retry, isPanelOpen, onLeave }: CanvasProps) {
  const pane = useRef<HTMLDivElement>(null)
  const [selection, setSelection] = useState<ItemId[]>([])
  useEffect(() => {
    useShownStore.setState({ selection })
    return () => useShownStore.setState({ selection: [] })
  }, [selection])
  const [isAdding, setIsAdding] = useState(false)
  const [newId, setNewId] = useState<ItemId | null>(null)
  const forgetNew = useCallback(() => setNewId(null), [])
  const [renaming, setRenaming] = useState<ItemId | null>(null)
  const { apply, save, send, link, repeated, undo, undoChange, failure, refuse, forgetFailure } =
    useSave()
  const group = useGrouping({
    selection,
    send,
    refuse,
    onGrouped: useCallback((id: ItemId) => {
      setSelection([id])
      setNewId(id)
      setRenaming(id)
    }, []),
  })
  const { deletion, forgetDeletion } = useDeletion(selection)
  const { diagram, revision } = useDiagramStore()
  const drawing = useDrawingStore()
  const isBlank =
    useToolStore(({ tool, writing }) => tool === 'select' && !writing) && drawing.marks.length === 0
  const picture = state.kind === 'empty' ? EMPTY : state.kind === 'shown' ? state.picture : null
  const conflict = useMemo(
    () => (picture ? pinConflict(picture.diagram, picture.geometry, tokens) : null),
    [picture],
  )
  const tidying = useTidy(picture, state.kind === 'shown' && state.hasFailed, save)
  const { isProposed, closeProposal } = useProposal(picture, tidying.isTidying)
  // the first view shows the drawing too
  const isLoading = state.kind === 'loading' || (picture !== null && drawing.status === 'loading')
  const handleAdded = (ids: ItemId[]) => {
    setSelection(ids)
    setNewId(ids[0] ?? null)
  }
  const hint = useAddImages({
    pane,
    projectId,
    geometry: picture?.geometry ?? null,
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
    <div className="relative flex min-h-0 min-w-0 flex-1">
      <div
        ref={pane}
        // the focus comes back here when the box to add closes
        tabIndex={-1}
        aria-busy={isLoading}
        className="@container relative min-w-0 flex-1 outline-hidden"
      >
        {isLoading ? (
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
        ) : picture ? (
          <FlowCanvas
            // the first components are shown whole, and not where the empty canvas was
            key={state.kind}
            picture={picture}
            pane={pane}
            selection={selection}
            conflicting={conflict?.items ?? []}
            onSelect={setSelection}
            newId={newId}
            onRevealed={forgetNew}
            renaming={renaming}
            onRename={setRenaming}
            save={save}
            link={link}
            onTidyUp={tidying.tidy}
            isTidying={tidying.isTidying}
            isTidied={tidying.hasMoved}
          />
        ) : (
          <CanvasGrid />
        )}
        {state.kind === 'empty' && isBlank && !isLoading ? (
          <Middle isOver>
            <h2 className="font-semibold text-base">Start with a component</h2>
            <p className="text-muted-foreground">Press A and type a name, for example PostgreSQL</p>
            <p className="text-muted-foreground">
              Or draw: a shape, an arrow (R), a line by hand (P) or a text (T)
            </p>
            <Button className="mt-2" onClick={() => setIsAdding(true)}>
              <Plus />
              Add
            </Button>
          </Middle>
        ) : null}
        {state.kind === 'unreadable' ? null : (
          <AddComponent
            projectId={projectId}
            selection={selection}
            apply={apply}
            pane={pane}
            isOpen={isAdding}
            onOpenChange={setIsAdding}
            onAdded={(id) => handleAdded([id])}
          >
            <DrawBar undoChange={undoChange} />
            <QuickEntry
              key={projectId}
              projectId={projectId}
              apply={apply}
              onAdded={handleAdded}
              onLeave={focusCanvas}
            />
          </AddComponent>
        )}
        {/* always there, so that a screen reader says the text when it arrives */}
        <div
          role="status"
          className="pointer-events-none absolute inset-x-0 bottom-30 z-10 flex flex-col items-center gap-2 px-4 @min-[860px]:bottom-20"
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
          {tidying.isAlreadyTidy ? <AlreadyTidy /> : null}
          {isProposed ? (
            <TidyProposal
              onTidyUp={() => {
                closeProposal()
                focusCanvas()
                tidying.tidy()
              }}
              onClose={() => {
                closeProposal()
                focusCanvas()
              }}
            />
          ) : null}
          {tidying.heldBack.length > 0 ? (
            <PinQuestion
              pinned={tidying.heldBack}
              onKeep={() => {
                tidying.keepPins()
                focusCanvas()
              }}
              onUnpin={() => {
                tidying.keepPins()
                focusCanvas()
                tidying.tidy(tidying.heldBack)
              }}
            />
          ) : null}
          {picture && conflict ? (
            <ConflictNotice
              picture={picture}
              conflict={conflict}
              save={save}
              onDone={focusCanvas}
            />
          ) : null}
          {repeated && selection.includes(repeated) ? (
            <Notice>
              <span className="pe-2.5">Already connected: one more arrow was added.</span>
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
          {drawing.failure ? (
            <Notice>
              <span className="wrap-anywhere">{drawing.failure}</span>
              <IconButton
                icon={X}
                label="Close"
                onClick={() => {
                  drawing.forgetFailure()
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
          save={tidying.saveTurn}
          onGroup={group}
        />
      ) : null}
    </div>
  )
}
