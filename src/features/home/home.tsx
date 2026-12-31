import { FolderOpen, Plus } from 'lucide-react'
import { ProjectMessage } from '@/components/project-message'
import { Button } from '@/components/ui/button'
import type { Template } from '@/ipc'
import { useProjectStore } from '@/stores/project-store'
import { LatestProject } from './latest-project'
import { ProjectCard } from './project-card'

/** The order and the names of the design, then the sixth of the issue. */
const TEMPLATES: { id: Template; name: string }[] = [
  { id: 'web_app', name: 'Web app' },
  { id: 'event_driven', name: 'Event driven' },
  { id: 'mobile_backend', name: 'Mobile backend' },
  { id: 'data_pipeline', name: 'Data pipeline' },
  { id: 'microservices', name: 'Microservices' },
  { id: 'rag', name: 'RAG app' },
]

interface HomeProps {
  onOpen: (id: string) => void
  /** A new project, from a template or empty. */
  onNew: (template?: Template, name?: string) => void
  onOpenFolder: () => void
}

/** The first page: where was I, and what has my agent done? */
export function Home({ onOpen, onNew, onOpenFolder }: HomeProps) {
  const { status, message, projects, load } = useProjectStore()

  if (status === 'loading') return <div aria-busy className="min-h-full" />
  if (status === 'error') {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-4 p-9">
        <h1 className="font-semibold text-2xl">Your projects cannot be shown</h1>
        <p role="alert" className="text-muted-foreground">
          {message}
        </p>
        <Button variant="secondary" onClick={load}>
          Try again
        </Button>
      </div>
    )
  }

  const [latest, ...others] = projects

  return (
    <div className="flex min-h-full flex-col px-4 pt-5 pb-8 sm:px-8.75 sm:pt-7.75">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h1 className="truncate font-semibold text-2xl">
          {latest ? 'Pick up where you left off' : 'Home'}
        </h1>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onOpenFolder}>
            <FolderOpen />
            Open folder
          </Button>
          <Button onClick={() => onNew()}>
            <Plus />
            New project
          </Button>
        </div>
      </header>

      {latest ? (
        <>
          <div className="mt-6">
            <LatestProject key={latest.id} project={latest} onOpen={onOpen} />
          </div>
          {others.length > 0 ? (
            <section aria-labelledby="recent">
              <h2 id="recent" className="mt-7 mb-3 font-semibold text-base">
                Recent
              </h2>
              <ul
                aria-label="Recent projects"
                className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-5"
              >
                {others.map((project) => (
                  <ProjectCard key={project.id} project={project} onOpen={onOpen} />
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-2">
          <h2 className="font-medium text-base">No projects yet</h2>
          <p className="text-muted-foreground">Make one, and describe your system.</p>
        </div>
      )}
      <section
        aria-label="Start from a template"
        className="mt-10 flex flex-wrap items-center gap-2"
      >
        <span className="text-muted-foreground">Start from a template</span>
        {TEMPLATES.map(({ id, name }) => (
          <Button key={id} variant="secondary" onClick={() => onNew(id, name)}>
            {name}
          </Button>
        ))}
      </section>
      <ProjectMessage />
    </div>
  )
}
