import { Copy, Ellipsis, Pencil, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import { IconButton } from '@/components/icon-button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ProjectSummary } from '@/ipc'
import { useProjectStore } from '@/stores/project-store'

interface ProjectMenuProps {
  project: ProjectSummary
  onRename: () => void
  className?: string
}

export function ProjectMenu({ project, onRename, className }: ProjectMenuProps) {
  const wantsToRename = useRef(false)
  const { duplicateProject, deleteProject } = useProjectStore()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton icon={Ellipsis} label={`Actions for ${project.name}`} className={className} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-40"
        // the menu holds the focus until it is closed: only then can the field of the name take it
        onCloseAutoFocus={(event) => {
          if (!wantsToRename.current) return
          event.preventDefault()
          wantsToRename.current = false
          onRename()
        }}
      >
        <DropdownMenuItem
          onSelect={() => {
            wantsToRename.current = true
          }}
        >
          <Pencil />
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => duplicateProject(project.id)}>
          <Copy />
          Duplicate
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => deleteProject(project)}>
          <Trash2 />
          Move to trash
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
