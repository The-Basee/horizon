import { create } from 'zustand'
import { commands, errorMessage, events, type FolderState, type Keep } from '@/ipc'

/** The linked folder of the open project. `null` without one, or until it is read. */
export const useFolderStore = create<{ folder: FolderState | null; failure: string | null }>(
  () => ({ folder: null, failure: null }),
)

/** Brings the files in step. `picture` is the diagram as an SVG, when there is a new one. */
async function sync(projectId: string, picture: string | null, isOld: () => boolean) {
  try {
    const folder = await commands.syncFolder(projectId, picture)
    if (!isOld()) useFolderStore.setState({ folder, failure: null })
  } catch (error) {
    if (!isOld()) useFolderStore.setState({ failure: errorMessage(error) })
  }
}

/** Follows the folder of a project. Returns what sends a new picture, and what stops it. */
export function openFolderOf(projectId: string) {
  let isStopped = false
  const read = (picture: string | null) => sync(projectId, picture, () => isStopped)
  const listening = events.folderChanged.listen(({ payload }) => {
    if (payload.project_id === projectId) void read(null)
  })
  listening.then(
    () => read(null),
    () => {},
  )
  return {
    sendPicture: read,
    close: () => {
      isStopped = true
      useFolderStore.setState({ folder: null, failure: null })
      listening.then(
        (stop) => stop(),
        () => {},
      )
    },
  }
}

/** Answers a file that changed on both sides. */
export async function resolveFile(projectId: string, path: string, keep: Keep) {
  useFolderStore.setState({ failure: null })
  try {
    await commands.resolveFile(projectId, path, keep)
    const answer = await commands.syncFolder(projectId, null)
    // another project can be open by now
    useFolderStore.setState(({ folder }) =>
      folder?.folder === answer?.folder ? { folder: answer } : {},
    )
  } catch (error) {
    useFolderStore.setState({ failure: errorMessage(error) })
  }
}
