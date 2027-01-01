import { Plus, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { CanvasGrid } from '@/components/canvas-grid'
import { IconButton } from '@/components/icon-button'
import { Button } from '@/components/ui/button'
import type { ItemId } from '@/ipc'
import { pinConflict } from '@/layout/pin-conflicts'
import { keysOf, withKeys } from '@/lib/shortcuts'
import { useDiagramStore } from '@/stores/diagram-store'
import { useDrawingStore } from '@/stores/drawing-store'
import tokens from '../../../../docs/design/tokens.json'
import { AddComponent } from '../add/add-component'
import { AgentMessages } from '../agent-changes/agent-messages'
import { followChanges, useChangesStore } from '../agent-changes/stores/changes-store'
import { DrawBar } from '../draw/draw-bar'
import { useToolStore } from '../draw/tool-store'
import { useGrouping } from '../groups/use-grouping'
import { DetailsPanel } from '../panel/details-panel'
import { useSave } from '../panel/hooks/use-save'
import { QuickEntry, type QuickEntryHandle } from '../quick-entry/quick-entry'
import { useEditing } from '../selection/hooks/use-editing'
import { useShownStore } from '../shown-store'
import { AlreadyTidy, PinQuestion, TidyProposal } from '../tidy/tidy-notices'
import { useProposal } from '../tidy/use-proposal'
import { useTidy } from '../tidy/use-tidy'
import { ConflictNotice } from './conflict-notice'
import { DiagramText } from './diagram-text'
import { FlowCanvas } from './flow-canvas'
import { useAddImages } from './hooks/use-add-images'
import { useDeletion } from './hooks/use-deletion'
import type { CanvasState } from './hooks/use-picture'
import { useSaid } from './hooks/use-said'
import { ImportNotice } from './import-notice'
import { Middle } from './middle'
import { MissingPacks } from './missing-packs'
import { Notice } from './notice'
import { SplitNotice } from './split-notice'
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
  const entry = useRef<QuickEntryHandle>(null)
  const [selection, setSelection] = useState<ItemId[]>([])
  useEffect(() => {
    useShownStore.setState({ selection })
    return () => useShownStore.setState({ selection: [] })
  }, [selection])
  const [isAdding, setIsAdding] = useState(false)
  const [newId, setNewId] = useState<ItemId | null>(null)
  const forgetNew = useCallback(() => setNewId(null), [])
  const [renaming, setRenaming] = useState<ItemId | null>(null)
  const { apply, save, savedAt, send, link, repeated, failure, refuse, forgetFailure } = useSave()
  const { said, say, forget } = useSaid()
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
  // one Undo at a time: the message of the agent has it first
  const hasAgentUndo = useChangesStore(({ works }) =>
    works.some((work) => work.isShown && work.canUndo),
  )
  const { diagram, diagramId, revision } = useDiagramStore()
  useEffect(() => (diagramId ? followChanges(diagramId) : undefined), [diagramId])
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
  // before the clipboard: the text of an SVG is an image
  const hint = useAddImages({
    pane,
    projectId,
    geometry: picture?.geometry ?? null,
    selection,
    send,
    onAdded: handleAdded,
  })
  const { undo, undoBatches } = useEditing({
    projectId,
    picture,
    pane,
    selection,
    onSelect: setSelection,
    onPasted: handleAdded,
    onText: (text) => entry.current?.propose(text),
    send,
    savedAt,
    say,
    refuse,
  })

  const focusCanvas = useCallback(() => pane.current?.focus(), [])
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
        {state.kind === 'shown' && picture && !isLoading ? (
          <DiagramText
            diagram={picture.diagram}
            selection={selection}
            onSelect={setSelection}
            onClose={focusCanvas}
          />
        ) : null}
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
            <p className="text-muted-foreground">
              Press {keysOf('add')} and type a name, for example PostgreSQL
            </p>
            <p className="text-muted-foreground">
              Or draw: a shape, {withKeys('an arrow', 'arrow')},{' '}
              {withKeys('a line by hand', 'pencil')} or {withKeys('a text', 'text')}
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
            <DrawBar />
            <QuickEntry
              ref={entry}
              key={projectId}
              projectId={projectId}
              apply={apply}
              onAdded={handleAdded}
              onLeave={focusCanvas}
            />
          </AddComponent>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-30 z-10 flex flex-col items-center gap-2 px-4 @min-[860px]:bottom-20">
          <AgentMessages
            diagram={diagram ?? {}}
            onUndo={(actor, batches) => {
              forgetDeletion()
              focusCanvas()
              void undoBatches(actor, batches)
            }}
          />
          {/* always there, so that a screen reader says the text when it arrives */}
          <div role="status" className="flex max-w-full flex-col items-center gap-2">
            <ImportNotice projectId={projectId} hint={hint} onClose={focusCanvas} />
            <MissingPacks projectId={projectId} diagram={diagram ?? {}} onDone={focusCanvas} />
            <SplitNotice
              key={diagramId}
              count={diagram?.components?.length ?? 0}
              onClose={focusCanvas}
            />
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
            {said ? (
              <Notice>
                <span className="min-w-0 truncate pe-2.5">{said.text}</span>
                {/* later, an undo would take back something else */}
                {said.revision !== undefined && revision <= said.revision ? (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      forget()
                      focusCanvas()
                      void undo()
                    }}
                  >
                    Undo
                  </Button>
                ) : null}
              </Notice>
            ) : null}
            {deletion ? (
              <Notice>
                <span className="min-w-0 truncate">Deleted by {deletion.by}.</span>
                {/* later, an undo would take back something else */}
                {deletion.revision === revision && !hasAgentUndo ? (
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
