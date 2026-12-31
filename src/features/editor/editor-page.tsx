import { ImagePlus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ProjectMessage } from '@/components/project-message'
import { ProjectNameField } from '@/components/project-name-field'
import { ProjectTile } from '@/components/project-tile'
import { openImport } from '@/features/kit'
import type { View } from '@/ipc'
import { projectLook } from '@/lib/project-look'
import { type Command, useCommands } from '@/stores/command-store'
import { useProjectStore } from '@/stores/project-store'
import { ExportButton } from './export-button'
import { FolderButton } from './link/folder-button'
import { FolderProblems } from './link/folder-problems'
import { PanelButton } from './panel/panel-button'
import { useShownStore } from './shown-store'
import { ViewSwitch } from './view-switch'
import { Views } from './views/views'

/** Below this width the details lie over the canvas, so they start closed. */
const NARROW = '(max-width: 1099px)'

interface EditorPageProps {
  projectId: string
  /** Starts with the name selected, for a project that was just made. */
  isNew: boolean
  onLeave: () => void
}

/** An open project: its title bar, then its document and its diagram. */
export function EditorPage({ projectId, isNew, onLeave }: EditorPageProps) {
  const project = useProjectStore(({ projects }) => projects.find(({ id }) => id === projectId))
  const renameProject = useProjectStore((state) => state.renameProject)
  const [isRenaming, setIsRenaming] = useState(isNew)
  const isFocusBack = useRef(false)
  const view = project?.view ?? 'canvas'
  const [isPanelOpen, setIsPanelOpen] = useState(
    () => view === 'canvas' && !matchMedia(NARROW).matches,
  )
  const togglePanel = useCallback(() => setIsPanelOpen((isOpen) => !isOpen), [])
  const show = useCallback(
    (next: View) => {
      const { projects, saveView } = useProjectStore.getState()
      const current = projects.find(({ id }) => id === projectId)
      if (!current || current.view === next) return
      // the document takes the place of the details, which can be opened again
      if (next === 'both') setIsPanelOpen(false)
      void saveView(projectId, next, current.document_width)
    },
    [projectId],
  )

  // what a link goes to can be in the view that is not shown
  const isHidden = useShownStore(
    ({ wantedItem, wantedLink }) =>
      (view === 'document' && wantedItem !== null) || (view === 'canvas' && wantedLink !== null),
  )
  useEffect(() => {
    if (isHidden) show('both')
  }, [isHidden, show])

  useCommands(
    useMemo<Command[]>(
      () => [
        {
          id: 'import-images',
          label: 'Import images',
          group: 'Actions',
          icon: ImagePlus,
          run: () => openImport(projectId),
        },
      ],
      [projectId],
    ),
  )

  if (!project) {
    return (
      <div className="flex min-h-full items-center justify-center p-9">
        <p className="text-muted-foreground">This project is in the trash.</p>
      </div>
    )
  }

  const { name } = project
  return (
    <div className="relative flex h-full flex-col">
      <header
        data-tauri-drag-region
        className="grid h-13 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5 ps-4.5 pe-3 font-medium"
      >
        <div data-tauri-drag-region className="flex min-w-0 items-center gap-2.5">
          <ProjectTile {...projectLook(projectId)} />
          {isRenaming ? (
            <ProjectNameField
              name={name}
              onRename={(next) => renameProject(projectId, next)}
              onDone={(isWithKey) => {
                isFocusBack.current = isWithKey
                setIsRenaming(false)
              }}
              className="-ms-1 w-64 px-1"
            />
          ) : (
            <h1 className="min-w-0">
              <button
                type="button"
                title="Rename"
                ref={(button) => {
                  if (isFocusBack.current) button?.focus()
                  isFocusBack.current = false
                }}
                onClick={() => setIsRenaming(true)}
                className="block max-w-full truncate rounded-sm outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                {name}
              </button>
            </h1>
          )}
        </div>
        <ViewSwitch selected={view} onSelect={show} />
        <div className="ms-auto flex min-w-0 max-w-full items-center gap-1">
          <FolderButton project={project} />
          {view === 'document' ? null : <PanelButton isOpen={isPanelOpen} onToggle={togglePanel} />}
          <ExportButton />
        </div>
      </header>
      <FolderProblems projectId={projectId} />
      <Views project={project} isPanelOpen={isPanelOpen} onLeave={onLeave} />
      {/* over the message of the canvas, which can be there too */}
      <div className="pointer-events-none absolute inset-x-0 bottom-32 px-4">
        <ProjectMessage />
      </div>
    </div>
  )
}
