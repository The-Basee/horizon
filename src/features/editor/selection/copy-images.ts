import { type AssetKey, commands, type ItemId } from '@/ipc'
import { loadKit } from '@/stores/kit-store'
import type { Copied } from './copied'

const bytesOf = (address: string) =>
  Array.from(atob(address.slice(address.indexOf(',') + 1)), (letter) => letter.charCodeAt(0))

/**
 * Adds the images that the copied items use to another project, through the same checks as a file. Answers their new
 * keys. An image that does not exist any more is left out.
 */
export async function copyImages(copied: Copied, to: ItemId): Promise<Map<AssetKey, AssetKey>> {
  const icons = [...copied.groups, ...copied.components].flatMap(({ icon }) => icon ?? [])
  const keys = [...new Set(icons)].filter((key) => key.startsWith('project:'))
  const added = new Map<AssetKey, AssetKey>()
  if (keys.length === 0) return added
  const [pictures, images] = await Promise.all([
    commands.getAssets(keys),
    commands.listImages(copied.projectId),
  ])
  for (const { key, light, dark } of pictures) {
    const { name = 'Image', aliases = [] } = images.find((image) => image.key === key) ?? {}
    const { key: next, was_there } = await commands.importAsset(to, name, bytesOf(light))
    added.set(key, next)
    if (was_there) continue
    if (dark) await commands.setDarkVersion(next, bytesOf(dark))
    // a file name loses its dots and its lines
    await commands.renameImage(next, name, aliases)
  }
  void loadKit(to)
  return added
}
