import { cn } from 'cn'
import { useEffect, useState } from 'react'
import { ProjectNameField } from '@/components/project-name-field'
import { ProjectTile } from '@/components/project-tile'
import { Button } from '@/components/ui/button'
import { type Change, commands, type ProjectSummary } from '@/ipc'
import { projectLook } from '@/lib/project-look'
import { timeAgo } from '@/lib/time-ago'
import { useProjectStore } from '@/stores/project-store'
import { ProjectMenu } from './project-menu'

interface LatestProjectProps {
  project: ProjectSummary
  onOpen: (id: string) => void
}

/** Where the person was, and what happened there since. */
export function LatestProject({ project, onOpen }: LatestProjectProps) {
  const { id, name, diagram_id, updated_at, components } = project
  const [changes, setChanges] = useState<Change[]>([])
  const [isRenaming, setIsRenaming] = useState(false)
  const renameProject = useProjectStore((state) => state.renameProject)

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new date means that there are new changes
  useEffect(() => {
    let isStopped = false
    commands.recentChanges(diagram_id, 3).then(
      (read) => {
        if (!isStopped) setChanges(read)
      },
      // the project is still there to open: its changes are only a help
      () => {},
    )
    return () => {
      isStopped = true
    }
  }, [diagram_id, updated_at])

  return (
    <section
      aria-label="Latest project"
      className="relative overflow-hidden rounded-2xl border bg-background"
    >
      <div aria-hidden className="absolute inset-x-[-50%] top-[calc(100%-46px)] bg-horizon" />
      <div className="relative flex flex-col items-start p-8 pb-20">
        <ProjectTile {...projectLook(id)} isLarge />
        {isRenaming ? (
          <ProjectNameField
            name={name}
            onRename={(next) => renameProject(id, next)}
            onDone={() => setIsRenaming(false)}
            className="mt-4 w-80 max-w-full font-semibold text-2xl"
          />
        ) : (
          <h2 className="mt-4 max-w-full truncate font-semibold text-2xl" title={name}>
            {name}
          </h2>
        )}
        <p className="mt-0.5 text-muted-foreground">
          {components === 1 ? '1 component' : `${components} components`}, changed{' '}
          {timeAgo(updated_at).toLowerCase()}
        </p>
        {changes.length > 0 ? (
          <ul aria-label="Last changes" className="mt-6 flex max-w-full flex-col gap-3">
            {changes.map(({ id: change, text, actor, at }) => (
              <li key={change} className="flex gap-3">
                <span
                  aria-hidden
                  className={cn(
                    'my-1 w-0.5 shrink-0 rounded-full',
                    actor === 'user' ? 'bg-dawn' : 'bg-sky',
                  )}
                />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{text}</span>
                  <span className="text-muted-foreground text-xs">
                    {actor === 'user' ? 'You' : actor.replace(/^agent:/, '')}, {timeAgo(at)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <Button variant="secondary" className="mt-6" onClick={() => onOpen(id)}>
          Open project
        </Button>
      </div>
      <ProjectMenu
        project={project}
        onRename={() => setIsRenaming(true)}
        className="absolute end-3 top-3"
      />
    </section>
  )
}
