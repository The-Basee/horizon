import { X } from 'lucide-react'
import { IconButton } from '@/components/icon-button'
import { Button } from '@/components/ui/button'
import { useProjectStore } from '@/stores/project-store'

/** Says what an action did or could not do, at the bottom of the page. It stays until the next action. */
export function ProjectMessage() {
  const { deleted, failure, restoreProject, dismiss } = useProjectStore()
  const text = failure ?? (deleted ? `"${deleted.name}" moved to trash` : null)

  return (
    // always there, so that a screen reader says the text when it arrives
    <div
      role="status"
      className="pointer-events-none sticky bottom-4 z-10 mt-auto flex justify-center"
    >
      {text ? (
        <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-xl border bg-popover py-1.5 ps-4 pe-1.5 shadow-lg">
          <span className="truncate">{text}</span>
          {deleted ? (
            <Button variant="secondary" onClick={() => restoreProject(deleted.id)}>
              Undo
            </Button>
          ) : null}
          <IconButton icon={X} label="Close" onClick={dismiss} />
        </div>
      ) : null}
    </div>
  )
}
