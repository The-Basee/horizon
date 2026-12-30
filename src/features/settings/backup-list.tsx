import { Button } from '@/components/ui/button'
import type { Backup } from '@/ipc'
import { timeAgo } from '@/lib/time-ago'
import { countProjects } from './count-projects'

interface BackupListProps {
  backups: Backup[]
  isDisabled: boolean
  onRestore: (backup: Backup) => void
}

/** The backups of the Downloads folder, and what each restore replaced. */
export function BackupList({ backups, isDisabled, onRestore }: BackupListProps) {
  return (
    <ul aria-label="Backups" className="flex max-h-72 flex-col overflow-auto empty:hidden">
      {backups.map((backup) => {
        const { name, created_at, projects, problem } = backup
        return (
          <li key={name} className="flex items-center gap-3 border-t py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {timeAgo(created_at)}
                {problem ? null : `, ${countProjects(projects)}`}
              </p>
              <p title={name} className="truncate text-muted-foreground text-xs">
                {name}
              </p>
              {problem ? <p className="text-destructive text-xs">{problem}</p> : null}
            </div>
            <Button
              variant="secondary"
              aria-label={`Restore ${name}`}
              disabled={isDisabled || problem !== null}
              onClick={() => onRestore(backup)}
            >
              Restore
            </Button>
          </li>
        )
      })}
    </ul>
  )
}
