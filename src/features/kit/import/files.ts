import { errorMessage } from '@/ipc'

const PICTURE = /\.(svg|png|jpe?g|webp)$/i
/** `logo-dark.svg` is the dark version of `logo.svg`. */
const DARK = /[-_](dark|white)(\.[^.]+)$/i

/** What was dropped. A folder gives its images, without its subfolders. Call it before the event ends. */
export async function droppedFiles({ items, files }: DataTransfer): Promise<File[]> {
  const dropped = Array.from(files)
  const entries = Array.from(items).flatMap((item) => item.webkitGetAsEntry?.() ?? [])
  if (!entries.some(isFolder)) return dropped
  const found = await Promise.all(
    entries.map((entry) => (isFolder(entry) ? picturesOf(entry) : [])),
  )
  const folders = new Set(entries.filter(isFolder).map(({ name }) => name))
  return [...dropped.filter(({ name }) => !folders.has(name)), ...found.flat()]
}

const isFolder = (entry: FileSystemEntry): entry is FileSystemDirectoryEntry => entry.isDirectory
const isFile = (entry: FileSystemEntry): entry is FileSystemFileEntry => entry.isFile

async function picturesOf(folder: FileSystemDirectoryEntry): Promise<File[]> {
  const reader = folder.createReader()
  const entries: FileSystemEntry[] = []
  // it answers a part of them each time, then nothing
  for (;;) {
    const part = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject),
    )
    if (part.length === 0) break
    entries.push(...part)
  }
  const pictures = entries.filter(isFile).filter(({ name }) => PICTURE.test(name))
  return Promise.all(
    pictures.map((entry) => new Promise<File>((resolve, reject) => entry.file(resolve, reject))),
  )
}

/** The images of the clipboard, or the SVG that is there as text. */
export function pastedFiles(data: DataTransfer | null): File[] {
  if (!data) return []
  const files = Array.from(data.files)
  if (files.length > 0) return files
  const text = data.getData('text/plain').trim()
  return text.startsWith('<svg') ? [new File([text], 'Pasted image.svg')] : []
}

export type Pair = { file: File; dark: File | null }

/** Two files called `logo.svg` and `logo-dark.svg` are one image with two versions. */
export function pairFiles(files: File[]): Pair[] {
  const nameOf = (file: File) => file.name.toLowerCase()
  const lights = new Set(files.filter(({ name }) => !DARK.test(name)).map(nameOf))
  const darks = new Map<string, File>()
  const others = files.filter((file) => {
    const light = nameOf(file).replace(DARK, '$2')
    if (!DARK.test(file.name) || !lights.has(light) || darks.has(light)) return true
    darks.set(light, file)
    return false
  })
  return others.map((file) => ({ file, dark: darks.get(nameOf(file)) ?? null }))
}

/** The core refuses a larger one, and says why. */
const LARGEST_FILE = 5 * 1024 * 1024

/** The bytes of a file, as a command takes them. Of a file that is too large, only enough to be refused. */
export async function bytesOf(file: File): Promise<number[]> {
  const data = await file.slice(0, LARGEST_FILE + 1).arrayBuffer()
  return Array.from(new Uint8Array(data))
}

/** Why a file was refused. The browser says it when a file is gone or closed to us. */
export function reasonOf(error: unknown): string {
  return error instanceof DOMException ? 'this file cannot be read' : errorMessage(error)
}
