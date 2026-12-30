import { useRef, useState } from 'react'
import { ProjectNameField } from '@/components/project-name-field'
import type { ProjectSummary } from '@/ipc'
import { timeAgo } from '@/lib/time-ago'
import { useProjectStore } from '@/stores/project-store'
import { SmallPicture } from './picture/small-picture'
import { useDiagram } from './picture/use-diagram'
import { ProjectMenu } from './project-menu'

interface ProjectCardProps {
  project: ProjectSummary
  onOpen: (id: string) => void
}

export function ProjectCard({ project, onOpen }: ProjectCardProps) {
  const { id, name, folder } = project
  const picture = useRef<HTMLButtonElement>(null)
  const diagram = useDiagram(project, picture)
  const [isRenaming, setIsRenaming] = useState(false)
  const renameProject = useProjectStore((state) => state.renameProject)

  return (
    // the browser draws only the cards on screen, so hundreds of them stay smooth
    <li className="group/card relative [contain-intrinsic-size:auto_181px] [content-visibility:auto]">
      <button
        type="button"
        aria-label={`Open ${name}`}
        title={folder ?? undefined}
        onClick={() => onOpen(id)}
        ref={picture}
        className="block h-37.5 w-full overflow-hidden rounded-xl border bg-glass-panel outline-hidden hover:border-input focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {diagram ? <SmallPicture diagram={diagram} /> : null}
      </button>
      <ProjectMenu
        project={project}
        onRename={() => setIsRenaming(true)}
        className="absolute end-2 top-2 opacity-0 focus-visible:opacity-100 group-hover/card:opacity-100 aria-expanded:opacity-100"
      />
      <div className="mt-2.5 flex h-5 justify-between gap-2 px-0.5">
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
        <span className="shrink-0 font-medium text-tertiary-foreground text-xs">
          {timeAgo(project.updated_at)}
        </span>
      </div>
    </li>
  )
}
