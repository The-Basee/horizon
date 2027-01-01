import { cn } from 'cn'
import {
  Archive,
  Bot,
  FileUp,
  FolderOpen,
  Info,
  LayoutTemplate,
  Plus,
  Shapes,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { CommandMenu } from '@/components/command-menu'
import { QuitQuestion } from '@/components/quit-question'
import { ShortcutHelp } from '@/components/shortcut-help'
import { type Place, Sidebar } from '@/components/sidebar'
import { WindowButtons } from '@/components/window-buttons'
import { WindowSky } from '@/components/window-sky'
import { Agents } from '@/features/agents'
import { EditorPage, followDrawings } from '@/features/editor'
import { Home, Splash, Trash } from '@/features/home'
import {
  closeMermaid,
  ImportMermaid,
  openMermaid,
  useMermaidStore,
} from '@/features/import-mermaid'
import { ImportDialog, Kit } from '@/features/kit'
import { About, Backups } from '@/features/settings'
import type { Template } from '@/ipc'
import { isMac } from '@/lib/platform'
import { projectLook } from '@/lib/project-look'
import { asksFor } from '@/lib/shortcuts'
import { followAgents, useAgentStore } from '@/stores/agent-store'
import { type Command, useCommandStore, useCommands } from '@/stores/command-store'
import { loadKit, useKitStore } from '@/stores/kit-store'
import { followProjects, useProjectStore } from '@/stores/project-store'
import { followQuit } from '@/stores/quit-store'

export function App() {
  const [place, setPlace] = useState<Place>('home')
  /** The project that was open last: the Kit page adds to it. */
  const [lastProjectId, setLastProjectId] = useState<string | null>(null)
  const [newProjectId, setNewProjectId] = useState<string | null>(null)
  const setIsSearchOpen = useCommandStore((state) => state.setIsOpen)
  const { status, projects, trash, createProject, openProject, openFolder } = useProjectStore()
  const [isSplashOpen, setIsSplashOpen] = useState(true)
  const pastedMermaid = useMermaidStore((state) => state.text)
  const [isBackupOpen, setIsBackupOpen] = useState(false)
  const [isAboutOpen, setIsAboutOpen] = useState(false)
  const closeSplash = useCallback(() => setIsSplashOpen(false), [])

  useEffect(followProjects, [])
  useEffect(followAgents, [])
  useEffect(followQuit, [])
  useEffect(followDrawings, [])
  const agents = useAgentStore((state) => state.agents)
  const kitCount = useKitStore((state) => state.list?.icons.length)
  const lastProject = projects.find(({ id }) => id === lastProjectId) ?? null
  const kitProjectId = lastProject?.id ?? null
  const isKitOpen = place === 'kit'

  // again each time the page opens or closes: an icon can have been added meanwhile
  // biome-ignore lint/correctness/useExhaustiveDependencies: `isKitOpen` only says when
  useEffect(() => void loadKit(kitProjectId), [kitProjectId, isKitOpen])
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (asksFor(event, 'kit')) setPlace('kit')
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const open = useCallback(
    (projectId: string) => {
      setNewProjectId(null)
      setPlace({ projectId })
      setLastProjectId(projectId)
      void openProject(projectId)
    },
    [openProject],
  )
  const createAndOpen = useCallback(
    async (template?: Template, name = 'Untitled') => {
      const project = await createProject(name, template)
      if (!project) return
      open(project.id)
      setNewProjectId(project.id)
    },
    [createProject, open],
  )

  const openLinked = useCallback(async () => {
    const project = await openFolder()
    if (project) open(project.id)
  }, [openFolder, open])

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
        {
          id: 'go-kit',
          label: 'Kit',
          group: 'Go to',
          icon: Shapes,
          shortcut: 'kit',
          run: () => setPlace('kit'),
        },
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
        {
          id: 'open-folder',
          label: 'Open folder',
          group: 'Actions',
          icon: FolderOpen,
          run: () => void openLinked(),
        },
        {
          id: 'import-mermaid',
          label: 'Import a Mermaid flowchart',
          group: 'Actions',
          icon: FileUp,
          run: () => openMermaid(),
        },
        {
          id: 'backups',
          label: 'Back up and restore',
          group: 'Actions',
          icon: Archive,
          run: () => setIsBackupOpen(true),
        },
        {
          id: 'about',
          label: 'About Horizon',
          group: 'Actions',
          icon: Info,
          run: () => setIsAboutOpen(true),
        },
      ],
      [createAndOpen, openLinked],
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
    <WindowSky className="relative flex h-screen overflow-hidden">
      {isMac ? null : <WindowButtons />}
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
        agent={
          agents.length === 0
            ? { name: 'Connect an AI agent' }
            : { name: agents.join(', '), state: 'Connected' }
        }
        counts={{ kit: kitCount, trash: status === 'ready' ? trash.length : undefined }}
      />
      <main
        className={cn(
          'me-2 ms-1 mb-2 min-w-0 flex-1 overflow-auto rounded-xl border bg-background',
          // elsewhere, under the buttons of the window
          isMac ? 'mt-2' : 'mt-8',
        )}
      >
        {/* a new element for each page, so that it arrives */}
        <div
          key={typeof place === 'object' ? place.projectId : place}
          className="fade-in zoom-in-99 h-full animate-in duration-250 ease-out"
        >
          {place === 'kit' ? (
            <Kit key={kitProjectId} project={lastProject} />
          ) : place === 'trash' ? (
            <Trash />
          ) : place === 'agents' ? (
            <Agents />
          ) : typeof place === 'object' ? (
            <EditorPage
              key={place.projectId}
              projectId={place.projectId}
              isNew={place.projectId === newProjectId}
              onLeave={() => setPlace('home')}
            />
          ) : (
            <Home onOpen={open} onNew={createAndOpen} onOpenFolder={openLinked} />
          )}
        </div>
      </main>
      <CommandMenu />
      <ShortcutHelp />
      <ImportDialog />
      <QuitQuestion />
      {pastedMermaid !== null ? (
        <ImportMermaid
          text={pastedMermaid}
          project={
            typeof place === 'object'
              ? (projects.find(({ id }) => id === place.projectId) ?? null)
              : null
          }
          onClose={closeMermaid}
          onCreated={open}
        />
      ) : null}
      {isBackupOpen ? (
        <Backups onClose={() => setIsBackupOpen(false)} onRestored={() => location.reload()} />
      ) : null}
      {isAboutOpen ? <About onClose={() => setIsAboutOpen(false)} /> : null}
      {/* an answer or a refusal: either way the core has spoken, and Home shows which */}
      {isSplashOpen ? <Splash isReady={status !== 'loading'} onDone={closeSplash} /> : null}
    </WindowSky>
  )
}
