import { cn } from 'cn'
import { useEffect, useState } from 'react'
import { ProjectNameField } from '@/components/project-name-field'
import { ProjectTile } from '@/components/project-tile'
import { Button } from '@/components/ui/button'
import { type Change, commands, type ProjectSummary } from '@/ipc'
import { projectLook } from '@/lib/project-look'
import { timeAgo } from '@/lib/time-ago'
import { useProjectStore } from '@/stores/project-store'
import { LivePicture } from './picture/live-picture'
import { useDiagram } from './picture/use-diagram'
import { ProjectMenu } from './project-menu'

interface LatestProjectProps {
  project: ProjectSummary
  onOpen: (id: string) => void
}

/** Where the person was, and what happened there since. */
export function LatestProject({ project, onOpen }: LatestProjectProps) {
  const { id, name, diagram_id, updated_at, components } = project
  const diagram = useDiagram(project)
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
      className="group/card relative h-[452px] overflow-hidden rounded-2xl border bg-background"
    >
      <div
        aria-hidden
        className="absolute inset-x-[-50%] top-[390px] aspect-22/9 bg-horizon-glow"
      />
      <div aria-hidden className="absolute inset-x-[-50%] top-[402px] aspect-22/9 bg-horizon" />
      <div className="absolute end-7.75 start-[37%] top-8.25 h-[341px]">
        {diagram ? <LivePicture diagram={diagram} /> : null}
      </div>
      <div className="relative flex w-[35%] flex-col items-start p-7.75 pe-0">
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
          {components === 1 ? '1 component' : `${components} components`}
        </p>
        {changes.length > 0 ? (
          <ul aria-label="Last changes" className="mt-7.5 mb-1.5 flex max-w-full flex-col gap-3">
            {changes.map(({ id: change, text, actor, at }) => (
              <li key={change} className="flex gap-3">
                <span
                  aria-hidden
                  className={cn(
                    'my-[3px] w-0.5 shrink-0 rounded-full',
                    actor === 'user' ? 'bg-dawn' : 'bg-sky',
                  )}
                />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{text}</span>
                  <span className="font-medium text-tertiary-foreground text-xs">
                    {/* the colour of the bar says who it was */}
                    <span className="sr-only">
                      {actor === 'user' ? 'You' : actor.replace(/^agent:/, '')},{' '}
                    </span>
                    {timeAgo(at)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <Button variant="secondary" className="mt-5" onClick={() => onOpen(id)}>
          Open project
        </Button>
      </div>
      <ProjectMenu
        project={project}
        onRename={() => setIsRenaming(true)}
        className="absolute end-1 top-1 opacity-0 focus-visible:opacity-100 group-hover/card:opacity-100 aria-expanded:opacity-100"
      />
    </section>
  )
}
