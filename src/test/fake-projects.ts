import { mockIPC } from '@tauri-apps/api/mocks'
import type { AppError, Diagram, ProjectSummary, View } from '@/ipc'
import { useProjectStore } from '@/stores/project-store'

const DIAGRAM: Diagram = {
  groups: [{ id: 'server', name: 'Server' }],
  components: [
    { id: 'web', name: 'Web app' },
    { id: 'api', name: 'REST API', group: 'server', icon: 'go' },
  ],
  connections: [{ id: 'https', from: 'web', to: 'api', label: 'HTTPS' }],
}

/** A project as Rust sends it. */
export const fakeProject = (change: Partial<ProjectSummary> = {}): ProjectSummary => ({
  id: 'p',
  diagram_id: 'd',
  name: 'Shop',
  folder: null,
  updated_at: 0,
  components: 0,
  view: 'canvas',
  document_width: 28,
  refreshes_table: false,
  ...change,
})

/** What `arch.md` says. */
export const documentText = { text: '# Architecture' }

/** A Rust side that keeps projects in memory. The first name is the last opened. `screen` is what the app opens on. */
export function fakeProjects(...names: string[]) {
  let next = 1
  const id = (n: number) => `01931b9e-7c1a-7000-8000-${String(n).padStart(12, '0')}`
  const make = (name: string): ProjectSummary => {
    const n = next++
    return {
      id: id(n),
      diagram_id: id(n + 500_000),
      name,
      folder: null,
      updated_at: Date.now(),
      components: 2,
      view: 'canvas',
      document_width: 28,
      refreshes_table: false,
    }
  }
  let projects = names.map(make)
  let trash: ProjectSummary[] = []
  const calls: string[] = []
  const screen: { project: string | null } = { project: null }
  const refused: { with?: AppError } = {}

  const pick = (list: ProjectSummary[], args: unknown) => {
    const found = list.find((project) => project.id === (args as { id: string }).id)
    if (!found) throw new Error('this project does not exist')
    return found
  }

  mockIPC(
    (command, args) => {
      calls.push(command)
      if (refused.with) throw refused.with
      switch (command) {
        case 'list_projects':
          return projects
        case 'list_trash':
          return trash
        case 'connected_agents':
          return []
        case 'get_document':
          return { markdown: documentText.text, hash: 'a' }
        case 'recent_changes':
          return [
            {
              id: 'c',
              text: 'Connected Worker to Stripe',
              actor: 'agent:Claude Code',
              at: Date.now(),
            },
          ]
        case 'app_info':
          return { version: '0.1.0' }
        case 'export_choices':
          return { format: 'png', size: 2, has_sky: true }
        case 'get_drawing':
          return []
        case 'get_diagram':
          return { diagram: DIAGRAM, revision: 0, geometry: null }
        case 'get_assets':
          return [{ key: 'go', light: 'data:image/svg+xml,go', background: 'none' }]
        case 'list_kit':
          return { packs: [], icons: [] }
        case 'search_kit':
        case 'list_backups':
          return []
        case 'create_project': {
          const made = make((args as { name: string }).name)
          projects = [made, ...projects]
          return made
        }
        case 'rename_project': {
          const renamed = { ...pick(projects, args), name: (args as { name: string }).name }
          projects = projects.map((project) => (project.id === renamed.id ? renamed : project))
          return renamed
        }
        case 'save_view': {
          const { view, documentWidth } = args as { view: View; documentWidth: number }
          const seen = { ...pick(projects, args), view, document_width: documentWidth }
          projects = projects.map((project) => (project.id === seen.id ? seen : project))
          return seen
        }
        case 'delete_project': {
          const gone = pick(projects, args)
          projects = projects.filter((project) => project !== gone)
          trash = [gone, ...trash]
          return null
        }
        case 'restore_project': {
          const back = pick(trash, args)
          trash = trash.filter((project) => project !== back)
          projects = [back, ...projects]
          return back
        }
        case 'delete_project_forever': {
          const gone = pick(trash, args)
          trash = trash.filter((project) => project !== gone)
          return null
        }
        case 'open_project':
          return pick(projects, args)
        case 'get_project_on_screen':
          return screen.project
        case 'save_project_on_screen':
          screen.project = (args as { id: string | null }).id
          return null
      }
    },
    { shouldMockEvents: true },
  )
  useProjectStore.setState(useProjectStore.getInitialState(), true)
  return { calls, refused, screen }
}
