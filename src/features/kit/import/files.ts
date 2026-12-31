import { commands, type DroppedFile, errorMessage } from '@/ipc'

/** `logo-dark.svg` is the dark version of `logo.svg`. */
const DARK = /[-_](dark|white)(\.[^.]+)$/i

/** A file that the page holds, or one that was dropped: only Rust can read that one. */
export type ImageFile = File | DroppedFile

/** The images that are pasted, or the SVG that is there as text. `null` for another text. */
export function pastedFiles(data: DataTransfer | null): Promise<File[]> | null {
  if (!data) return null
  const files = Array.from(data.files)
  if (files.length > 0) return Promise.resolve(files)
  if (data.types.length === 0) return clipboardImages()
  const text = data.getData('text/plain').trim()
  return text.startsWith('<svg') ? Promise.resolve([new File([text], 'Pasted image.svg')]) : null
}

/** WebKit on Linux says that a paste is empty when it is an image. */
async function clipboardImages(): Promise<File[]> {
  try {
    const items = await navigator.clipboard.read()
    const images = items.filter(({ types }) => types.includes('image/png'))
    return await Promise.all(
      images.map(async (item) => new File([await item.getType('image/png')], 'Pasted image.png')),
    )
  } catch {
    // nothing is there, or the system refuses
    return []
  }
}

/** Only one that was dropped: Rust reads it from the disk. */
export const isZip = (file: ImageFile): file is DroppedFile =>
  !(file instanceof File) && /\.zip$/i.test(file.name)

export type Pair = { file: ImageFile; dark: ImageFile | null }

/** Two files called `logo.svg` and `logo-dark.svg` are one image with two versions. */
export function pairFiles(files: ImageFile[]): Pair[] {
  const nameOf = (file: ImageFile) => file.name.toLowerCase()
  const lights = new Set(files.filter(({ name }) => !DARK.test(name)).map(nameOf))
  const darks = new Map<string, ImageFile>()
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
export async function bytesOf(file: ImageFile): Promise<number[]> {
  if (!(file instanceof File)) return commands.readDropped(file.id)
  const data = await file.slice(0, LARGEST_FILE + 1).arrayBuffer()
  return Array.from(new Uint8Array(data))
}

/** Why a file was refused. The browser says it when a file is gone or closed to us. */
export function reasonOf(error: unknown): string {
  return error instanceof DOMException ? 'this file cannot be read' : errorMessage(error)
}
