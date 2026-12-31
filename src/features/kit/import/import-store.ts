import { create } from 'zustand'
import { commands, type DroppedFile, type ImportedAsset } from '@/ipc'
import { reloadAsset } from '@/stores/asset-store'
import { loadKit } from '@/stores/kit-store'
import { bytesOf, type ImageFile, isZip, pairFiles, reasonOf } from './files'
import { withProgress } from './with-progress'

/** Over this, the person confirms first. */
const MANY = 200

/** What is said about one file. */
export type Line = { name: string; text: string }

export type Report = {
  /** How many are new in the project. */
  added: number
  refused: Line[]
  /** What is good to know about files that were not refused. */
  notes: Line[]
}

type ImportState = {
  /** The project whose images are on the screen. `null`: the window is closed. */
  openId: string | null
  /** The project of the last import. */
  projectId: string | null
  progress: { done: number; total: number; canStop?: boolean } | null
  report: Report | null
  /** Too many files to import without a question. */
  waiting: ImageFile[] | null
}

const closed: ImportState = {
  openId: null,
  projectId: null,
  progress: null,
  report: null,
  waiting: null,
}

export const useImportStore = create<ImportState>()(() => closed)

const { setState, getState } = useImportStore

export const openImport = (projectId: string) => setState({ openId: projectId })
export const closeImport = () => setState({ openId: null, report: null, waiting: null })
export const forgetReport = () => setState({ report: null })

/** Adds files to a project, one after the other, and answers its images. One import runs at a time. */
export async function importFiles(
  projectId: string,
  files: ImageFile[],
  isSure = false,
): Promise<ImportedAsset[]> {
  if (getState().progress) return []
  if (files.length > MANY && !isSure) {
    setState({ openId: projectId, projectId, report: null, waiting: files })
    return []
  }
  const report: Report = { added: 0, refused: [], notes: [] }
  const images: ImportedAsset[] = []
  const pairs = pairFiles(files)
  for (const [done, { file, dark }] of pairs.entries()) {
    setState({
      projectId,
      report: null,
      waiting: null,
      progress: { done, total: pairs.length },
    })
    try {
      if (isZip(file)) {
        await addZip(projectId, file, report)
        continue
      }
      const image = await commands.importAsset(projectId, file.name, await bytesOf(file))
      images.push(image)
      if (!image.was_there) report.added += 1
      report.notes.push(...notesOf(file.name, image))
      if (dark) await addDark(image, dark, report)
    } catch (error) {
      report.refused.push({ name: file.name, text: reasonOf(error) })
    }
  }
  setState({ projectId, report, progress: null })
  if (report.added > 0) void loadKit(projectId)
  return images
}

/** Asks for a ZIP in the window of the system, and adds its images to a project. */
export async function importZip(projectId: string) {
  if (getState().progress) return
  setState({ projectId, report: null, waiting: null, progress: { done: 0, total: 0 } })
  const report: Report = { added: 0, refused: [], notes: [] }
  let wasClosed = false
  try {
    wasClosed = !(await addZip(projectId, null, report))
  } catch (error) {
    report.refused.push({ name: 'ZIP', text: reasonOf(error) })
  }
  setState({ projectId, report: wasClosed ? null : report, progress: null })
  if (report.added > 0) void loadKit(projectId)
}

/** Answers whether something was read: not when the person closed the window or stopped it. */
async function addZip(projectId: string, file: DroppedFile | null, report: Report) {
  const done = await withProgress(
    (progress) => setState({ progress: { ...progress, canStop: true } }),
    () => commands.importZip(projectId, file?.id ?? null),
  )
  if (!done) {
    if (file) report.notes.push({ name: file.name, text: 'stopped, nothing was added' })
    return false
  }
  report.added += done.added
  report.refused.push(...done.refused.map(({ name, reason }) => ({ name, text: reason })))
  if (done.already > 0) {
    report.notes.push({ name: `${done.already} images`, text: 'already in this project' })
  }
  return true
}

async function addDark({ key }: ImportedAsset, dark: ImageFile, report: Report) {
  try {
    await commands.setDarkVersion(key, await bytesOf(dark))
    await reloadAsset(key)
  } catch (error) {
    report.refused.push({ name: dark.name, text: reasonOf(error) })
  }
}

function notesOf(name: string, { was_there, has_other_font }: ImportedAsset): Line[] {
  const texts = [
    was_there ? 'already in this project' : null,
    has_other_font
      ? 'its text uses a font that Horizon does not have, and is drawn with ours'
      : null,
  ]
  return texts.flatMap((text) => (text ? [{ name, text }] : []))
}
