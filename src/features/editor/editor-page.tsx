import { ImagePlus } from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { ProjectMessage } from '@/components/project-message'
import { ProjectNameField } from '@/components/project-name-field'
import { ProjectTile } from '@/components/project-tile'
import { openImport } from '@/features/kit'
import { projectLook } from '@/lib/project-look'
import { type Command, useCommands } from '@/stores/command-store'
import { useProjectStore } from '@/stores/project-store'
import { Canvas } from './canvas/canvas'
import { FolderButton } from './link/folder-button'
import { FolderProblems } from './link/folder-problems'
import { PanelButton } from './panel/panel-button'

/** Below this width the details lie over the canvas, so they start closed. */
const NARROW = '(max-width: 1099px)'

interface EditorPageProps {
  projectId: string
  /** Starts with the name selected, for a project that was just made. */
  isNew: boolean
  onLeave: () => void
}

/** An open project: its title bar, then its diagram. */
export function EditorPage({ projectId, isNew, onLeave }: EditorPageProps) {
  const project = useProjectStore(({ projects }) => projects.find(({ id }) => id === projectId))
  const renameProject = useProjectStore((state) => state.renameProject)
  const [isRenaming, setIsRenaming] = useState(isNew)
  const isFocusBack = useRef(false)
  const [isPanelOpen, setIsPanelOpen] = useState(() => !matchMedia(NARROW).matches)
  const togglePanel = useCallback(() => setIsPanelOpen((isOpen) => !isOpen), [])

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

  const { name, diagram_id } = project
  return (
    <div className="relative flex h-full flex-col">
      <header
        data-tauri-drag-region
        className="flex h-13 shrink-0 items-center gap-2.5 ps-4.5 pe-3 font-medium"
      >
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
        <div className="ms-auto flex shrink-0 items-center gap-1">
          <FolderButton project={project} />
          <PanelButton isOpen={isPanelOpen} onToggle={togglePanel} />
        </div>
      </header>
      <FolderProblems projectId={projectId} />
      <Canvas
        folder={project.folder}
        projectId={projectId}
        diagramId={diagram_id}
        isPanelOpen={isPanelOpen}
        onLeave={onLeave}
      />
      {/* over the message of the canvas, which can be there too */}
      <div className="pointer-events-none absolute inset-x-0 bottom-32 px-4">
        <ProjectMessage />
      </div>
    </div>
  )
}
