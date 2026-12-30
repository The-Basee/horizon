import { mockIPC } from '@tauri-apps/api/mocks'
import type { AppError, Diagram, ProjectSummary } from '@/ipc'
import { useProjectStore } from '@/stores/project-store'

const DIAGRAM: Diagram = {
  groups: [{ id: 'server', name: 'Server' }],
  components: [
    { id: 'web', name: 'Web app' },
    { id: 'api', name: 'REST API', group: 'server', icon: 'go' },
  ],
  connections: [{ id: 'https', from: 'web', to: 'api', label: 'HTTPS' }],
}

/** A Rust side that keeps projects in memory. The first name is the last opened. */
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
    }
  }
  let projects = names.map(make)
  let trash: ProjectSummary[] = []
  const calls: string[] = []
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
        case 'recent_changes':
          return [
            {
              id: 'c',
              text: 'Connected Worker to Stripe',
              actor: 'agent:Claude Code',
              at: Date.now(),
            },
          ]
        case 'get_diagram':
          return { diagram: DIAGRAM, revision: 0, geometry: null }
        case 'get_assets':
          return [{ key: 'go', light: 'data:image/svg+xml,go', background: 'none' }]
        case 'list_kit':
          return { packs: [], icons: [] }
        case 'search_kit':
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
      }
    },
    { shouldMockEvents: true },
  )
  useProjectStore.setState(useProjectStore.getInitialState(), true)
  return { calls, refused }
}
