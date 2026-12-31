import { useEffect, useRef } from 'react'
import { renderSvg } from '@/features/export'
import { drawnPicture } from '@/lib/drawn-picture'
import { useAssetStore } from '@/stores/asset-store'
import { useDrawingStore } from '@/stores/drawing-store'
import { openFolderOf } from '@/stores/folder-store'
import type { Picture } from '../canvas/to-flow'

/** After the last change, in milliseconds: a component that is moved makes one file. */
const WAIT = 1000

/** Keeps the linked folder of the open project in step, with the picture that GitHub shows. */
export function useFolder(
  projectId: string,
  folder: string | null | undefined,
  picture: Picture | null,
) {
  const opened = useRef<ReturnType<typeof openFolderOf> | null>(null)
  const assets = useAssetStore((state) => state.assets)
  const { status, marks } = useDrawingStore()

  // another folder is another state, and it has no picture yet
  useEffect(() => {
    if (!folder) return
    const current = openFolderOf(projectId)
    opened.current = current
    return () => {
      opened.current = null
      current.close()
    }
  }, [projectId, folder])

  useEffect(() => {
    // a picture without the drawing would replace the one that has it
    if (!folder || !picture || status !== 'ready') return
    const timer = setTimeout(async () => {
      const svg = await renderSvg({ ...drawnPicture(picture, marks), theme: 'dark', assets })
      await opened.current?.sendPicture(svg)
    }, WAIT)
    return () => clearTimeout(timer)
  }, [folder, picture, assets, status, marks])
}
