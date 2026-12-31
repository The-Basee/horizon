import { create } from 'zustand'
import { type AssetKey, commands, type Diagram } from '@/ipc'
import type { Assets } from '@/scene/picture'

type AssetState = {
  /** The icons already read. They stay until the app closes: only `reloadAsset` changes one. */
  assets: Assets
  /** The keys that were asked for and are not on this computer. */
  missing: AssetKey[]
}

export const useAssetStore = create<AssetState>(() => ({ assets: {}, missing: [] }))

/** The keys already asked for, found or not. */
const asked = new Set<string>()

/** Reads the icons of a diagram that were never asked for. Until then, and without them, a letter is shown. */
export function loadIcons({ components, groups }: Diagram): Promise<void> {
  return loadAssets([...(components ?? []), ...(groups ?? [])].flatMap(({ icon }) => icon ?? []))
}

/** Reads the icons with these keys that were never asked for. */
export async function loadAssets(icons: AssetKey[]): Promise<void> {
  const keys = [...new Set(icons)].filter((key) => !asked.has(key))
  if (keys.length === 0) return
  for (const key of keys) asked.add(key)
  try {
    const found = await commands.getAssets(keys)
    const read = Object.fromEntries(found.map((asset) => [asset.key, asset]))
    useAssetStore.setState(({ assets, missing }) => ({
      assets: { ...assets, ...read },
      missing: [
        ...missing.filter((key) => !keys.includes(key)),
        ...keys.filter((key) => !(key in read)),
      ],
    }))
  } catch {
    // the diagram works without its icons: they are asked for again the next time
    for (const key of keys) asked.delete(key)
  }
}

/** Reads again the icons that were asked for and whose key starts like this, after an import changed them. */
export function reloadAssets(start: string): Promise<void> {
  const keys = [...asked].filter((key) => key.startsWith(start))
  for (const key of keys) asked.delete(key)
  return loadAssets(keys)
}

/** Reads an icon again, after its dark version changed. The old picture stays until then. */
export function reloadAsset(key: AssetKey): Promise<void> {
  asked.delete(key)
  return loadAssets([key])
}
