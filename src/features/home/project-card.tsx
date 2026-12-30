import { useState } from 'react'
import { CanvasGrid } from '@/components/canvas-grid'
import { ProjectNameField } from '@/components/project-name-field'
import { ProjectTile } from '@/components/project-tile'
import type { ProjectSummary } from '@/ipc'
import { projectLook } from '@/lib/project-look'
import { timeAgo } from '@/lib/time-ago'
import { useProjectStore } from '@/stores/project-store'
import { ProjectMenu } from './project-menu'

interface ProjectCardProps {
  project: ProjectSummary
  onOpen: (id: string) => void
}

export function ProjectCard({ project, onOpen }: ProjectCardProps) {
  const { id, name, folder } = project
  const [isRenaming, setIsRenaming] = useState(false)
  const renameProject = useProjectStore((state) => state.renameProject)

  return (
    // the browser draws only the cards on screen, so hundreds of them stay smooth
    <li className="group/card relative [contain-intrinsic-size:auto_182px] [content-visibility:auto]">
      <button
        type="button"
        aria-label={`Open ${name}`}
        title={folder ?? undefined}
        onClick={() => onOpen(id)}
        className="relative flex h-37.5 w-full items-center justify-center overflow-hidden rounded-xl border bg-dusk/40 outline-hidden hover:border-input focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {/* shortcut: the tile instead of the diagram, draw it with src/scene when E1.1 brings it */}
        <CanvasGrid />
        <ProjectTile {...projectLook(id)} isLarge className="relative" />
      </button>
      <ProjectMenu
        project={project}
        onRename={() => setIsRenaming(true)}
        className="absolute end-2 top-2 opacity-0 focus-visible:opacity-100 group-hover/card:opacity-100 aria-expanded:opacity-100"
      />
      <div className="flex h-8 items-end justify-between gap-2 px-0.5">
        {isRenaming ? (
          <ProjectNameField
            name={name}
            onRename={(next) => renameProject(id, next)}
            onDone={() => setIsRenaming(false)}
            className="flex-1 px-1 font-medium"
          />
        ) : (
          <span title={name} className="truncate font-medium">
            {name}
          </span>
        )}
        <span className="shrink-0 text-muted-foreground text-xs leading-5">
          {timeAgo(project.updated_at)}
        </span>
      </div>
    </li>
  )
}
