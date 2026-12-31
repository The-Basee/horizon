import { FolderCheck, FolderInput, FolderOpen, Unlink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ProjectSummary } from '@/ipc'
import { useProjectStore } from '@/stores/project-store'

interface FolderButtonProps {
  project: ProjectSummary
}

/** Links the project to the folder of its code, or says which one it has. */
export function FolderButton({ project: { id, folder } }: FolderButtonProps) {
  const { linkFolder, unlinkFolder } = useProjectStore()

  if (!folder) {
    return (
      <Button variant="ghost" title="Link to a folder" onClick={() => linkFolder(id)}>
        <FolderOpen />
        <span className="max-[880px]:sr-only">Link to a folder</span>
      </Button>
    )
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" title={folder}>
          <FolderCheck />
          <span className="max-w-40 truncate max-[880px]:sr-only">
            {folder.split(/[/\\]/).at(-1)}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onSelect={() => linkFolder(id)}>
          <FolderInput />
          Link to another folder
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => unlinkFolder(id)}>
          <Unlink />
          Unlink, keep the files
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
