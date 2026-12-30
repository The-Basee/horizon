import { create } from 'zustand'
import { commands, type Diagram } from '@/ipc'
import type { Assets } from '@/scene/picture'

/** The icons already read. They never change, so they stay until the app closes. */
export const useAssetStore = create<{ assets: Assets }>(() => ({ assets: {} }))

/** The keys already asked for, found or not. */
const asked = new Set<string>()

/** Reads the icons of a diagram that were never asked for. Until then, and without them, a letter is shown. */
export async function loadIcons({ components, groups }: Diagram): Promise<void> {
  const icons = [...(components ?? []), ...(groups ?? [])].flatMap(({ icon }) => icon ?? [])
  const keys = [...new Set(icons)].filter((key) => !asked.has(key))
  if (keys.length === 0) return
  for (const key of keys) asked.add(key)
  try {
    const found = await commands.getAssets(keys)
    useAssetStore.setState(({ assets }) => ({
      assets: { ...assets, ...Object.fromEntries(found.map((asset) => [asset.key, asset])) },
    }))
  } catch {
    // the diagram works without its icons: they are asked for again with its next change
    for (const key of keys) asked.delete(key)
  }
}
