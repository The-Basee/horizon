import { useCallback, useEffect, useState } from 'react'
import { commands, errorMessage, type ProjectImage } from '@/ipc'
import { loadAssets } from '@/stores/asset-store'

/** Pictures asked for in one time: each can have 5 MB. */
const TOGETHER = 20

/** The images of a project. `null` until they are read. */
export function useImages(projectId: string) {
  const [images, setImages] = useState<ProjectImage[] | null>(null)
  const [failure, setFailure] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      const found = await commands.listImages(projectId)
      setImages(found)
      setFailure(null)
      for (let at = 0; at < found.length; at += TOGETHER) {
        await loadAssets(found.slice(at, at + TOGETHER).map(({ key }) => key))
      }
    } catch (error) {
      setFailure(errorMessage(error))
    }
  }, [projectId])

  useEffect(() => {
    void reload()
  }, [reload])

  return { images, failure, reload }
}
