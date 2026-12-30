import { useEffect, useRef, useState } from 'react'
import { type AssetData, commands, type KitHit } from '@/ipc'

/** The pictures of the results, each one read once. A result has none until it is read, or when it cannot be. */
export function usePictures(hits: KitHit[]): Partial<Record<string, AssetData>> {
  const [pictures, setPictures] = useState<Partial<Record<string, AssetData>>>({})
  const asked = useRef(new Set<string>())

  useEffect(() => {
    const keys = hits.map(({ key }) => key).filter((key) => !asked.current.has(key))
    if (keys.length === 0) return
    for (const key of keys) asked.current.add(key)
    commands.getAssets(keys).then(
      (found) =>
        setPictures((before) => ({
          ...before,
          ...Object.fromEntries(found.map((asset) => [asset.key, asset])),
        })),
      // the names are enough to choose
      () => {},
    )
  }, [hits])

  return pictures
}
