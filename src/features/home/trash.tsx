import { useState } from 'react'
import { ProjectMessage } from '@/components/project-message'
import { ProjectTile } from '@/components/project-tile'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { ProjectSummary } from '@/ipc'
import { projectLook } from '@/lib/project-look'
import { useProjectStore } from '@/stores/project-store'

/** The deleted projects. Each one can come back for 30 days. */
export function Trash() {
  const { trash, restoreProject, deleteForever } = useProjectStore()
  const [asked, setAsked] = useState<ProjectSummary | null>(null)

  return (
    <div className="flex min-h-full flex-col px-4 pt-5 pb-9 sm:px-9 sm:pt-8">
      <h1 className="font-semibold text-2xl">Trash</h1>
      <p className="mt-1 text-muted-foreground">
        {trash.length > 0
          ? 'A project is deleted for good after 30 days here.'
          : 'The trash is empty.'}
      </p>
      <ul className="mt-6 mb-6 flex flex-col">
        {trash.map((project) => (
          <li key={project.id} className="flex items-center gap-3 border-b py-3">
            <ProjectTile {...projectLook(project.id)} />
            <span title={project.name} className="min-w-0 flex-1 truncate font-medium">
              {project.name}
            </span>
            <Button
              variant="secondary"
              aria-label={`Restore ${project.name}`}
              onClick={() => restoreProject(project.id)}
            >
              Restore
            </Button>
            <Button
              variant="ghost"
              aria-label={`Delete ${project.name} now`}
              onClick={() => setAsked(project)}
            >
              Delete now
            </Button>
          </li>
        ))}
      </ul>
      <ProjectMessage />

      <Dialog open={asked !== null} onOpenChange={() => setAsked(null)}>
        <DialogContent showCloseButton={false}>
          <DialogTitle>Delete now?</DialogTitle>
          <DialogDescription>
            This permanently deletes "{asked?.name}". Files in its linked folder are kept.
          </DialogDescription>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAsked(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (asked) void deleteForever(asked.id)
                setAsked(null)
              }}
            >
              Delete now
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
