import { Plus } from 'lucide-react'
import { useState } from 'react'
import { SearchField } from '@/components/search-field'
import { Button } from '@/components/ui/button'
import { useProjectStore } from '@/stores/project-store'
import { LatestProject } from './latest-project'
import { ProjectCard } from './project-card'
import { ProjectMessage } from './project-message'

interface HomeProps {
  onOpen: (id: string) => void
  onNew: () => void
}

/** The first page: where was I, and what has my agent done? */
export function Home({ onOpen, onNew }: HomeProps) {
  const { status, message, projects, load } = useProjectStore()
  const [search, setSearch] = useState('')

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
  const wanted = search.trim().toLowerCase()
  // a search looks at every project, the latest one too
  const shown = wanted ? projects.filter(({ name }) => name.toLowerCase().includes(wanted)) : others

  return (
    <div className="mx-auto flex min-h-full max-w-293 flex-col p-9 pt-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="truncate font-semibold text-2xl">
          {latest ? 'Pick up where you left off' : 'Home'}
        </h1>
        <Button onClick={onNew}>
          <Plus />
          New project
        </Button>
      </header>

      {latest ? (
        <>
          <div className="mt-6">
            <LatestProject key={latest.id} project={latest} onOpen={onOpen} />
          </div>
          <div className="mt-7 mb-3 flex h-8.5 items-center justify-between gap-4">
            <h2 className="font-medium text-base">{wanted ? 'Projects' : 'Recent'}</h2>
            <SearchField
              label="Search by name"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
              className="w-56"
            />
          </div>
          {shown.length > 0 ? (
            <ul
              aria-label={wanted ? 'Projects' : 'Recent projects'}
              className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-5 pb-6"
            >
              {shown.map((project) => (
                <ProjectCard key={project.id} project={project} onOpen={onOpen} />
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">
              {wanted ? 'No project has this name.' : 'Your other projects appear here.'}
            </p>
          )}
        </>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-2">
          <h2 className="font-medium text-base">No projects yet</h2>
          <p className="text-muted-foreground">Make one, and describe your system.</p>
        </div>
      )}
      <ProjectMessage />
    </div>
  )
}
