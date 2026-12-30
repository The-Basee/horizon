import { create } from 'zustand'
import { commands, type ImportedAsset } from '@/ipc'
import { reloadAsset } from '@/stores/asset-store'
import { bytesOf, pairFiles, reasonOf } from './files'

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
  progress: { done: number; total: number } | null
  report: Report | null
  /** Too many files to import without a question. */
  waiting: File[] | null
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
  given: File[] | Promise<File[]>,
  isSure = false,
): Promise<ImportedAsset[]> {
  if (getState().progress) return []
  const report: Report = { added: 0, refused: [], notes: [] }
  const images: ImportedAsset[] = []
  setState({ projectId, report: null, waiting: null, progress: { done: 0, total: 0 } })
  try {
    const files = await given
    if (files.length > MANY && !isSure) {
      setState({ openId: projectId, waiting: files })
      return []
    }
    const pairs = pairFiles(files)
    for (const [done, { file, dark }] of pairs.entries()) {
      setState({ progress: { done, total: pairs.length } })
      try {
        const image = await commands.importAsset(projectId, file.name, await bytesOf(file))
        images.push(image)
        if (!image.was_there) report.added += 1
        report.notes.push(...notesOf(file.name, image))
        if (dark) await addDark(image, dark, report)
      } catch (error) {
        report.refused.push({ name: file.name, text: reasonOf(error) })
      }
    }
    setState({ report })
  } catch {
    report.refused.push({ name: 'This folder', text: 'it cannot be read' })
    setState({ report })
  } finally {
    setState({ progress: null })
  }
  return images
}

async function addDark({ key }: ImportedAsset, dark: File, report: Report) {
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
