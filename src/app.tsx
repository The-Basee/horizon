import { Bot, LayoutTemplate, Plus, Shapes, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { CommandMenu } from '@/components/command-menu'
import { ProjectNameField } from '@/components/project-name-field'
import { type Place, Sidebar } from '@/components/sidebar'
import { WindowSky } from '@/components/window-sky'
import { Agents } from '@/features/agents'
import { Home, Splash, Trash } from '@/features/home'
import type { Template } from '@/ipc'
import { projectLook } from '@/lib/project-look'
import { type Command, useCommandStore, useCommands } from '@/stores/command-store'
import { followProjects, useProjectStore } from '@/stores/project-store'

export function App() {
  const [place, setPlace] = useState<Place>('home')
  const setIsSearchOpen = useCommandStore((state) => state.setIsOpen)
  const { status, projects, trash, createProject, openProject } = useProjectStore()
  const [isSplashOpen, setIsSplashOpen] = useState(true)
  const closeSplash = useCallback(() => setIsSplashOpen(false), [])

  useEffect(followProjects, [])

  const open = useCallback(
    (projectId: string) => {
      setPlace({ projectId })
      void openProject(projectId)
    },
    [openProject],
  )
  const createAndOpen = useCallback(
    async (template?: Template) => {
      const project = await createProject('Untitled', template)
      if (project) open(project.id)
    },
    [createProject, open],
  )

  useCommands(
    useMemo<Command[]>(
      () => [
        {
          id: 'go-home',
          label: 'Home',
          group: 'Go to',
          icon: LayoutTemplate,
          run: () => setPlace('home'),
        },
        { id: 'go-kit', label: 'Kit', group: 'Go to', icon: Shapes, run: () => setPlace('kit') },
        {
          id: 'go-trash',
          label: 'Trash',
          group: 'Go to',
          icon: Trash2,
          run: () => setPlace('trash'),
        },
        {
          id: 'go-agents',
          label: 'Connect an AI agent',
          group: 'Go to',
          icon: Bot,
          run: () => setPlace('agents'),
        },
        {
          id: 'new-project',
          label: 'New project',
          group: 'Actions',
          icon: Plus,
          run: () => void createAndOpen(),
        },
      ],
      [createAndOpen],
    ),
  )
  useCommands(
    useMemo<Command[]>(
      () =>
        projects.map(({ id, name }) => ({
          id: `open-${id}`,
          label: name,
          group: 'Go to',
          icon: projectLook(id).icon,
          run: () => open(id),
        })),
      [projects, open],
    ),
  )

  return (
    <WindowSky className="flex h-screen overflow-hidden">
      <Sidebar
        place={place}
        onOpen={(next) => (typeof next === 'object' ? open(next.projectId) : setPlace(next))}
        onSearch={() => setIsSearchOpen(true)}
        projects={projects.map(({ id, name, folder }) => ({
          id,
          name,
          isLinkedToCode: folder != null,
          ...projectLook(id),
        }))}
        // shortcut: no agent can connect yet, show its name and state when A1.1 brings the socket
        agent={{ name: 'Connect an AI agent' }}
        counts={status === 'ready' ? { trash: trash.length } : {}}
      />
      <main className="my-2 me-2 ms-1 min-w-0 flex-1 overflow-auto rounded-xl border bg-background">
        {place === 'kit' ? (
          <KitPlaceholder />
        ) : place === 'trash' ? (
          <Trash />
        ) : place === 'agents' ? (
          <Agents />
        ) : typeof place === 'object' ? (
          <ProjectPlaceholder key={place.projectId} id={place.projectId} />
        ) : (
          <Home onOpen={open} onNew={createAndOpen} />
        )}
      </main>
      <CommandMenu />
      {/* an answer or a refusal: either way the core has spoken, and Home shows which */}
      {isSplashOpen ? <Splash isReady={status !== 'loading'} onDone={closeSplash} /> : null}
    </WindowSky>
  )
}

/** Until E1.2 brings the editor. */
function ProjectPlaceholder({ id }: { id: string }) {
  const project = useProjectStore(({ projects }) => projects.find((project) => project.id === id))
  const renameProject = useProjectStore((state) => state.renameProject)

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 p-9">
      {project ? (
        <>
          <ProjectNameField
            name={project.name}
            onRename={(name) => renameProject(id, name)}
            className="w-80 px-2 py-1 text-center font-semibold text-2xl"
          />
          <p className="text-muted-foreground">The editor is not built yet.</p>
        </>
      ) : (
        <p className="text-muted-foreground">This project is in the trash.</p>
      )}
    </div>
  )
}

/** Until E3.1 brings the page. */
function KitPlaceholder() {
  return (
    <div className="flex min-h-full items-center justify-center">
      <h1 className="font-semibold text-2xl">Kit</h1>
    </div>
  )
}
