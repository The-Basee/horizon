import { create } from 'zustand'
import {
  commands,
  errorMessage,
  events,
  type ProjectSummary,
  type Template,
  type View,
} from '@/ipc'

type ProjectState = {
  status: 'loading' | 'ready' | 'error'
  /** Why the projects cannot be shown. */
  message: string | null
  /** The last opened first. */
  projects: ProjectSummary[]
  trash: ProjectSummary[]
  /** What the last action could not do. */
  failure: string | null
  /** The project that was just moved to the trash, while Undo is offered. */
  deleted: ProjectSummary | null
  load: () => Promise<void>
  /** Answers the new project, or `null` when it failed. */
  createProject: (name: string, template?: Template) => Promise<ProjectSummary | null>
  openProject: (id: string) => Promise<void>
  /** Answers the project of a folder that the person chooses, or `null` when there is none. */
  openFolder: () => Promise<ProjectSummary | null>
  linkFolder: (id: string) => Promise<void>
  unlinkFolder: (id: string) => Promise<void>
  renameProject: (id: string, name: string) => Promise<void>
  /** Remembers what an open project shows. The width of the document is in percent. */
  saveView: (id: string, view: View, documentWidth: number) => Promise<void>
  /** Whether the table of the components in its document follows the diagram by itself. */
  setTableRefresh: (id: string, isOn: boolean) => Promise<void>
  duplicateProject: (id: string) => Promise<void>
  deleteProject: (project: ProjectSummary) => Promise<void>
  restoreProject: (id: string) => Promise<void>
  deleteForever: (id: string) => Promise<void>
  dismiss: () => void
}

/** The projects, as Rust last sent them. Each action asks Rust, then reads the lists again. */
export const useProjectStore = create<ProjectState>()((set, get) => {
  /** The views that Rust is saving: a list that was asked for before still has the old ones. */
  const saving = new Map<string, Pick<ProjectSummary, 'view' | 'document_width'>>()

  async function act<T>(action: () => Promise<T>): Promise<T | null> {
    set({ failure: null, deleted: null })
    try {
      const answer = await action()
      await get().load()
      return answer
    } catch (error) {
      set({ failure: errorMessage(error) })
      return null
    }
  }

  return {
    status: 'loading',
    message: null,
    projects: [],
    trash: [],
    failure: null,
    deleted: null,
    load: async () => {
      try {
        const [projects, trash] = await Promise.all([commands.listProjects(), commands.listTrash()])
        const withViews = projects.map((project) => ({ ...project, ...saving.get(project.id) }))
        set({ status: 'ready', message: null, projects: withViews, trash })
      } catch (error) {
        set({ status: 'error', message: errorMessage(error) })
      }
    },
    createProject: (name, template) => act(() => commands.createProject(name, template ?? null)),
    openProject: async (id) => {
      await act(() => commands.openProject(id))
    },
    openFolder: () => act(() => commands.openFolder()),
    linkFolder: async (id) => {
      await act(() => commands.linkFolder(id))
    },
    unlinkFolder: async (id) => {
      await act(() => commands.unlinkFolder(id))
    },
    renameProject: async (id, name) => {
      await act(() => commands.renameProject(id, name))
    },
    saveView: async (id, view, document_width) => {
      const change = { view, document_width }
      saving.set(id, change)
      // at once: the screen does not wait for the disk
      set(({ projects }) => ({
        projects: projects.map((project) =>
          project.id === id ? { ...project, ...change } : project,
        ),
      }))
      try {
        await commands.saveView(id, view, document_width)
        await get().load()
      } catch (error) {
        set({ failure: errorMessage(error) })
      }
      if (saving.get(id) === change) saving.delete(id)
    },
    setTableRefresh: async (id, isOn) => {
      await act(() => commands.setTableRefresh(id, isOn))
    },
    duplicateProject: async (id) => {
      await act(() => commands.duplicateProject(id))
    },
    deleteProject: async (project) => {
      const answer = await act(async () => {
        await commands.deleteProject(project.id)
        return project
      })
      if (answer) set({ deleted: answer })
    },
    restoreProject: async (id) => {
      await act(() => commands.restoreProject(id))
    },
    deleteForever: async (id) => {
      await act(() => commands.deleteProjectForever(id))
    },
    dismiss: () => set({ failure: null, deleted: null }),
  }
})

/** Reads the projects, and again when a diagram changes. Returns what stops it. */
export function followProjects(): () => void {
  const { load } = useProjectStore.getState()
  const listening = events.diagramChanged.listen(() => void load())
  void load()
  return () => {
    listening.then(
      (stop) => stop(),
      () => {},
    )
  }
}
