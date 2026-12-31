import { commands, type KitHit } from '@/ipc'
import type { Hits } from './plan'

/** Enough to hold the icon with the exact name, among those that look like it. */
const MOST = 20
const VERSION = /\s+v?\d[\w.]*$/i

/** The icon that has each name, also when a version follows it. Nothing is guessed. */
export async function findHits(names: string[], projectId: string): Promise<Hits> {
  const texts = [...new Set(names.flatMap((name) => [name, name.replace(VERSION, '')]))]
  const keys = await commands.matchIcons(texts)
  const found = new Map<string, KitHit>()
  await Promise.all(
    texts.map(async (text, index) => {
      if (!keys[index]) return
      const hit = (await commands.searchKit(text, projectId, MOST)).find(
        ({ key }) => key === keys[index],
      )
      if (hit) found.set(text, hit)
    }),
  )
  return new Map(
    names.flatMap((name) => {
      const hit = found.get(name) ?? found.get(name.replace(VERSION, ''))
      return hit ? [[name, hit] as const] : []
    }),
  )
}
