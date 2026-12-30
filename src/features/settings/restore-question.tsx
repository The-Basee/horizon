import { Button } from '@/components/ui/button'
import { DialogDescription } from '@/components/ui/dialog'
import type { Backup } from '@/ipc'
import { timeAgo } from '@/lib/time-ago'
import { countProjects } from './count-projects'

interface RestoreQuestionProps {
  backup: Backup
  onCancel: () => void
  onRestore: () => void
}

export function RestoreQuestion({ backup, onCancel, onRestore }: RestoreQuestionProps) {
  return (
    <>
      <DialogDescription>
        Everything in Horizon will be replaced by this backup: {countProjects(backup.projects)},{' '}
        {timeAgo(backup.created_at)}. What you have now is kept as another backup in this list.
      </DialogDescription>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="destructive" onClick={onRestore}>
          Replace everything
        </Button>
      </div>
    </>
  )
}
