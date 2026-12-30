import { Button } from '@/components/ui/button'
import type { FileProblem } from '@/ipc'
import { resolveFile, useFolderStore } from '@/stores/folder-store'

interface FolderProblemsProps {
  projectId: string
}

const say = ({ path, state, message }: FileProblem) =>
  ({
    conflict: `${path} changed here and in the folder. The other version is kept with your backups.`,
    invalid: `${path} cannot be read: ${message}. Horizon will not overwrite it.`,
    not_saved: `${path} was not saved in the folder: ${message}.`,
  })[state]

/** What is not in step with the linked folder, under the title. Nothing when all is well. */
export function FolderProblems({ projectId }: FolderProblemsProps) {
  const { folder, failure } = useFolderStore()
  const missing = folder?.is_missing
    ? `The folder ${folder.folder} is not there. The project still works, and its files follow when the folder is back.`
    : null

  return (
    <div role="status" className="shrink-0">
      {[missing, failure].map((text) =>
        text ? (
          <p key={text} className="border-t bg-card px-4.5 py-2 text-muted-foreground">
            {text}
          </p>
        ) : null,
      )}
      {folder?.problems.map((problem) => (
        <div
          key={problem.path}
          className="flex flex-wrap items-center gap-2 border-t bg-card px-4.5 py-2"
        >
          <p className="min-w-60 flex-1">{say(problem)}</p>
          {problem.state === 'conflict' ? (
            <>
              <Button
                variant="secondary"
                onClick={() => resolveFile(projectId, problem.path, 'mine')}
              >
                Keep mine
              </Button>
              <Button
                variant="secondary"
                onClick={() => resolveFile(projectId, problem.path, 'file')}
              >
                Use the file
              </Button>
            </>
          ) : null}
        </div>
      ))}
    </div>
  )
}
