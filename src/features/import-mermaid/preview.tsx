import { useEffect, useReducer, useRef, useState } from 'react'
import type { Diagram } from '@/ipc'
import { createLayout, type Geometry, type LayoutClient } from '@/layout'
import { Scene } from '@/scene/scene'
import { loadIcons, useAssetStore } from '@/stores/asset-store'

/** The diagram as the canvas will show it. */
export function Preview({ diagram }: { diagram: Diagram }) {
  const assets = useAssetStore((state) => state.assets)
  const [picture, setPicture] = useState<{ diagram: Diagram; geometry: Geometry } | null>(null)
  const [attempt, layOutAgain] = useReducer((count: number) => count + 1, 0)
  const layout = useRef<LayoutClient | null>(null)

  useEffect(() => {
    const client = createLayout({ onFontsReady: layOutAgain })
    layout.current = client
    return () => client.close()
  }, [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` measures the texts again with the fonts of the app
  useEffect(() => {
    let isOld = false
    void loadIcons(diagram)
    layout.current?.layout(diagram, 0).then(
      (result) => {
        if (!isOld && result.ok) setPicture({ diagram, geometry: result.geometry })
      },
      // the import works without a preview
      () => {},
    )
    return () => {
      isOld = true
    }
  }, [diagram, attempt])

  if (!picture) return null
  const { x, y, w, h } = picture.geometry.bounds
  return (
    <svg
      role="img"
      aria-label="Preview"
      viewBox={`${x} ${y} ${w} ${h}`}
      // never larger than on the canvas
      style={{ maxWidth: w, maxHeight: h }}
      className="size-full"
    >
      <Scene {...picture} theme="dark" assets={assets} idPrefix="import" />
    </svg>
  )
}
